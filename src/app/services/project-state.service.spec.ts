import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { rawProjectSummary } from '../mocks/project-summary.mock';
import { RawProjectSummary } from '../models/project-summary.model';
import { UNREACHABLE_SERVER_MESSAGE } from './api-error-message';
import { ProjectStateService } from './project-state.service';

const LIST_URL = 'http://localhost:8000/projects';

function deleteUrl(id: string): string {
  return `${LIST_URL}/${id}`;
}

function apiError(status: number): { status: number; statusText: string } {
  return { status, statusText: 'Error' };
}

describe('ProjectStateService', () => {
  let state: ProjectStateService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    state = TestBed.inject(ProjectStateService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function loadWith(projects: readonly RawProjectSummary[]): void {
    state.load();
    httpMock.expectOne(LIST_URL).flush(projects);
  }

  function ids(): readonly string[] {
    return state.snapshot.projects.map((project) => project.id);
  }

  it('starts empty and not loaded', () => {
    expect(state.snapshot.loaded).toBe(false);
    expect(state.snapshot.projects).toEqual([]);
  });

  it('loads the projects in the order the server returned them', () => {
    loadWith([rawProjectSummary({ id: 'b' }), rawProjectSummary({ id: 'a' })]);

    expect(state.snapshot.loaded).toBe(true);
    expect(state.snapshot.loadFailed).toBe(false);
    expect(ids()).toEqual(['b', 'a']);
  });

  it('marks the load as failed when the list request fails', () => {
    state.load();
    httpMock.expectOne(LIST_URL).flush(null, apiError(500));

    expect(state.snapshot.loaded).toBe(true);
    expect(state.snapshot.loadFailed).toBe(true);
  });

  it('recovers when a reload succeeds after a failure', () => {
    state.load();
    httpMock.expectOne(LIST_URL).flush(null, apiError(500));

    state.reload();
    httpMock.expectOne(LIST_URL).flush([rawProjectSummary({ id: 'a' })]);

    expect(state.snapshot.loadFailed).toBe(false);
    expect(ids()).toEqual(['a']);
  });

  it('keeps the previous projects while a reload fails', () => {
    loadWith([rawProjectSummary({ id: 'a' })]);

    state.reload();
    httpMock.expectOne(LIST_URL).flush(null, apiError(500));

    expect(state.snapshot.loadFailed).toBe(true);
    expect(ids()).toEqual(['a']);
  });

  it('applies only the latest of two overlapping loads', () => {
    state.load();
    const first = httpMock.expectOne(LIST_URL);
    state.reload();
    const second = httpMock.expectOne(LIST_URL);

    second.flush([rawProjectSummary({ id: 'fresh' })]);

    expect(first.cancelled).toBe(true);
    expect(ids()).toEqual(['fresh']);
  });

  it('reports the project count only once the list has loaded', () => {
    const counts: (number | null)[] = [];
    state.projectCount$.subscribe((count) => counts.push(count));

    loadWith([rawProjectSummary({ id: 'a' }), rawProjectSummary({ id: 'b' })]);

    expect(counts).toEqual([null, 2]);
  });

  it('reports no count after a failed load', () => {
    const counts: (number | null)[] = [];
    state.projectCount$.subscribe((count) => counts.push(count));

    state.load();
    httpMock.expectOne(LIST_URL).flush(null, apiError(500));

    expect(counts).toEqual([null]);
  });

  describe('remove', () => {
    beforeEach(() => {
      loadWith([rawProjectSummary({ id: 'a', name: 'Alpha' }), rawProjectSummary({ id: 'b' })]);
    });

    it('marks the project as deleting and removes it once the server confirms', () => {
      state.remove('a');
      expect(state.snapshot.deleting).toEqual(['a']);
      expect(ids()).toEqual(['a', 'b']);

      httpMock.expectOne(deleteUrl('a')).flush(null, { status: 204, statusText: 'No Content' });

      expect(state.snapshot.deleting).toEqual([]);
      expect(ids()).toEqual(['b']);
      expect(state.snapshot.failures).toEqual([]);
    });

    it('ignores a second delete while the first is running', () => {
      state.remove('a');
      state.remove('a');

      httpMock.expectOne(deleteUrl('a'));
      expect(state.snapshot.deleting).toEqual(['a']);
    });

    it('ignores a project that is not in the list', () => {
      state.remove('missing');

      httpMock.expectNone(deleteUrl('missing'));
      expect(state.snapshot.deleting).toEqual([]);
    });

    it('keeps the project and reports the server message when the delete fails', () => {
      state.remove('a');
      httpMock
        .expectOne(deleteUrl('a'))
        .flush({ error: { code: 'ERR', message: 'Database is busy' } }, apiError(500));

      expect(ids()).toEqual(['a', 'b']);
      expect(state.snapshot.deleting).toEqual([]);
      expect(state.snapshot.failures).toHaveLength(1);
      expect(state.snapshot.failures[0].projectName).toBe('Alpha');
      expect(state.snapshot.failures[0].message).toBe('Database is busy');
    });

    it('uses a fixed message when the server sends none', () => {
      state.remove('a');
      httpMock.expectOne(deleteUrl('a')).flush(null, apiError(500));

      expect(state.snapshot.failures[0].message).toBe("Couldn't delete this project.");
    });

    it('says the server is unreachable for a network error', () => {
      state.remove('a');
      httpMock.expectOne(deleteUrl('a')).error(new ProgressEvent('error'));

      expect(state.snapshot.failures[0].message).toBe(UNREACHABLE_SERVER_MESSAGE);
    });

    for (const status of [403, 404]) {
      it(`drops the project, reloads the list and reports the message on a ${status}`, () => {
        state.remove('a');
        httpMock
          .expectOne(deleteUrl('a'))
          .flush({ error: { code: 'ERR', message: 'Not available' } }, apiError(status));

        expect(ids()).toEqual(['b']);
        expect(state.snapshot.failures[0].message).toBe('Not available');

        httpMock.expectOne(LIST_URL).flush([rawProjectSummary({ id: 'b' })]);
        expect(ids()).toEqual(['b']);
      });
    }

    it('dismisses one failure by key', () => {
      state.remove('a');
      httpMock.expectOne(deleteUrl('a')).flush(null, apiError(500));
      state.remove('b');
      httpMock.expectOne(deleteUrl('b')).flush(null, apiError(500));
      const [first, second] = state.snapshot.failures;

      state.dismissFailure(first.key);

      expect(state.snapshot.failures).toEqual([second]);
    });
  });
});
