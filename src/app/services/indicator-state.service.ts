import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable, Subject, forkJoin, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import { IndicatorContent } from '../models/indicator-content.model';
import {
  EvidenceTab,
  GenerationFailure,
  IndicatorScreenState,
  SaveStatus,
} from '../models/indicator-screen-state.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator, IndicatorTreeStatus } from '../models/indicator.model';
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
  IndicatorProgress,
  IndicatorViewToken,
  adjacentCode,
  contentToPlainText,
  progress,
  unsourcedCount,
  viewTokenFor,
} from './indicator-selectors';

@Injectable({ providedIn: 'root' })
export class IndicatorStateService {
  private readonly api = inject(IndicatorApiService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly generateTrigger = new Subject<GenerationRequest>();

  private codeToId: ReadonlyMap<string, string> = new Map<string, string>();
  private projectId: string | null = null;
  private readonly projectIdSubject = new BehaviorSubject<string | null>(null);

  private readonly subject = new BehaviorSubject<IndicatorScreenState>(
    INITIAL_INDICATOR_SCREEN_STATE,
  );
  readonly state$: Observable<IndicatorScreenState> = this.subject.asObservable();
  readonly projectId$: Observable<string | null> = this.projectIdSubject.asObservable();

  readonly activeIndicator$: Observable<Indicator | null> = this.state$.pipe(
    map((state) => state.activeIndicator),
    distinctUntilChanged(),
  );

  readonly unsourcedCount$: Observable<number> = this.state$.pipe(
    map((state) => unsourcedCount(state.content)),
    distinctUntilChanged(),
  );

  readonly progress$: Observable<IndicatorProgress> = this.state$.pipe(
    map((state) => progress(state.tree)),
    distinctUntilChanged(
      (a, b) => a.reviewed === b.reviewed && a.total === b.total && a.ratio === b.ratio,
    ),
  );

  readonly projectEmpty$: Observable<boolean> = this.state$.pipe(
    map((state) => state.treeLoaded && state.tree.length === 0),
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
    this.generateTrigger
      .pipe(
        switchMap((request) => this.runGeneration(request)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => this.applyGenerationOutcome(outcome));
  }

  get snapshot(): IndicatorScreenState {
    return this.subject.value;
  }

  get currentProjectId(): string | null {
    return this.projectId;
  }

  loadProjectIndicators(projectId: string): void {
    this.projectId = projectId;
    this.projectIdSubject.next(projectId);
    this.api.getProjectIndicators(projectId).subscribe((items) => {
      this.codeToId = codeToIdMap(items);
      this.dispatch({ type: 'setTree', tree: buildIndicatorTree(items) });
    });
  }

  loadTree(projectId: string): void {
    this.loadProjectIndicators(projectId);
  }

  selectIndicator(code: string): void {
    const id = this.codeToId.get(code);
    if (this.projectId === null || id === undefined) {
      return;
    }
    this.api.getIndicatorDetail(this.projectId, id).subscribe((detail) => {
      this.dispatch({ type: 'loadIndicator', detail });
    });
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
    this.api.getVersion(this.projectId, indicatorId, versionId).subscribe({
      next: (loaded: LoadedVersion) =>
        this.dispatch({
          type: 'loadVersionContent',
          content: loaded.content,
          sources: loaded.sources,
          versionId: loaded.versionId,
        }),
      error: () => this.dispatch({ type: 'setSaveStatus', status: 'error' }),
    });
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

  applyEdit(patch: IndicatorContent): void {
    this.dispatch({ type: 'applyContent', content: patch });
    this.dispatch({ type: 'setSaveStatus', status: 'dirty' });
  }

  generate(code?: string): void {
    const target = code ?? this.snapshot.activeIndicator?.code;
    const indicatorId = target === undefined ? undefined : this.codeToId.get(target);
    if (this.projectId === null || indicatorId === undefined) {
      return;
    }
    this.dispatch({ type: 'startGenerating' });
    this.generateTrigger.next({ projectId: this.projectId, indicatorId });
  }

  dismissGenerationFailure(): void {
    this.dispatch({ type: 'clearGenerationFailure' });
  }

  saveActiveVersion(): void {
    const indicatorId = this.snapshot.activeIndicator?.id;
    const versionId = this.snapshot.activeVersionId;
    const content = this.snapshot.content;
    if (
      this.projectId === null ||
      indicatorId === undefined ||
      versionId === null ||
      content === null
    ) {
      return;
    }
    this.dispatch({ type: 'setSaveStatus', status: 'saving' });
    this.api.saveVersion(this.projectId, indicatorId, versionId, content).subscribe({
      next: (detail) => {
        this.dispatch({ type: 'finishSaveVersion', detail });
        this.dispatch({ type: 'setSaveStatus', status: 'saved' });
      },
      error: () => this.dispatch({ type: 'setSaveStatus', status: 'error' }),
    });
  }

  setSaveStatus(status: SaveStatus): void {
    this.dispatch({ type: 'setSaveStatus', status });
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
