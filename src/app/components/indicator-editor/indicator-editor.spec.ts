import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { NEVER, Subject, of, throwError } from 'rxjs';

import { INDICATOR_A111_CONTENT, INDICATOR_A111_VERSIONS } from '../../mocks/indicator-a111.mock';
import {
  INDICATOR_CONTENT_EMPTY,
  INDICATOR_CONTENT_SOURCED,
} from '../../mocks/indicator-content-states.mock';
import { stubIndicatorApi } from '../../mocks/indicator-api.stub';
import { Indicator } from '../../models/indicator.model';
import { GenerationBatchApiService } from '../../services/generation-batch-api.service';
import { IndicatorApiService, IndicatorDetail } from '../../services/indicator-api.service';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { IndicatorEditor } from './indicator-editor';

const BASE_INDICATOR: Indicator = {
  id: 'ind-test',
  code: 'A.1.1.1',
  title: 'Test indicator title',
  position: 1,
  status: 'ready',
};

function loadDetail(state: IndicatorStateService, detail: IndicatorDetail): void {
  const api = TestBed.inject(IndicatorApiService);
  api.getIndicatorDetail = () => of(detail);
  state.selectIndicator(detail.indicator.code);
}

function render(): ReturnType<typeof TestBed.createComponent<IndicatorEditor>> {
  const fixture = TestBed.createComponent(IndicatorEditor);
  fixture.detectChanges();
  return fixture;
}

describe('IndicatorEditor', () => {
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditor],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        IndicatorStateService,
        UnsavedChangesGuard,
      ],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
  });

  it('renders the empty view when the indicator has no content', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'empty' },
      content: INDICATOR_CONTENT_EMPTY,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-empty-view')).not.toBeNull();
  });

  it('renders the generating view while synthesizing', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'generating' },
      content: INDICATOR_CONTENT_EMPTY,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-generating-view')).not.toBeNull();
  });

  it('renders the draft view when ready with marked content', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'ready' },
      content: INDICATOR_A111_CONTENT,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('renders the draft view for fully-sourced content', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'ready' },
      content: INDICATOR_CONTENT_SOURCED,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('falls back to the empty view when a failed indicator has no content', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'failed' },
      content: INDICATOR_CONTENT_EMPTY,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-empty-view')).not.toBeNull();
  });

  it('renders the draft view for a failed indicator that still has version content', () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'failed' },
      content: INDICATOR_A111_CONTENT,
      sources: [],
      versions: [],
      currentVersionId: 'ver-recovered',
      currentVersionContent: INDICATOR_A111_CONTENT,
    });
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('surfaces an inline alert when a save fails and retries on demand', () => {
    const api = TestBed.inject(IndicatorApiService);
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'ready' },
      content: INDICATOR_A111_CONTENT,
      sources: [],
      versions: INDICATOR_A111_VERSIONS,
      currentVersionId: INDICATOR_A111_VERSIONS[0].id,
      currentVersionContent: INDICATOR_A111_CONTENT,
    });
    const fixture = render();

    let shouldFail = true;
    api.saveVersion = () =>
      shouldFail
        ? throwError(() => new Error('offline'))
        : of({
            indicator: { ...BASE_INDICATOR, status: 'ready' },
            content: INDICATOR_A111_CONTENT,
            sources: [],
            versions: INDICATOR_A111_VERSIONS,
            currentVersionId: INDICATOR_A111_VERSIONS[0].id,
            currentVersionContent: INDICATOR_A111_CONTENT,
          });
    state.saveActiveVersion();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
    expect(alert).not.toBeNull();

    shouldFail = false;
    const retry = alert?.querySelector('button') as HTMLButtonElement;
    retry.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('has no detectable accessibility violations', async () => {
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'ready' },
      content: INDICATOR_A111_CONTENT,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
    const fixture = render();
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it('has no detectable accessibility violations for the inline save error', async () => {
    const api = TestBed.inject(IndicatorApiService);
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'ready' },
      content: INDICATOR_A111_CONTENT,
      sources: [],
      versions: INDICATOR_A111_VERSIONS,
      currentVersionId: INDICATOR_A111_VERSIONS[0].id,
      currentVersionContent: INDICATOR_A111_CONTENT,
    });
    const fixture = render();
    api.saveVersion = () => throwError(() => new Error('offline'));
    state.saveActiveVersion();
    fixture.detectChanges();
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorEditor generation failures', () => {
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditor],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        IndicatorStateService,
        UnsavedChangesGuard,
      ],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, id: 'id-A.1.1.1', status: 'empty' },
      content: INDICATOR_CONTENT_EMPTY,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
  });

  function failGeneration(status: number): ReturnType<typeof render> {
    const fixture = render();
    TestBed.inject(IndicatorApiService).generate = () =>
      throwError(() => new HttpErrorResponse({ status }));
    state.generate();
    fixture.detectChanges();
    return fixture;
  }

  function alertText(fixture: ReturnType<typeof render>): string {
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    return (alert?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  it('asks for documents and links to the documents page when none are processed', () => {
    const fixture = failGeneration(409);

    expect(alertText(fixture)).toContain(
      'Upload at least one document and wait until it has finished processing before generating.',
    );
    const link = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"] a');
    expect(link?.getAttribute('href')).toBe('/project/project-1/documents');
    expect(fixture.nativeElement.querySelector('app-indicator-empty-view')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-indicator-generating-view')).toBeNull();
  });

  it('tells the user to try again when the language model cannot be reached', () => {
    const fixture = failGeneration(502);

    expect(alertText(fixture)).toContain('the language model could not be reached');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"] a')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-indicator-empty-view')).not.toBeNull();
  });

  it('shows a generic message for any other failure', () => {
    const fixture = failGeneration(500);

    expect(alertText(fixture)).toContain("Couldn't generate this indicator.");
  });

  it('removes the alert when it is dismissed', () => {
    const fixture = failGeneration(409);

    const dismiss = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[role="alert"] button[aria-label="Dismiss message"]',
    );
    dismiss?.click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  it('shows no alert before any failure', () => {
    const fixture = render();

    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  it('has no detectable accessibility violations with the alert shown', async () => {
    const fixture = failGeneration(409);

    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });

    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorEditor load states', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const READY: IndicatorDetail = {
    indicator: { ...BASE_INDICATOR, status: 'ready' },
    content: INDICATOR_A111_CONTENT,
    sources: [],
    versions: INDICATOR_A111_VERSIONS,
    currentVersionId: INDICATOR_A111_VERSIONS[0].id,
    currentVersionContent: INDICATOR_A111_CONTENT,
  };

  function text(fixture: ReturnType<typeof render>): string {
    return (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditor],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        IndicatorStateService,
        UnsavedChangesGuard,
      ],
    });
    api = TestBed.inject(IndicatorApiService);
    stubIndicatorApi(api);
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
  });

  it('shows a loading message and marks nothing busy once the indicator has loaded', () => {
    const pending = new Subject<IndicatorDetail>();
    api.getIndicatorDetail = () => pending.asObservable();
    state.selectIndicator('A.1.1.1');
    const fixture = render();

    expect(text(fixture)).toContain('Loading…');
    expect(text(fixture)).not.toContain('Select an indicator to begin.');

    pending.next(READY);
    pending.complete();
    fixture.detectChanges();

    expect(text(fixture)).not.toContain('Loading…');
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('shows an alert with Retry when the first indicator cannot be loaded', () => {
    api.getIndicatorDetail = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.selectIndicator('A.1.1.1');
    const fixture = render();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain("Couldn't load this indicator.");

    api.getIndicatorDetail = () => of(READY);
    (alert.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('keeps the open indicator and shows the alert above it when opening another one fails', () => {
    api.getIndicatorDetail = () => of(READY);
    state.selectIndicator('A.1.1.1');
    const fixture = render();
    api.getIndicatorDetail = () => throwError(() => new HttpErrorResponse({ status: 404 }));

    state.selectIndicator('A.1.1.2');
    fixture.detectChanges();

    expect(text(fixture)).toContain("This indicator isn't available.");
    expect(fixture.nativeElement.querySelector('app-indicator-draft-view')).not.toBeNull();
  });

  it('reports a failed version load as a load problem, not a save problem', () => {
    api.getIndicatorDetail = () => of(READY);
    state.selectIndicator('A.1.1.1');
    const fixture = render();
    api.getVersion = () => throwError(() => new HttpErrorResponse({ status: 500 }));

    state.loadVersion('ver-older');
    fixture.detectChanges();

    expect(text(fixture)).toContain("Couldn't load this version.");
    expect(text(fixture)).not.toContain("Couldn't save your changes.");
  });

  it('does not show tree failures inside the editor', () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.loadTree('project-1');
    const fixture = render();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('has no detectable accessibility violations with the load alert shown', async () => {
    api.getIndicatorDetail = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.selectIndicator('A.1.1.1');
    const fixture = render();

    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('IndicatorEditor with a running batch', () => {
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditor],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        IndicatorStateService,
        UnsavedChangesGuard,
      ],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    const batchApi = TestBed.inject(GenerationBatchApiService);
    batchApi.get = () => of(null);
    batchApi.start = () =>
      of({
        batchId: 'batch-1',
        active: true,
        total: 1,
        queued: 1,
        running: 0,
        succeeded: 0,
        failed: 0,
        items: [{ indicatorId: 'ind-test', code: 'A.1.1.1', status: 'queued', error: null }],
      });
    batchApi.watch = () => NEVER;
    state = TestBed.inject(IndicatorStateService);
    state.loadTree('project-1');
    loadDetail(state, {
      indicator: { ...BASE_INDICATOR, status: 'empty' },
      content: INDICATOR_CONTENT_EMPTY,
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    });
  });

  function generateButtons(
    fixture: ReturnType<typeof TestBed.createComponent<IndicatorEditor>>,
  ): HTMLButtonElement[] {
    return (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).filter((button) => /^Generate/.test((button.textContent ?? '').trim()));
  }

  it('keeps Generate enabled and shows no hint when no batch is running', () => {
    const fixture = render();

    expect(generateButtons(fixture).every((button) => !button.disabled)).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('part of the batch');
  });

  it('disables both Generate buttons and explains why while the indicator waits in the batch', () => {
    state.generateAllEmpty();
    const fixture = render();

    expect(generateButtons(fixture).length).toBe(2);
    expect(generateButtons(fixture).every((button) => button.disabled)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'This indicator is part of the batch that is generating now.',
    );
  });

  it('has no detectable accessibility violations while the indicator waits in the batch', async () => {
    state.generateAllEmpty();
    const fixture = render();

    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
