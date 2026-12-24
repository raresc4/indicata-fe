import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { projectSummary } from '../../mocks/project-summary.mock';
import { ProjectFilterControls, ProjectSummary } from '../../models/project-summary.model';
import { SEARCH_DEBOUNCE_MS } from '../../services/project-filter-form';
import { ProjectApiService } from '../../services/project-api.service';
import { ProjectsPage } from './projects-page';

function text(host: HTMLElement): string {
  return (host.textContent ?? '').replace(/\s+/g, ' ');
}

describe('ProjectsPage', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<ProjectsPage>>;
  let host: HTMLElement;
  let api: ProjectApiService;
  let dialogResult: Observable<boolean | undefined>;
  let dialogOpen: ReturnType<typeof vi.fn>;

  function render(projects: readonly ProjectSummary[]): void {
    api.list = () => of(projects);
    mount();
  }

  function mount(): void {
    fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  }

  function cards(): readonly HTMLElement[] {
    return Array.from(host.querySelectorAll<HTMLElement>('app-project-card'));
  }

  function openMenuAndChooseDelete(projectName: string): void {
    const trigger = host.querySelector<HTMLButtonElement>(
      `button[aria-label="Actions for ${projectName}"]`,
    );
    trigger?.click();
    fixture.detectChanges();
    const item = Array.from(
      globalThis.document.querySelectorAll<HTMLElement>('.mat-mdc-menu-panel [role="menuitem"]'),
    ).find((candidate) => candidate.textContent?.includes('Delete project'));
    item?.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    dialogResult = of(true);
    dialogOpen = vi.fn(() => ({ afterClosed: () => dialogResult }));
    TestBed.configureTestingModule({
      imports: [ProjectsPage],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: dialogOpen } },
      ],
    });
    api = TestBed.inject(ProjectApiService);
  });

  it('shows the page heading and a link to create a project', () => {
    render([projectSummary({ id: 'a' })]);

    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Projects');
    const link = Array.from(host.querySelectorAll('main a')).find((anchor) =>
      anchor.textContent?.includes('New project'),
    );
    expect(link?.getAttribute('href')).toBe('/new-project');
  });

  it('shows a loading message until the list arrives', () => {
    api.list = () => NEVER;
    mount();

    expect(text(host)).toContain('Loading projects');
  });

  it('shows an empty state with a link to the wizard when there are no projects', () => {
    render([]);

    expect(text(host)).toContain('No projects yet');
    const link = Array.from(host.querySelectorAll('main a')).find((anchor) =>
      anchor.textContent?.includes('Create your first project'),
    );
    expect(link?.getAttribute('href')).toBe('/new-project');
  });

  it('shows an alert with a Retry button when the list cannot be loaded', () => {
    api.list = () => throwError(() => new Error('boom'));
    mount();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't load your projects.");

    api.list = () => of([projectSummary({ id: 'a', name: 'Recovered' })]);
    alert?.querySelector('button')?.click();
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(text(host)).toContain('Recovered');
  });

  it('shows a card for each project in the order the server returned them', () => {
    render([
      projectSummary({ id: 'a', name: 'First' }),
      projectSummary({ id: 'b', name: 'Second' }),
    ]);

    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).toContain('First');
    expect(cards()[1].textContent).toContain('Second');
  });

  describe('deleting', () => {
    beforeEach(() => {
      render([
        projectSummary({ id: 'a', name: 'First' }),
        projectSummary({ id: 'b', name: 'Second' }),
      ]);
    });

    it('asks for confirmation naming the project', () => {
      api.delete = vi.fn(() => of(undefined));

      openMenuAndChooseDelete('First');

      expect(dialogOpen).toHaveBeenCalledTimes(1);
      const data = dialogOpen.mock.calls[0][1].data;
      expect(data.title).toBe('Delete this project?');
      expect(data.message).toContain('"First"');
      expect(data.confirmLabel).toBe('Delete');
    });

    it('removes the card once the delete is confirmed and succeeds', () => {
      api.delete = vi.fn(() => of(undefined));

      openMenuAndChooseDelete('First');

      expect(api.delete).toHaveBeenCalledWith('a');
      expect(cards()).toHaveLength(1);
      expect(text(host)).not.toContain('First');
    });

    it('deletes nothing when the dialog is cancelled', () => {
      dialogResult = of(false);
      api.delete = vi.fn(() => of(undefined));

      openMenuAndChooseDelete('First');

      expect(api.delete).not.toHaveBeenCalled();
      expect(cards()).toHaveLength(2);
    });

    it('shows the server message in a dismissible alert when the delete fails', () => {
      api.delete = () =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 500,
              error: { error: { code: 'ERR', message: 'Database is busy' } },
            }),
        );

      openMenuAndChooseDelete('First');

      const alert = host.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('First');
      expect(alert?.textContent).toContain('Database is busy');
      expect(cards()).toHaveLength(2);

      host
        .querySelector<HTMLButtonElement>('button[aria-label="Dismiss message about First"]')
        ?.click();
      fixture.detectChanges();
      expect(host.querySelector('[role="alert"]')).toBeNull();
    });

    it('marks the card as busy while the delete is running', () => {
      api.delete = () => NEVER;

      openMenuAndChooseDelete('First');

      expect(cards()[0].querySelector('article')?.getAttribute('aria-busy')).toBe('true');
      expect(cards()[1].querySelector('article')?.getAttribute('aria-busy')).toBeNull();
    });
  });

  describe('filtering', () => {
    function form(): FormGroup<ProjectFilterControls> {
      return (
        fixture.componentInstance as unknown as { filterForm: FormGroup<ProjectFilterControls> }
      ).filterForm;
    }

    function names(): readonly string[] {
      return cards().map((card) => card.querySelector('h3')?.textContent?.trim() ?? '');
    }

    beforeEach(() => {
      render([
        projectSummary({
          id: 'a',
          name: 'Charlie',
          level: 'doctorate',
          status: 'complete',
          universityAcronym: 'UPT',
          lastActivityAt: '2026-01-01T00:00:00Z',
        }),
        projectSummary({
          id: 'b',
          name: 'Alpha',
          level: 'master',
          status: 'in_progress',
          universityAcronym: 'UVT',
          universityName: 'Universitatea de Vest din Timișoara',
          lastActivityAt: '2026-03-01T00:00:00Z',
        }),
        projectSummary({
          id: 'c',
          name: 'Bravo',
          level: 'master',
          status: 'not_started',
          universityAcronym: 'UPT',
          lastActivityAt: '2026-02-01T00:00:00Z',
        }),
      ]);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows the toolbar and the project count once projects exist', () => {
      expect(host.querySelector('[role="search"]')).not.toBeNull();
      expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe('3 projects');
    });

    it('hides the toolbar when there are no projects', () => {
      render([]);

      expect(host.querySelector('[role="search"]')).toBeNull();
    });

    it('lists the most recently active project first by default', () => {
      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    });

    it('filters by level and updates the count', () => {
      form().controls.level.setValue('doctorate');
      fixture.detectChanges();

      expect(names()).toEqual(['Charlie']);
      expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
        'Showing 1 of 3 projects',
      );
    });

    it('filters by status', () => {
      form().controls.status.setValue('not_started');
      fixture.detectChanges();

      expect(names()).toEqual(['Bravo']);
    });

    it('sorts by name', () => {
      form().controls.sort.setValue('name');
      fixture.detectChanges();

      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    });

    it('searches after a short pause in typing', () => {
      vi.useFakeTimers();
      const input = host.querySelector<HTMLInputElement>('input[type="search"]');
      if (input === null) {
        throw new Error('Search input not found');
      }

      input.value = 'timisoara vest';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(names()).toHaveLength(3);

      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(names()).toEqual(['Alpha']);
    });

    it('shows a no-results state and clears the filters from it', () => {
      form().controls.level.setValue('doctorate');
      form().controls.status.setValue('in_progress');
      fixture.detectChanges();

      expect(names()).toEqual([]);
      expect(text(host)).toContain('No projects match your filters');
      expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
        'Showing 0 of 3 projects',
      );

      const clear = Array.from(host.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Clear filters'),
      );
      clear?.click();
      fixture.detectChanges();

      expect(names()).toHaveLength(3);
      expect(form().getRawValue().level).toBe('all');
      expect(form().getRawValue().status).toBe('all');
    });

    it('keeps the toolbar and all controls free of accessibility violations', async () => {
      const results = await axe.run(host, {
        rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
      });
      expect(results.violations).toEqual([]);
    });
  });

  it('has no detectable accessibility violations', async () => {
    render([projectSummary({ id: 'a' })]);

    const results = await axe.run(host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
