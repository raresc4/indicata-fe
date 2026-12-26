import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable, Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import {
  BatchGenerationView,
  GenerationBatch,
  GenerationBatchEvent,
} from '../models/generation-batch.model';
import { IndicatorListItemDto } from '../models/indicator-api.model';
import { IndicatorContent } from '../models/indicator-content.model';
import {
  EvidenceTab,
  GenerationFailure,
  IndicatorScreenState,
  LoadFailure,
  LoadFailureKind,
  SaveStatus,
} from '../models/indicator-screen-state.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator, IndicatorTreeStatus } from '../models/indicator.model';
import { apiErrorMessage } from './api-error-message';
import { GenerationBatchApiService } from './generation-batch-api.service';
import { buildIndicatorTree, codeToIdMap } from './indicator-api.mapper';
import {
  IndicatorApiService,
  IndicatorDetail,
  LoadedVersion,
  VersionDiff,
} from './indicator-api.service';
import { diffLines } from './indicator-diff';
import {
  INITIAL_INDICATOR_SCREEN_STATE,
  IndicatorAction,
  indicatorReducer,
} from './indicator-reducer';
import {
  IndicatorViewToken,
  adjacentCode,
  batchGenerationView,
  batchGenerationViewEquals,
  contentToPlainText,
  isPendingInBatch,
  unsourcedCount,
  viewTokenFor,
} from './indicator-selectors';

const BATCH_RETRY_MS = 2500;
const BATCH_START_FALLBACK = "Couldn't start generating the indicators. Try again.";

@Injectable({ providedIn: 'root' })
export class IndicatorStateService {
  private readonly api = inject(IndicatorApiService);
  private readonly batchApi = inject(GenerationBatchApiService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly reloadedFromBatch = new Set<string>();
  private batchWatch: Subscription | null = null;
  private batchRetryTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly generateTrigger = new Subject<GenerationRequest>();
  private readonly flushEdits = new Subject<void>();
  private readonly treeTrigger = new Subject<string>();
  private readonly loadTrigger = new Subject<LoadRequest>();

  private codeToId: ReadonlyMap<string, string> = new Map<string, string>();
  private projectId: string | null = null;
  private readonly projectIdSubject = new BehaviorSubject<string | null>(null);

  private readonly subject = new BehaviorSubject<IndicatorScreenState>(
    INITIAL_INDICATOR_SCREEN_STATE,
  );
  readonly state$: Observable<IndicatorScreenState> = this.subject.asObservable();
  readonly projectId$: Observable<string | null> = this.projectIdSubject.asObservable();
  readonly flushRequests$: Observable<void> = this.flushEdits.asObservable();

  readonly activeIndicator$: Observable<Indicator | null> = this.state$.pipe(
    map((state) => state.activeIndicator),
    distinctUntilChanged(),
  );

  readonly batchGeneration$: Observable<BatchGenerationView> = this.state$.pipe(
    map((state) => batchGenerationView(state)),
    distinctUntilChanged(batchGenerationViewEquals),
  );

  readonly activeIndicatorInBatch$: Observable<boolean> = this.state$.pipe(
    map(
      (state) =>
        state.activeIndicator !== null && isPendingInBatch(state, state.activeIndicator.code),
    ),
    distinctUntilChanged(),
  );

  readonly unsourcedCount$: Observable<number> = this.state$.pipe(
    map((state) => unsourcedCount(state.content)),
    distinctUntilChanged(),
  );

  readonly projectEmpty$: Observable<boolean> = this.state$.pipe(
    map((state) => state.treeLoaded && state.tree.length === 0),
    distinctUntilChanged(),
  );

  readonly loadFailure$: Observable<LoadFailure | null> = this.state$.pipe(
    map((state) => state.loadFailure),
    distinctUntilChanged(),
  );

  readonly indicatorLoading$: Observable<boolean> = this.state$.pipe(
    map((state) => state.indicatorLoading),
    distinctUntilChanged(),
  );

  readonly treeLoading$: Observable<boolean> = this.state$.pipe(
    map((state) => !state.treeLoaded && state.loadFailure?.target !== 'tree'),
    distinctUntilChanged(),
  );

  readonly selectedSourceId$: Observable<number | null> = this.state$.pipe(
    map((state) => state.selectedSourceId),
    distinctUntilChanged(),
  );

  readonly saveStatus$: Observable<SaveStatus> = this.state$.pipe(
    map((state) => state.saveStatus),
    distinctUntilChanged(),
  );

  readonly savesAsNewVersion$: Observable<boolean> = this.state$.pipe(
    map((state) => savesAsNewVersion(state)),
    distinctUntilChanged(),
  );

  readonly activeVersionId$: Observable<string | null> = this.state$.pipe(
    map((state) => state.activeVersionId),
    distinctUntilChanged(),
  );

  readonly diffSelection$: Observable<readonly string[]> = this.state$.pipe(
    map((state) => state.diffSelection),
    distinctUntilChanged((a, b) => a.length === b.length && a.every((v, i) => v === b[i])),
  );

  readonly diffPair$: Observable<DiffPair | null> = this.state$.pipe(
    map((state) => diffPair(state.diffSelection, state.versions)),
    distinctUntilChanged(diffPairEquals),
  );

  readonly diff$: Observable<VersionDiff | null> = this.state$.pipe(
    map((state) => {
      const projectId = this.projectId;
      const indicatorId = state.activeIndicator?.id ?? null;
      const pair = diffPair(state.diffSelection, state.versions);
      if (projectId === null || indicatorId === null || pair === null) {
        return null;
      }
      return { projectId, indicatorId, pair };
    }),
    distinctUntilChanged(
      (a, b) =>
        (a === null) === (b === null) &&
        (a === null ||
          (a.projectId === b?.projectId &&
            a.indicatorId === b?.indicatorId &&
            diffPairEquals(a.pair, b.pair))),
    ),
    switchMap((request) => {
      if (request === null) {
        return of(null);
      }
      const { projectId, indicatorId, pair } = request;
      return forkJoin([
        this.api.getVersion(projectId, indicatorId, pair.fromId),
        this.api.getVersion(projectId, indicatorId, pair.toId),
      ]).pipe(
        map(([from, to]): VersionDiff => ({
          fromVersion: pair.fromVersion,
          toVersion: pair.toVersion,
          segments: diffLines(contentToPlainText(from.content), contentToPlainText(to.content)),
        })),
        catchError(() => of(null)),
      );
    }),
  );

  readonly viewToken$: Observable<IndicatorViewToken> = this.state$.pipe(
    map((state) => {
      if (hasDraftContent(state.content)) {
        return 'draft';
      }
      return viewTokenFor(state.activeIndicator?.status ?? 'empty');
    }),
    distinctUntilChanged(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.stopBatchWatch());

    this.generateTrigger
      .pipe(
        switchMap((request) => this.runGeneration(request)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => this.applyGenerationOutcome(outcome));

    this.treeTrigger
      .pipe(
        switchMap((projectId) => this.runTreeLoad(projectId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => this.applyTreeOutcome(outcome));

    this.loadTrigger
      .pipe(
        switchMap((request) => this.runLoad(request)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => this.applyLoadOutcome(outcome));
  }

  get snapshot(): IndicatorScreenState {
    return this.subject.value;
  }

  get currentProjectId(): string | null {
    return this.projectId;
  }

  loadProjectIndicators(projectId: string): void {
    if (this.projectId !== projectId) {
      this.stopBatchWatch();
      this.reloadedFromBatch.clear();
      this.dispatch({ type: 'batchReset' });
    }
    this.projectId = projectId;
    this.projectIdSubject.next(projectId);
    this.dispatch({ type: 'loadStarted', target: 'tree' });
    this.treeTrigger.next(projectId);
  }

  loadTree(projectId: string): void {
    this.loadProjectIndicators(projectId);
  }

  selectIndicator(code: string): void {
    const indicatorId = this.codeToId.get(code);
    if (this.projectId === null || indicatorId === undefined) {
      return;
    }
    this.dispatch({ type: 'loadStarted', target: 'indicator' });
    this.loadTrigger.next({ kind: 'indicator', projectId: this.projectId, indicatorId, code });
  }

  loadVersion(versionId: string): void {
    const indicatorId = this.snapshot.activeIndicator?.id;
    if (this.projectId === null || indicatorId === undefined) {
      return;
    }
    if (this.snapshot.activeVersionId === versionId) {
      return;
    }
    if (
      this.snapshot.currentVersionId === versionId &&
      this.snapshot.currentVersionContent !== null
    ) {
      this.dispatch({ type: 'loadCurrentVersion' });
      return;
    }
    this.dispatch({ type: 'loadStarted', target: 'version' });
    this.loadTrigger.next({
      kind: 'version',
      projectId: this.projectId,
      indicatorId,
      versionId,
    });
  }

  retryLoad(): void {
    const failure = this.snapshot.loadFailure;
    if (failure === null) {
      return;
    }
    switch (failure.target) {
      case 'tree':
        if (this.projectId !== null) {
          this.loadProjectIndicators(this.projectId);
        }
        return;
      case 'indicator':
        this.selectIndicator(failure.code);
        return;
      case 'version':
        this.loadVersion(failure.versionId);
        return;
    }
  }

  goPrev(): void {
    this.moveTo('prev');
  }

  goNext(): void {
    this.moveTo('next');
  }

  setFilter(query: string, statuses: readonly IndicatorTreeStatus[]): void {
    this.dispatch({ type: 'setFilter', query, statuses });
  }

  toggleDomain(id: string): void {
    this.dispatch({ type: 'toggleDomain', id });
  }

  selectSource(ref: number | null): void {
    this.dispatch({ type: 'selectSource', ref });
  }

  highlightCitation(ref: number): void {
    this.dispatch({ type: 'selectSource', ref });
  }

  setEvidenceTab(tab: EvidenceTab): void {
    this.dispatch({ type: 'setEvidenceTab', tab });
  }

  toggleDiffVersion(versionId: string): void {
    this.dispatch({ type: 'toggleDiffVersion', versionId });
  }

  clearDiffVersions(): void {
    this.dispatch({ type: 'clearDiffVersions' });
  }

  markDirty(): void {
    this.dispatch({ type: 'setSaveStatus', status: 'dirty' });
  }

  applyEdit(patch: IndicatorContent): void {
    this.dispatch({ type: 'applyContent', content: patch });
    this.dispatch({ type: 'setSaveStatus', status: 'dirty' });
  }

  generate(code?: string): void {
    const target = code ?? this.snapshot.activeIndicator?.code;
    const indicatorId = target === undefined ? undefined : this.codeToId.get(target);
    if (this.projectId === null || indicatorId === undefined || target === undefined) {
      return;
    }
    if (isPendingInBatch(this.snapshot, target)) {
      return;
    }
    this.dispatch({ type: 'startGenerating' });
    this.generateTrigger.next({ projectId: this.projectId, indicatorId });
  }

  dismissGenerationFailure(): void {
    this.dispatch({ type: 'clearGenerationFailure' });
  }

  generateAllEmpty(): void {
    const projectId = this.projectId;
    const view = batchGenerationView(this.snapshot);
    if (projectId === null || view.active || view.emptyCount === 0) {
      return;
    }
    this.dispatch({ type: 'batchStarting' });
    this.batchApi
      .start(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (batch) => {
          if (this.projectId !== projectId) {
            return;
          }
          this.showBatchProgress(batch);
          this.watchBatch(projectId);
        },
        error: (error: unknown) => {
          if (this.projectId !== projectId) {
            return;
          }
          this.dispatch({
            type: 'batchStartFailed',
            message: apiErrorMessage(error, BATCH_START_FALLBACK),
          });
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.syncBatch(projectId);
          }
        },
      });
  }

  dismissBatchSummary(): void {
    this.dispatch({ type: 'dismissBatchSummary' });
  }

  dismissBatchFailure(): void {
    this.dispatch({ type: 'dismissBatchFailure' });
  }

  saveActiveVersion(): void {
    this.flushEdits.next();
    const state = this.snapshot;
    const indicatorId = state.activeIndicator?.id;
    const versionId = state.activeVersionId;
    const content = state.content;
    if (
      this.projectId === null ||
      indicatorId === undefined ||
      versionId === null ||
      content === null
    ) {
      return;
    }
    this.dispatch({ type: 'setSaveStatus', status: 'saving' });
    if (savesAsNewVersion(state)) {
      this.api.createVersion(this.projectId, indicatorId, content).subscribe({
        next: (detail) => {
          this.dispatch({ type: 'finishCreateVersion', detail });
          this.markSavedIfUnchanged();
        },
        error: () => this.dispatch({ type: 'setSaveStatus', status: 'error' }),
      });
      return;
    }
    this.api.saveVersion(this.projectId, indicatorId, versionId, content).subscribe({
      next: (detail) => {
        this.dispatch({ type: 'finishSaveVersion', detail });
        this.markSavedIfUnchanged();
      },
      error: () => this.dispatch({ type: 'setSaveStatus', status: 'error' }),
    });
  }

  setSaveStatus(status: SaveStatus): void {
    this.dispatch({ type: 'setSaveStatus', status });
  }

  private markSavedIfUnchanged(): void {
    if (this.snapshot.saveStatus === 'saving') {
      this.dispatch({ type: 'setSaveStatus', status: 'saved' });
    }
  }

  private runTreeLoad(projectId: string): Observable<TreeOutcome> {
    return this.api.getProjectIndicators(projectId).pipe(
      map((items): TreeOutcome => ({ kind: 'loaded', items })),
      catchError((error: unknown) =>
        of<TreeOutcome>({
          kind: 'failed',
          failure: { target: 'tree', kind: failureKindFor(error) },
        }),
      ),
    );
  }

  private applyTreeOutcome(outcome: TreeOutcome): void {
    if (outcome.kind === 'failed') {
      this.dispatch({ type: 'loadFailed', failure: outcome.failure });
      return;
    }
    this.codeToId = codeToIdMap(outcome.items);
    this.dispatch({ type: 'setTree', tree: buildIndicatorTree(outcome.items) });
    if (this.projectId !== null) {
      this.syncBatch(this.projectId);
    }
  }

  private syncBatch(projectId: string): void {
    this.batchApi
      .get(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (batch) => {
          if (this.projectId !== projectId || batch === null) {
            return;
          }
          if (batch.active) {
            this.showBatchProgress(batch);
            this.watchBatch(projectId);
          } else if (this.snapshot.batch?.active === true) {
            this.finishBatch(projectId, batch);
          }
        },
        error: () => {
          if (this.projectId === projectId && this.snapshot.batch?.active === true) {
            this.scheduleBatchRetry(projectId);
          }
        },
      });
  }

  private watchBatch(projectId: string): void {
    this.stopBatchWatch();
    this.batchWatch = this.batchApi.watch(projectId).subscribe({
      next: (event) => this.applyBatchEvent(projectId, event),
      error: () => this.scheduleBatchRetry(projectId),
    });
  }

  private applyBatchEvent(projectId: string, event: GenerationBatchEvent): void {
    if (this.projectId !== projectId) {
      return;
    }
    if (event.kind === 'progress') {
      this.showBatchProgress(event.batch);
      return;
    }
    if (event.batch !== null) {
      this.finishBatch(projectId, event.batch);
    }
  }

  private finishBatch(projectId: string, batch: GenerationBatch): void {
    this.dispatch({ type: 'batchFinished', batch });
    this.refreshTree(projectId);
    this.reloadActiveIndicatorFrom(batch);
  }

  private showBatchProgress(batch: GenerationBatch): void {
    this.dispatch({ type: 'batchProgress', batch });
    this.reloadActiveIndicatorFrom(batch);
  }

  private reloadActiveIndicatorFrom(batch: GenerationBatch): void {
    const state = this.snapshot;
    const active = state.activeIndicator;
    if (active === null || active.status !== 'empty') {
      return;
    }
    if (
      state.saveStatus === 'dirty' ||
      state.saveStatus === 'saving' ||
      state.saveStatus === 'error'
    ) {
      return;
    }
    const item = batch.items.find((candidate) => candidate.code === active.code);
    if (item === undefined || (item.status !== 'succeeded' && item.status !== 'failed')) {
      return;
    }
    const key = `${batch.batchId}:${active.code}`;
    if (this.reloadedFromBatch.has(key)) {
      return;
    }
    this.reloadedFromBatch.add(key);
    this.selectIndicator(active.code);
  }

  private refreshTree(projectId: string): void {
    this.api
      .getProjectIndicators(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          if (this.projectId !== projectId) {
            return;
          }
          this.codeToId = codeToIdMap(items);
          this.dispatch({ type: 'setTree', tree: buildIndicatorTree(items) });
        },
        error: () => undefined,
      });
  }

  private scheduleBatchRetry(projectId: string): void {
    if (this.batchRetryTimer !== null) {
      clearTimeout(this.batchRetryTimer);
    }
    this.batchRetryTimer = setTimeout(() => {
      this.batchRetryTimer = null;
      if (this.projectId === projectId) {
        this.syncBatch(projectId);
      }
    }, BATCH_RETRY_MS);
  }

  private stopBatchWatch(): void {
    this.batchWatch?.unsubscribe();
    this.batchWatch = null;
    if (this.batchRetryTimer !== null) {
      clearTimeout(this.batchRetryTimer);
      this.batchRetryTimer = null;
    }
  }

  private runLoad(request: LoadRequest): Observable<LoadOutcome> {
    if (request.kind === 'indicator') {
      return this.api.getIndicatorDetail(request.projectId, request.indicatorId).pipe(
        map((detail): LoadOutcome => ({ kind: 'indicatorLoaded', detail })),
        catchError((error: unknown) =>
          of<LoadOutcome>({
            kind: 'failed',
            failure: { target: 'indicator', kind: failureKindFor(error), code: request.code },
          }),
        ),
      );
    }
    return this.api.getVersion(request.projectId, request.indicatorId, request.versionId).pipe(
      map((loaded): LoadOutcome => ({
        kind: 'versionLoaded',
        indicatorId: request.indicatorId,
        loaded,
      })),
      catchError((error: unknown) =>
        of<LoadOutcome>({
          kind: 'failed',
          failure: { target: 'version', kind: failureKindFor(error), versionId: request.versionId },
        }),
      ),
    );
  }

  private applyLoadOutcome(outcome: LoadOutcome): void {
    switch (outcome.kind) {
      case 'indicatorLoaded':
        this.dispatch({ type: 'loadIndicator', detail: outcome.detail });
        return;
      case 'versionLoaded':
        if (this.snapshot.activeIndicator?.id !== outcome.indicatorId) {
          return;
        }
        this.dispatch({
          type: 'loadVersionContent',
          content: outcome.loaded.content,
          sources: outcome.loaded.sources,
          versionId: outcome.loaded.versionId,
        });
        return;
      case 'failed':
        this.dispatch({ type: 'loadFailed', failure: outcome.failure });
        return;
    }
  }

  private runGeneration(request: GenerationRequest): Observable<GenerationOutcome> {
    return this.api.generate(request.projectId, request.indicatorId).pipe(
      map((detail): GenerationOutcome => ({ kind: 'done', request, detail })),
      catchError((error: unknown) =>
        of<GenerationOutcome>({ kind: 'failed', request, failure: generationFailureFor(error) }),
      ),
    );
  }

  private applyGenerationOutcome(outcome: GenerationOutcome): void {
    if (this.snapshot.activeIndicator?.id !== outcome.request.indicatorId) {
      return;
    }
    if (outcome.kind === 'done') {
      this.dispatch({ type: 'finishGenerating', detail: outcome.detail });
    } else {
      this.dispatch({ type: 'generateFailed', failure: outcome.failure });
    }
  }

  private moveTo(direction: 'prev' | 'next'): void {
    const state = this.snapshot;
    const current = state.activeIndicator?.code;
    if (current === undefined) {
      return;
    }
    const target = adjacentCode(state.tree, current, direction);
    if (target === null) {
      return;
    }
    this.selectIndicator(target);
  }

  private dispatch(action: IndicatorAction): void {
    const current = this.subject.value;
    const next = indicatorReducer(current, action);
    if (next !== current) {
      this.subject.next(next);
    }
  }
}

type LoadRequest =
  | {
      readonly kind: 'indicator';
      readonly projectId: string;
      readonly indicatorId: string;
      readonly code: string;
    }
  | {
      readonly kind: 'version';
      readonly projectId: string;
      readonly indicatorId: string;
      readonly versionId: string;
    };

type LoadOutcome =
  | { readonly kind: 'indicatorLoaded'; readonly detail: IndicatorDetail }
  | {
      readonly kind: 'versionLoaded';
      readonly indicatorId: string;
      readonly loaded: LoadedVersion;
    }
  | { readonly kind: 'failed'; readonly failure: LoadFailure };

type TreeOutcome =
  | { readonly kind: 'loaded'; readonly items: readonly IndicatorListItemDto[] }
  | { readonly kind: 'failed'; readonly failure: LoadFailure };

function failureKindFor(error: unknown): LoadFailureKind {
  if (error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404)) {
    return 'notFound';
  }
  return 'unknown';
}

interface GenerationRequest {
  readonly projectId: string;
  readonly indicatorId: string;
}

type GenerationOutcome =
  | { readonly kind: 'done'; readonly request: GenerationRequest; readonly detail: IndicatorDetail }
  | {
      readonly kind: 'failed';
      readonly request: GenerationRequest;
      readonly failure: GenerationFailure;
    };

function generationFailureFor(error: unknown): GenerationFailure {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 409) {
      return 'noDocuments';
    }
    if (error.status === 502) {
      return 'providerUnavailable';
    }
  }
  return 'unknown';
}

function savesAsNewVersion(state: IndicatorScreenState): boolean {
  return (
    state.activeVersionId !== null &&
    state.currentVersionId !== null &&
    state.activeVersionId !== state.currentVersionId
  );
}

function hasDraftContent(content: IndicatorContent | null): boolean {
  return content !== null && content.sections.length > 0;
}

interface DiffPair {
  readonly fromId: string;
  readonly toId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
}

function diffPair(
  selection: readonly string[],
  versions: readonly IndicatorVersion[],
): DiffPair | null {
  if (selection.length < 2) {
    return null;
  }
  const [first, second] = selection;
  const firstVersion = versions.find((version) => version.id === first);
  const secondVersion = versions.find((version) => version.id === second);
  if (firstVersion === undefined || secondVersion === undefined) {
    return null;
  }
  const [from, to] =
    firstVersion.versionNumber <= secondVersion.versionNumber
      ? [firstVersion, secondVersion]
      : [secondVersion, firstVersion];
  return {
    fromId: from.id,
    toId: to.id,
    fromVersion: from.versionNumber,
    toVersion: to.versionNumber,
  };
}

function diffPairEquals(a: DiffPair | null, b: DiffPair | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.fromId === b.fromId && a.toId === b.toId;
}
