import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import axe from 'axe-core';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { stubIndicatorApi } from '../../mocks/indicator-api.stub';
import { GenerationBatch, GenerationBatchEvent } from '../../models/generation-batch.model';
import { GenerationBatchApiService } from '../../services/generation-batch-api.service';
import { IndicatorApiService } from '../../services/indicator-api.service';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { IndicatorTree } from './indicator-tree';

function rows(fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>): HTMLElement[] {
  return Array.from(fixture.nativeElement.querySelectorAll('app-indicator-tree-row'));
}

function searchInput(
  fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>,
): HTMLInputElement {
  return fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
}

describe('IndicatorTree', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    state.toggleDomain('domain-a');
    state.toggleDomain('domain-b');
    state.toggleDomain('domain-c');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();
  });

  it('renders a row for every indicator in the fixture tree', () => {
    expect(rows(fixture).length).toBe(39);
  });

  it('shows no reviewed progress header or bar', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent ?? '').not.toContain('reviewed');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('narrows rows when typing a query in the search field', () => {
    const input = searchInput(fixture);
    input.value = 'A.1.1';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const codes = rows(fixture).map((row) => row.getAttribute('aria-label') ?? '');
    expect(codes.length).toBe(2);
    expect(codes.every((label) => label.startsWith('A.1.1'))).toBe(true);
  });

  it('commands selectIndicator and marks the active row with aria-current', () => {
    const first = rows(fixture)[0];
    first.click();
    fixture.detectChanges();

    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.1');
    const active = fixture.nativeElement.querySelector(
      'app-indicator-tree-row[aria-current="true"]',
    ) as HTMLElement | null;
    expect(active?.getAttribute('aria-label')).toContain('A.1.1.1');
  });

  it('renders a legend of the three statuses', () => {
    const footer = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(footer).toContain('Empty');
    expect(footer).toContain('Draft');
    expect(footer).toContain('Failed');
    expect(footer).not.toContain('Review');
    expect(footer).not.toContain('Approved');
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorTree with an empty project', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    TestBed.inject(IndicatorApiService).getProjectIndicators = () => of([]);
    TestBed.inject(IndicatorStateService).loadTree('project-empty');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();
  });

  it('shows the empty-project message instead of the no-match message', () => {
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('This project has no indicators yet.');
    expect(text).not.toContain('No indicators match.');
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorTree load states', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  function text(): string {
    return (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
  });

  it('shows a loading message until the list has loaded', () => {
    api.getProjectIndicators = () => new Subject<never>().asObservable();
    state.loadTree('project-1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();

    expect(text()).toContain('Loading indicators…');
    expect(text()).not.toContain('No indicators match.');
  });

  it('shows an alert with Retry when the list cannot be loaded and reloads on Retry', () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.loadTree('project-1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain("Couldn't load the indicators.");

    stubIndicatorApi(api);
    (alert.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    state.toggleDomain('domain-a');
    fixture.detectChanges();
    expect(rows(fixture).length).toBeGreaterThan(0);
  });

  it('says the project is unavailable without a Retry button for a 404', () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    state.loadTree('project-1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain("This project isn't available.");
    expect(alert.querySelector('button')).toBeNull();
  });

  it('has no detectable accessibility violations with the alert shown', async () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.loadTree('project-1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();

    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorTree unsaved changes', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;
  let state: IndicatorStateService;
  const open = vi.fn();

  function answerWith(choice: 'save' | 'discard' | 'cancel'): void {
    open.mockReturnValue({ afterClosed: () => of(choice) });
  }

  beforeEach(() => {
    open.mockReset();
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [
        provideHttpClient(),
        IndicatorStateService,
        UnsavedChangesGuard,
        { provide: MatDialog, useValue: { open } },
      ],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    state.toggleDomain('domain-a');
    state.selectIndicator('A.1.1.1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();
  });

  it('opens the next indicator straight away when nothing is unsaved', () => {
    rows(fixture)[1].click();

    expect(open).not.toHaveBeenCalled();
    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.1');
  });

  it('asks before leaving an edited indicator and stays when cancelled', () => {
    state.markDirty();
    answerWith('cancel');

    rows(fixture)[1].click();

    expect(open).toHaveBeenCalledTimes(1);
    expect(state.snapshot.saveStatus).toBe('dirty');
  });

  it('moves to the clicked indicator after the changes are discarded', () => {
    const api = TestBed.inject(IndicatorApiService);
    const opened: string[] = [];
    api.getIndicatorDetail = (_projectId: string, indicatorId: string) => {
      opened.push(indicatorId);
      return of({
        indicator: {
          id: indicatorId,
          code: 'A.1.1.2',
          title: 'Second',
          position: 2,
          status: 'empty',
        },
        content: { sections: [] },
        sources: [],
        versions: [],
        currentVersionId: null,
        currentVersionContent: null,
      });
    };
    state.markDirty();
    answerWith('discard');

    rows(fixture)[1].click();

    expect(opened).toEqual(['id-A.1.1.2']);
    expect(state.snapshot.saveStatus).toBe('idle');
  });
});

describe('IndicatorTree filters and rows', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    state.toggleDomain('domain-a');
    state.toggleDomain('domain-b');
    state.toggleDomain('domain-c');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();
  });

  function filterButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector(
      'button[aria-controls="indicator-status-filter"]',
    ) as HTMLButtonElement;
  }

  function checkStatus(label: string): void {
    const box = Array.from(
      fixture.nativeElement.querySelectorAll('#indicator-status-filter label'),
    ).find((candidate) => ((candidate as HTMLElement).textContent ?? '').includes(label));
    const input = (box as HTMLElement).querySelector('input') as HTMLInputElement;
    input.click();
    fixture.detectChanges();
  }

  it('does not mark the filter button active while no status is selected', () => {
    expect(filterButton().getAttribute('aria-label')).toBe('Filter by status');
    expect(filterButton().querySelector('.bg-primary')).toBeNull();
  });

  it('marks the filter button active once a status is selected', () => {
    filterButton().click();
    fixture.detectChanges();

    checkStatus('Draft');

    expect(filterButton().getAttribute('aria-label')).toBe('Filter by status, filter active');
    expect(filterButton().querySelector('.bg-primary')).not.toBeNull();
    expect(rows(fixture).length).toBeLessThan(39);
  });

  it('offers to clear the filters when nothing matches and restores every row', () => {
    filterButton().click();
    fixture.detectChanges();
    checkStatus('Failed');

    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('No indicators match.');
    const clear = Array.from(fixture.nativeElement.querySelectorAll('nav button')).find((button) =>
      ((button as HTMLButtonElement).textContent ?? '').includes('Clear filters'),
    ) as HTMLButtonElement;

    clear.click();
    fixture.detectChanges();

    expect(rows(fixture).length).toBe(39);
    expect(filterButton().getAttribute('aria-label')).toBe('Filter by status');
  });

  it('reserves the row border so the active row does not shift the layout', () => {
    state.selectIndicator('A.1.1.1');
    fixture.detectChanges();

    const [active, other] = rows(fixture);

    expect(active.classList.contains('border-l-2')).toBe(true);
    expect(active.classList.contains('border-primary')).toBe(true);
    expect(other.classList.contains('border-l-2')).toBe(true);
    expect(other.classList.contains('border-transparent')).toBe(true);
  });
});

describe('IndicatorTree batch generation', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorTree>>;
  let state: IndicatorStateService;
  let batchApi: GenerationBatchApiService;
  let stream: Subject<GenerationBatchEvent>;
  let started: number;

  function batchOf(overrides: Partial<GenerationBatch> = {}): GenerationBatch {
    return {
      batchId: 'batch-1',
      active: true,
      total: 4,
      queued: 3,
      running: 1,
      succeeded: 0,
      failed: 0,
      items: [],
      ...overrides,
    };
  }

  function generateButton(): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    return buttons.find((button) =>
      /Generate all empty|Generating/.test(button.textContent ?? ''),
    ) as HTMLButtonElement;
  }

  function label(): string {
    return (generateButton().textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function emptyCount(): number {
    let count = -1;
    state.batchGeneration$.subscribe((view) => (count = view.emptyCount)).unsubscribe();
    return count;
  }

  async function expectNoViolations(): Promise<void> {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorTree],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    batchApi = TestBed.inject(GenerationBatchApiService);
    stream = new Subject<GenerationBatchEvent>();
    started = 0;
    batchApi.get = () => of(null);
    batchApi.start = () => {
      started += 1;
      return of(batchOf());
    };
    batchApi.watch = () => stream.asObservable();
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    fixture = TestBed.createComponent(IndicatorTree);
    fixture.detectChanges();
  });

  it('offers to generate every empty indicator and shows how many there are', () => {
    expect(emptyCount()).toBeGreaterThan(0);
    expect(label()).toBe(`Generate all empty (${emptyCount()})`);
    expect(generateButton().getAttribute('aria-disabled')).toBe('false');
  });

  it('starts a batch on click and shows progress', () => {
    generateButton().click();
    fixture.detectChanges();

    expect(started).toBe(1);
    expect(label()).toBe('Generating 0/4…');
    expect(generateButton().getAttribute('aria-disabled')).toBe('true');
    expect(generateButton().getAttribute('aria-busy')).toBe('true');

    stream.next({ kind: 'progress', batch: batchOf({ succeeded: 2, failed: 1, queued: 0 }) });
    fixture.detectChanges();

    expect(label()).toBe('Generating 3/4…');
  });

  it('ignores clicks while a batch is running and keeps keyboard focus on the button', () => {
    generateButton().focus();
    generateButton().click();
    fixture.detectChanges();

    generateButton().click();
    fixture.detectChanges();

    expect(started).toBe(1);
    expect(document.activeElement).toBe(generateButton());
  });

  it('shows a summary once the batch is done and lets it be dismissed', () => {
    generateButton().click();
    stream.next({
      kind: 'done',
      batch: batchOf({ active: false, queued: 0, running: 0, succeeded: 3, failed: 1 }),
    });
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect((status.textContent ?? '').replace(/\s+/g, ' ')).toContain(
      'Generated 3 indicators, 1 failed.',
    );
    expect(label()).toMatch(/^Generate all empty/);

    (status.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(status.textContent?.trim()).toBe('');
  });

  it('explains why indicators failed when the server gave a reason', () => {
    generateButton().click();
    stream.next({
      kind: 'done',
      batch: batchOf({
        active: false,
        queued: 0,
        running: 0,
        succeeded: 12,
        failed: 22,
        items: [
          {
            indicatorId: 'ind-1',
            code: 'A.1.1.1',
            status: 'failed',
            error: 'Language model quota exceeded: The usage limit has been reached',
          },
        ],
      }),
    });
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect((status.textContent ?? '').replace(/\s+/g, ' ')).toContain(
      'Generated 12 indicators, 22 failed. Reason: Language model quota exceeded: The usage limit has been reached.',
    );
  });

  it('uses the singular for one generated indicator and omits a zero failure count', () => {
    generateButton().click();
    stream.next({
      kind: 'done',
      batch: batchOf({ active: false, queued: 0, running: 0, succeeded: 1, failed: 0 }),
    });
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect((status.textContent ?? '').replace(/\s+/g, ' ')).toContain('Generated 1 indicator.');
    expect(status.textContent).not.toContain('failed');
  });

  it('shows why a batch could not start and lets the message be dismissed', () => {
    batchApi.start = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { error: { code: 'CONFLICT', message: 'Upload at least one document' } },
          }),
      );

    generateButton().click();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Upload at least one document');
    expect(label()).toMatch(/^Generate all empty/);

    (alert.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('is disabled when no indicator is empty', () => {
    TestBed.inject(IndicatorApiService).getProjectIndicators = () => of([]);
    state.loadTree('project-2');
    fixture.detectChanges();

    expect(label()).toBe('Generate all empty (0)');
    expect(generateButton().getAttribute('aria-disabled')).toBe('true');

    generateButton().click();

    expect(started).toBe(0);
  });

  it('picks up a batch that is already running when the page opens', () => {
    batchApi.get = () => of(batchOf({ succeeded: 1, queued: 2 }));
    state.loadTree('project-3');
    fixture.detectChanges();

    expect(label()).toBe('Generating 1/4…');
  });

  it('has no detectable accessibility violations while generating', async () => {
    generateButton().click();
    fixture.detectChanges();

    await expectNoViolations();
  });

  it('has no detectable accessibility violations with the summary shown', async () => {
    generateButton().click();
    stream.next({
      kind: 'done',
      batch: batchOf({ active: false, queued: 0, running: 0, succeeded: 3, failed: 1 }),
    });
    fixture.detectChanges();

    await expectNoViolations();
  });

  it('has no detectable accessibility violations with the failure message shown', async () => {
    batchApi.start = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    generateButton().click();
    fixture.detectChanges();

    await expectNoViolations();
  });
});
