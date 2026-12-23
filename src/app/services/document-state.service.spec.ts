import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocumentStatus, RawProjectDocument } from '../models/document.model';
import { DocumentStateService } from './document-state.service';

const LIST_URL = 'http://localhost:8000/projects/project-1/documents';

function raw(id: string, status: DocumentStatus, title = `Document ${id}`): RawProjectDocument {
  return {
    id,
    project_id: 'project-1',
    title,
    filename: `${id}.pdf`,
    source_type: 'upload',
    mime_type: 'application/pdf',
    status,
    error: status === 'failed' ? 'No readable text' : null,
    chunk_count: status === 'processed' ? 10 : 0,
    created_at: '2026-12-23T10:00:00Z',
  };
}

function pdf(name = 'regulament.pdf'): File {
  return new File(['%PDF-1.7'], name, { type: 'application/pdf' });
}

function apiError(status: number, message: string): { status: number; statusText: string } {
  return { status, statusText: message };
}

describe('DocumentStateService', () => {
  let state: DocumentStateService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    state = TestBed.inject(DocumentStateService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
  });

  function loadWith(documents: readonly RawProjectDocument[]): void {
    state.load('project-1');
    httpMock.expectOne(LIST_URL).flush(documents);
  }

  it('loads the documents of the project', () => {
    loadWith([raw('a', 'processed')]);

    expect(state.snapshot.loaded).toBe(true);
    expect(state.snapshot.loadFailed).toBe(false);
    expect(state.snapshot.documents.map((document) => document.id)).toEqual(['a']);
  });

  it('marks the load as failed when the list request fails', () => {
    state.load('project-1');
    httpMock.expectOne(LIST_URL).flush(null, apiError(500, 'Server error'));

    expect(state.snapshot.loaded).toBe(true);
    expect(state.snapshot.loadFailed).toBe(true);
  });

  it('polls while a document is pending and stops once none is', () => {
    vi.useFakeTimers();
    loadWith([raw('a', 'pending')]);

    vi.advanceTimersByTime(2500);
    httpMock.expectOne(LIST_URL).flush([raw('a', 'pending')]);

    vi.advanceTimersByTime(2500);
    httpMock.expectOne(LIST_URL).flush([raw('a', 'processed')]);
    expect(state.snapshot.documents[0].status).toBe('processed');

    vi.advanceTimersByTime(10000);
    httpMock.expectNone(LIST_URL);
  });

  it('does not poll when nothing is pending', () => {
    vi.useFakeTimers();
    loadWith([raw('a', 'processed'), raw('b', 'failed')]);

    vi.advanceTimersByTime(10000);

    httpMock.expectNone(LIST_URL);
  });

  it('keeps polling after a failed refresh while a document is pending', () => {
    vi.useFakeTimers();
    loadWith([raw('a', 'pending')]);

    vi.advanceTimersByTime(2500);
    httpMock.expectOne(LIST_URL).flush(null, apiError(502, 'Bad gateway'));
    expect(state.snapshot.loadFailed).toBe(true);

    vi.advanceTimersByTime(2500);
    httpMock.expectOne(LIST_URL).flush([raw('a', 'processed')]);
    expect(state.snapshot.loadFailed).toBe(false);
  });

  it('uploads a PDF, shows it as in progress, then adds the pending document first', () => {
    vi.useFakeTimers();
    loadWith([raw('a', 'processed')]);

    state.upload([pdf()]);
    expect(state.snapshot.uploads.map((upload) => upload.filename)).toEqual(['regulament.pdf']);

    const request = httpMock.expectOne(LIST_URL);
    expect(request.request.method).toBe('POST');
    request.flush(raw('b', 'pending'), { status: 202, statusText: 'Accepted' });

    expect(state.snapshot.uploads).toEqual([]);
    expect(state.snapshot.documents.map((document) => document.id)).toEqual(['b', 'a']);

    vi.advanceTimersByTime(2500);
    httpMock.expectOne(LIST_URL).flush([raw('b', 'processed'), raw('a', 'processed')]);
  });

  it('rejects a file that is not a PDF without calling the server', () => {
    loadWith([]);

    state.upload([new File(['text'], 'notes.txt', { type: 'text/plain' })]);

    httpMock.expectNone(LIST_URL);
    expect(state.snapshot.failures).toHaveLength(1);
    expect(state.snapshot.failures[0].filename).toBe('notes.txt');
    expect(state.snapshot.failures[0].message).toBe('Only PDF files can be uploaded.');
  });

  it('rejects an empty file and a file over 50 MB', () => {
    loadWith([]);
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });
    const huge = pdf('huge.pdf');
    Object.defineProperty(huge, 'size', { value: 51 * 1024 * 1024 });

    state.upload([empty, huge]);

    httpMock.expectNone(LIST_URL);
    expect(state.snapshot.failures.map((failure) => failure.message)).toEqual([
      'This file is empty.',
      'This file is larger than 50 MB.',
    ]);
  });

  it('shows the server message when an upload is rejected as a duplicate', () => {
    loadWith([]);

    state.upload([pdf('carta.pdf')]);
    httpMock.expectOne(LIST_URL).flush(
      {
        error: { code: 'conflict', message: 'This document was already uploaded to the project' },
      },
      apiError(409, 'Conflict'),
    );

    expect(state.snapshot.uploads).toEqual([]);
    expect(state.snapshot.documents).toEqual([]);
    expect(state.snapshot.failures).toEqual([
      expect.objectContaining({
        filename: 'carta.pdf',
        message: 'This document was already uploaded to the project',
      }),
    ]);
  });

  it('falls back to a generic message when the upload error has no server message', () => {
    loadWith([]);

    state.upload([pdf('carta.pdf')]);
    httpMock.expectOne(LIST_URL).flush('boom', apiError(500, 'Server error'));

    expect(state.snapshot.failures[0].message).toBe("Couldn't upload this file.");
  });

  it('says the server is unreachable on a network error', () => {
    loadWith([]);

    state.upload([pdf('carta.pdf')]);
    httpMock.expectOne(LIST_URL).error(new ProgressEvent('error'));

    expect(state.snapshot.failures[0].message).toBe(
      "Can't reach the server. Check your connection and try again.",
    );
  });

  it('uploads at most two files at the same time', () => {
    loadWith([]);

    state.upload([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);

    const first = httpMock.match(LIST_URL);
    expect(first).toHaveLength(2);
    expect(state.snapshot.uploads).toHaveLength(3);

    first[0].flush(raw('a', 'processed'), { status: 202, statusText: 'Accepted' });
    const next = httpMock.match(LIST_URL);
    expect(next).toHaveLength(1);
  });

  it('removes a document after a successful delete', () => {
    loadWith([raw('a', 'processed'), raw('b', 'processed')]);

    state.remove('a');
    expect(state.snapshot.deleting).toEqual(['a']);
    httpMock.expectOne(`${LIST_URL}/a`).flush(null, { status: 204, statusText: 'No Content' });

    expect(state.snapshot.deleting).toEqual([]);
    expect(state.snapshot.documents.map((document) => document.id)).toEqual(['b']);
  });

  it('keeps the document and reports the server message when delete is refused', () => {
    loadWith([raw('a', 'processed', 'Carta Universității')]);

    state.remove('a');
    httpMock
      .expectOne(`${LIST_URL}/a`)
      .flush(
        { error: { code: 'conflict', message: 'This document is cited by 2 indicator versions' } },
        apiError(409, 'Conflict'),
      );

    expect(state.snapshot.documents.map((document) => document.id)).toEqual(['a']);
    expect(state.snapshot.deleting).toEqual([]);
    expect(state.snapshot.failures).toEqual([
      expect.objectContaining({
        filename: 'Carta Universității',
        message: 'This document is cited by 2 indicator versions',
      }),
    ]);
  });

  it('ignores a repeated delete while one is in progress', () => {
    loadWith([raw('a', 'processed')]);

    state.remove('a');
    state.remove('a');

    expect(httpMock.match(`${LIST_URL}/a`)).toHaveLength(1);
  });

  it('dismisses a failure by key', () => {
    loadWith([]);
    state.upload([new File(['x'], 'notes.txt', { type: 'text/plain' })]);
    const key = state.snapshot.failures[0].key;

    state.dismissFailure(key);

    expect(state.snapshot.failures).toEqual([]);
  });

  it('ignores a list response that arrives after switching project', () => {
    state.load('project-1');
    const stale = httpMock.expectOne(LIST_URL);

    state.load('project-2');
    stale.flush([raw('a', 'processed')]);
    httpMock
      .expectOne('http://localhost:8000/projects/project-2/documents')
      .flush([raw('z', 'processed')]);

    expect(state.snapshot.documents.map((document) => document.id)).toEqual(['z']);
  });

  it('exposes the document and ready counts', () => {
    loadWith([raw('a', 'processed'), raw('b', 'pending'), raw('c', 'failed')]);
    let total = -1;
    let ready = -1;
    state.documentCount$.subscribe((value) => (total = value));
    state.readyCount$.subscribe((value) => (ready = value));

    expect(total).toBe(3);
    expect(ready).toBe(1);
  });
});
