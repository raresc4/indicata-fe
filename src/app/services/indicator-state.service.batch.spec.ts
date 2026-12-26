import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { first } from 'rxjs/operators';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BatchGenerationView,
  GenerationBatch,
  GenerationBatchEvent,
  GenerationJobStatus,
} from '../models/generation-batch.model';
import { IndicatorListItemDto } from '../models/indicator-api.model';
import { GenerationBatchApiService } from './generation-batch-api.service';
import { INDICATOR_A111_CONTENT } from '../mocks/indicator-a111.mock';
import { IndicatorApiService, IndicatorDetail } from './indicator-api.service';
import { IndicatorStateService } from './indicator-state.service';
import { flattenRows } from './indicator-selectors';

const LIST: readonly IndicatorListItemDto[] = [
  { id: 'id-1', code: 'A.1.1.1', title: 'First', position: 1, status: 'empty' },
  { id: 'id-2', code: 'A.1.1.2', title: 'Second', position: 2, status: 'ready' },
  { id: 'id-3', code: 'A.1.2.1', title: 'Third', position: 3, status: 'empty' },
  { id: 'id-4', code: 'A.2.1.1', title: 'Fourth', position: 4, status: 'failed' },
];

const AFTER_BATCH: readonly IndicatorListItemDto[] = [
  { ...LIST[0], status: 'ready' },
  LIST[1],
  { ...LIST[2], status: 'failed' },
  LIST[3],
];

function batchOf(
  statuses: readonly [GenerationJobStatus, GenerationJobStatus],
  overrides: Partial<GenerationBatch> = {},
): GenerationBatch {
  const items = [
    { indicatorId: 'id-1', code: 'A.1.1.1', status: statuses[0], error: null },
    { indicatorId: 'id-3', code: 'A.1.2.1', status: statuses[1], error: null },
  ];
  const count = (status: GenerationJobStatus): number =>
    items.filter((item) => item.status === status).length;
  return {
    batchId: 'batch-1',
    active: count('queued') + count('running') > 0,
    total: 2,
    queued: count('queued'),
    running: count('running'),
    succeeded: count('succeeded'),
    failed: count('failed'),
    items,
    ...overrides,
  };
}

function latest<T>(source: Observable<T>): T {
  let value!: T;
  source.pipe(first()).subscribe((emitted) => {
    value = emitted;
  });
  return value;
}

function treeStatuses(state: IndicatorStateService): Record<string, string> {
  return Object.fromEntries(flattenRows(state.snapshot.tree).map((row) => [row.code, row.status]));
}

describe('IndicatorStateService batch generation', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;
  let batchApi: GenerationBatchApiService;
  let stream: Subject<GenerationBatchEvent>;
  let watched: number;
  let unsubscribed: number;
  let started: number;
  let listCalls: number;

  function view(): BatchGenerationView {
    return latest(state.batchGeneration$);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    batchApi = TestBed.inject(GenerationBatchApiService);
    state = TestBed.inject(IndicatorStateService);

    watched = 0;
    unsubscribed = 0;
    started = 0;
    listCalls = 0;
    stream = new Subject<GenerationBatchEvent>();
    api.getProjectIndicators = () => {
      listCalls += 1;
      return of(listCalls === 1 ? LIST : AFTER_BATCH);
    };
    batchApi.get = () => of(null);
    batchApi.start = () => {
      started += 1;
      return of(batchOf(['queued', 'queued']));
    };
    batchApi.watch = () => {
      watched += 1;
      return new Observable<GenerationBatchEvent>((subscriber) => {
        const inner = stream.subscribe(subscriber);
        return () => {
          unsubscribed += 1;
          inner.unsubscribe();
        };
      });
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts only the empty indicators', () => {
    state.loadProjectIndicators('project-1');

    expect(view()).toMatchObject({ emptyCount: 2, active: false, failureMessage: null });
  });

  it('starts a batch and reports progress while rows turn into drafts', () => {
    state.loadProjectIndicators('project-1');

    state.generateAllEmpty();

    expect(started).toBe(1);
    expect(watched).toBe(1);
    expect(view()).toMatchObject({ active: true, completed: 0, total: 2 });

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });

    expect(view()).toMatchObject({ active: true, completed: 1, total: 2 });
    expect(treeStatuses(state)).toEqual({
      'A.1.1.1': 'draft',
      'A.1.1.2': 'draft',
      'A.1.2.1': 'empty',
      'A.2.1.1': 'failed',
    });
  });

  it('shows a summary and reloads the tree when the batch is done', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });
    stream.next({ kind: 'done', batch: batchOf(['succeeded', 'failed']) });

    expect(view()).toMatchObject({ active: false, summary: { succeeded: 1, failed: 1 } });
    expect(treeStatuses(state)['A.1.2.1']).toBe('failed');
    expect(listCalls).toBe(2);
  });

  it('keeps the server reason of the first failure in the summary', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();
    const done = batchOf(['succeeded', 'failed']);

    stream.next({
      kind: 'done',
      batch: {
        ...done,
        items: done.items.map((item) =>
          item.status === 'failed'
            ? { ...item, error: 'Language model quota exceeded: The usage limit has been reached' }
            : item,
        ),
      },
    });

    expect(view().summary).toEqual({
      succeeded: 1,
      failed: 1,
      reason: 'Language model quota exceeded: The usage limit has been reached',
    });
  });

  it('has no reason when nothing failed or the failure carries no message', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();

    stream.next({ kind: 'done', batch: batchOf(['succeeded', 'failed']) });

    expect(view().summary?.reason).toBeNull();
  });

  it('clears the summary when it is dismissed', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();
    stream.next({ kind: 'done', batch: batchOf(['succeeded', 'succeeded']) });

    state.dismissBatchSummary();

    expect(view().summary).toBeNull();
  });

  it('ignores a second request while a batch is running', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();

    state.generateAllEmpty();

    expect(started).toBe(1);
  });

  it('does nothing when no indicator is empty', () => {
    api.getProjectIndicators = () =>
      of(AFTER_BATCH.map((item): IndicatorListItemDto => ({ ...item, status: 'ready' })));
    state.loadProjectIndicators('project-1');

    state.generateAllEmpty();

    expect(started).toBe(0);
    expect(view().active).toBe(false);
  });

  it('does nothing before a project is loaded', () => {
    state.generateAllEmpty();

    expect(started).toBe(0);
  });

  it('shows the server message when starting is refused and lets it be dismissed', () => {
    batchApi.start = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              error: {
                code: 'CONFLICT',
                message: 'Upload at least one document and wait until it is processed',
              },
            },
          }),
      );
    state.loadProjectIndicators('project-1');

    state.generateAllEmpty();

    expect(view()).toMatchObject({
      active: false,
      failureMessage: 'Upload at least one document and wait until it is processed',
    });

    state.dismissBatchFailure();

    expect(view().failureMessage).toBeNull();
  });

  it('shows a fixed message when starting fails for another reason', () => {
    batchApi.start = () => throwError(() => new Error('boom'));
    state.loadProjectIndicators('project-1');

    state.generateAllEmpty();

    expect(view().failureMessage).toBe("Couldn't start generating the indicators. Try again.");
  });

  it('picks up a batch that is already running when starting is refused', () => {
    batchApi.start = () => throwError(() => new HttpErrorResponse({ status: 409 }));
    state.loadProjectIndicators('project-1');
    batchApi.get = () => of(batchOf(['running', 'queued']));

    state.generateAllEmpty();

    expect(view()).toMatchObject({ active: true, failureMessage: null });
    expect(watched).toBe(1);
  });

  it('resumes a running batch after the tree loads', () => {
    batchApi.get = () => of(batchOf(['succeeded', 'running']));

    state.loadProjectIndicators('project-1');

    expect(view()).toMatchObject({ active: true, completed: 1, total: 2 });
    expect(watched).toBe(1);
  });

  it('does not show a summary for a batch that finished earlier', () => {
    batchApi.get = () => of(batchOf(['succeeded', 'failed']));

    state.loadProjectIndicators('project-1');

    expect(view()).toMatchObject({ active: false, summary: null });
    expect(watched).toBe(0);
  });

  it('closes the stream and resets when another project loads', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();

    state.loadProjectIndicators('project-2');

    expect(unsubscribed).toBe(1);
    expect(view()).toMatchObject({ active: false, summary: null });
  });

  it('closes the stream when the service is destroyed', () => {
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();

    TestBed.resetTestingModule();

    expect(unsubscribed).toBe(1);
  });

  it('reconnects after the stream drops while the batch is still running', () => {
    vi.useFakeTimers();
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();
    batchApi.get = () => of(batchOf(['succeeded', 'running']));

    stream.error(new Error('dropped'));
    expect(watched).toBe(1);

    vi.advanceTimersByTime(2500);

    expect(watched).toBe(2);
    expect(view()).toMatchObject({ active: true, completed: 1 });
  });

  it('finishes with a summary when the batch ended while the stream was down', () => {
    vi.useFakeTimers();
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();
    batchApi.get = () => of(batchOf(['succeeded', 'failed']));

    stream.error(new Error('dropped'));
    vi.advanceTimersByTime(2500);

    expect(view()).toMatchObject({ active: false, summary: { succeeded: 1, failed: 1 } });
    expect(watched).toBe(1);
  });

  it('keeps retrying while the server cannot be reached', () => {
    vi.useFakeTimers();
    state.loadProjectIndicators('project-1');
    state.generateAllEmpty();
    let attempts = 0;
    batchApi.get = () => {
      attempts += 1;
      return attempts < 3
        ? throwError(() => new HttpErrorResponse({ status: 0 }))
        : of(batchOf(['succeeded', 'running']));
    };

    stream.error(new Error('dropped'));
    vi.advanceTimersByTime(2500);
    vi.advanceTimersByTime(2500);
    vi.advanceTimersByTime(2500);

    expect(attempts).toBe(3);
    expect(watched).toBe(2);
  });
});

describe('IndicatorStateService batch generation and the open indicator', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;
  let batchApi: GenerationBatchApiService;
  let stream: Subject<GenerationBatchEvent>;
  let detailLoads: number;
  let generated: number;
  let indicatorStatus: 'empty' | 'ready';

  function detail(): IndicatorDetail {
    return {
      indicator: {
        id: 'id-1',
        code: 'A.1.1.1',
        title: 'First',
        position: 1,
        status: indicatorStatus,
      },
      content: indicatorStatus === 'ready' ? INDICATOR_A111_CONTENT : { sections: [] },
      sources: [],
      versions: [],
      currentVersionId: null,
      currentVersionContent: null,
    };
  }

  function inBatch(): boolean {
    return latest(state.activeIndicatorInBatch$);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    batchApi = TestBed.inject(GenerationBatchApiService);
    state = TestBed.inject(IndicatorStateService);

    detailLoads = 0;
    generated = 0;
    indicatorStatus = 'empty';
    stream = new Subject<GenerationBatchEvent>();
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => {
      detailLoads += 1;
      return of(detail());
    };
    api.generate = () => {
      generated += 1;
      return of(detail());
    };
    batchApi.get = () => of(null);
    batchApi.start = () => of(batchOf(['queued', 'queued']));
    batchApi.watch = () => stream.asObservable();
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('reports that the open indicator is waiting in the running batch', () => {
    expect(inBatch()).toBe(false);

    state.generateAllEmpty();

    expect(inBatch()).toBe(true);

    stream.next({ kind: 'progress', batch: batchOf(['running', 'queued']) });

    expect(inBatch()).toBe(true);

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });

    expect(inBatch()).toBe(false);
  });

  it('does not generate an indicator that the running batch has not finished yet', () => {
    state.generateAllEmpty();

    state.generate();

    expect(generated).toBe(0);
    expect(state.snapshot.activeIndicator?.status).toBe('empty');
  });

  it('generates an indicator again once the batch has finished it', () => {
    state.generateAllEmpty();
    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });

    state.generate();

    expect(generated).toBe(1);
  });

  it('generates an indicator that is not part of the batch', () => {
    state.generateAllEmpty();

    state.generate('A.1.1.2');

    expect(generated).toBe(1);
  });

  it('opens the generated draft when the batch finishes the open indicator', () => {
    state.generateAllEmpty();
    expect(detailLoads).toBe(1);
    indicatorStatus = 'ready';

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });

    expect(detailLoads).toBe(2);
    expect(state.snapshot.activeIndicator?.status).toBe('ready');
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('loads the open indicator only once per batch', () => {
    state.generateAllEmpty();
    indicatorStatus = 'ready';

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });
    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'succeeded']) });
    stream.next({ kind: 'done', batch: batchOf(['succeeded', 'succeeded']) });

    expect(detailLoads).toBe(2);
  });

  it('reloads the open indicator after a failed generation to show its real status', () => {
    state.generateAllEmpty();

    stream.next({ kind: 'progress', batch: batchOf(['failed', 'running']) });

    expect(detailLoads).toBe(2);
  });

  it('keeps unsaved edits instead of reloading the open indicator', () => {
    state.generateAllEmpty();
    state.markDirty();
    indicatorStatus = 'ready';

    stream.next({ kind: 'progress', batch: batchOf(['succeeded', 'running']) });

    expect(detailLoads).toBe(1);
    expect(state.snapshot.saveStatus).toBe('dirty');
  });

  it('does not reload the open indicator while the batch is still working on it', () => {
    state.generateAllEmpty();
    detailLoads = 0;

    stream.next({ kind: 'progress', batch: batchOf(['running', 'queued']) });

    expect(detailLoads).toBe(0);
  });
});
