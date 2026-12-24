import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { projectSummary } from '../../mocks/project-summary.mock';
import { ProjectSummary } from '../../models/project-summary.model';
import { ProjectCard } from './project-card';

function text(host: HTMLElement): string {
  return (host.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('ProjectCard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProjectCard],
      providers: [provideRouter([])],
    });
  });

  function render(project: ProjectSummary): HTMLElement {
    const fixture = TestBed.createComponent(ProjectCard);
    fixture.componentRef.setInput('project', project);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the name, level, university, faculty and programme', () => {
    const host = render(
      projectSummary({
        id: 'p1',
        name: 'UPT · Computer Engineering · Doctorate 2026',
        level: 'doctorate',
        universityAcronym: 'UPT',
        universityName: 'Universitatea Politehnica Timișoara',
        faculty: 'Automatică și Calculatoare',
        programName: 'Calculatoare',
      }),
    );

    expect(host.querySelector('h3')?.textContent?.trim()).toBe(
      'UPT · Computer Engineering · Doctorate 2026',
    );
    const content = text(host);
    expect(content).toContain('Doctorate');
    expect(content).toContain('UPT · Universitatea Politehnica Timișoara');
    expect(content).toContain('Automatică și Calculatoare · Calculatoare');
  });

  it('labels each status with text', () => {
    expect(text(render(projectSummary({ id: 'a', status: 'not_started' })))).toContain(
      'Not started',
    );
    expect(text(render(projectSummary({ id: 'b', status: 'in_progress' })))).toContain(
      'In progress',
    );
    expect(text(render(projectSummary({ id: 'c', status: 'complete' })))).toContain('Complete');
  });

  it('links the title to the indicators when a document is processed', () => {
    const host = render(
      projectSummary({
        id: 'p1',
        indicatorCounts: { total: 5, empty: 5, generating: 0, ready: 0, failed: 0 },
        documentCounts: { total: 1, pending: 0, processed: 1, failed: 0 },
      }),
    );

    expect(host.querySelector('h3 a')?.getAttribute('href')).toBe('/project/p1/indicators');
  });

  it('links the title to the documents when nothing is processed yet', () => {
    const host = render(
      projectSummary({
        id: 'p1',
        documentCounts: { total: 1, pending: 1, processed: 0, failed: 0 },
      }),
    );

    expect(host.querySelector('h3 a')?.getAttribute('href')).toBe('/project/p1/documents');
  });

  it('shows the progress block for the indicators', () => {
    const host = render(
      projectSummary({
        id: 'p1',
        indicatorCounts: { total: 39, empty: 27, generating: 0, ready: 12, failed: 0 },
      }),
    );

    expect(text(host)).toContain('12 of 39 indicators ready');
  });

  it('explains that a level without indicators has none', () => {
    const host = render(
      projectSummary({
        id: 'p1',
        level: 'bachelor',
        status: 'not_started',
        indicatorCounts: { total: 0, empty: 0, generating: 0, ready: 0, failed: 0 },
      }),
    );

    expect(text(host)).toContain('No indicators for this level yet');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('counts documents and calls out processing and failed ones only when present', () => {
    const quiet = text(
      render(
        projectSummary({
          id: 'a',
          indicatorCounts: { total: 0, empty: 0, generating: 0, ready: 0, failed: 0 },
          documentCounts: { total: 1, pending: 0, processed: 1, failed: 0 },
        }),
      ),
    );
    expect(quiet).toContain('1 document');
    expect(quiet).not.toContain('processing');
    expect(quiet).not.toContain('failed');

    const busy = text(
      render(
        projectSummary({
          id: 'b',
          indicatorCounts: { total: 0, empty: 0, generating: 0, ready: 0, failed: 0 },
          documentCounts: { total: 6, pending: 2, processed: 3, failed: 1 },
        }),
      ),
    );
    expect(busy).toContain('6 documents');
    expect(busy).toContain('2 processing');
    expect(busy).toContain('1 failed');
  });

  it('says there are no documents yet', () => {
    const host = render(
      projectSummary({
        id: 'a',
        documentCounts: { total: 0, pending: 0, processed: 0, failed: 0 },
      }),
    );

    expect(text(host)).toContain('No documents yet');
  });

  it('shows the last activity as a time element', () => {
    const host = render(projectSummary({ id: 'a', lastActivityAt: '2020-01-01T00:00:00Z' }));

    const time = host.querySelector('time');
    expect(time?.getAttribute('datetime')).toBe('2020-01-01T00:00:00Z');
    expect(time?.textContent).toContain('Active');
    expect(time?.textContent).toContain('years ago');
  });

  describe('actions menu', () => {
    function mount(project: ProjectSummary, deleting = false) {
      const fixture = TestBed.createComponent(ProjectCard);
      fixture.componentRef.setInput('project', project);
      fixture.componentRef.setInput('deleting', deleting);
      fixture.detectChanges();
      return fixture;
    }

    function trigger(host: HTMLElement): HTMLButtonElement {
      const button = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
      if (button === null) {
        throw new Error('Menu trigger not found');
      }
      return button;
    }

    function menuItems(): readonly HTMLElement[] {
      return Array.from(
        globalThis.document.querySelectorAll<HTMLElement>('.mat-mdc-menu-panel [role="menuitem"]'),
      );
    }

    it('names the trigger after the project', () => {
      const fixture = mount(projectSummary({ id: 'p1', name: 'Alpha' }));

      expect(trigger(fixture.nativeElement as HTMLElement).getAttribute('aria-label')).toBe(
        'Actions for Alpha',
      );
    });

    it('offers Documents, Indicators and Delete project', () => {
      const fixture = mount(projectSummary({ id: 'p1' }));

      trigger(fixture.nativeElement as HTMLElement).click();
      fixture.detectChanges();

      expect(menuItems().map((item) => item.textContent?.trim())).toEqual([
        'Documents',
        'Indicators',
        'Delete project',
      ]);
      expect(menuItems()[0].getAttribute('href')).toBe('/project/p1/documents');
      expect(menuItems()[1].getAttribute('href')).toBe('/project/p1/indicators');
    });

    it('emits the project when Delete project is chosen', () => {
      const project = projectSummary({ id: 'p1' });
      const fixture = mount(project);
      const emitted: ProjectSummary[] = [];
      fixture.componentInstance.deleteRequested.subscribe((value) => emitted.push(value));

      trigger(fixture.nativeElement as HTMLElement).click();
      fixture.detectChanges();
      menuItems()[2].click();
      fixture.detectChanges();

      expect(emitted).toEqual([project]);
    });

    it('disables the trigger and marks the card busy while deleting', () => {
      const fixture = mount(projectSummary({ id: 'p1' }), true);
      const host = fixture.nativeElement as HTMLElement;

      expect(trigger(host).disabled).toBe(true);
      expect(host.querySelector('article')?.getAttribute('aria-busy')).toBe('true');
    });
  });

  it('has no detectable accessibility violations', async () => {
    const host = render(projectSummary({ id: 'a' }));

    const results = await axe.run(host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
