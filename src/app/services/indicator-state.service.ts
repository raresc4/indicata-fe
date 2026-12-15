import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable, Subject, forkJoin, of } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import { IndicatorContent } from '../models/indicator-content.model';
import {
  EvidenceTab,
  IndicatorScreenState,
  SaveStatus,
} from '../models/indicator-screen-state.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator, IndicatorTreeStatus } from '../models/indicator.model';
import { AddSourceRequest, DocumentApiService } from './document-api.service';
import { buildIndicatorTree, codeToIdMap } from './indicator-api.mapper';
import { IndicatorApiService, LoadedVersion, VersionDiff } from './indicator-api.service';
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
  private readonly documents = inject(DocumentApiService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly generateTrigger = new Subject<string>();

  private codeToId: ReadonlyMap<string, string> = new Map<string, string>();
  private projectId: string | null = null;

  private readonly subject = new BehaviorSubject<IndicatorScreenState>(
    INITIAL_INDICATOR_SCREEN_STATE,
  );
  readonly state$: Observable<IndicatorScreenState> = this.subject.asObservable();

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
        switchMap((code) => {
          const indicatorId = this.codeToId.get(code);
          if (this.projectId === null || indicatorId === undefined) {
            return of(null);
          }
          return this.api.generate(this.projectId, indicatorId);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          if (detail !== null) {
            this.dispatch({ type: 'finishGenerating', detail });
          }
        },
        error: () => this.dispatch({ type: 'setSaveStatus', status: 'error' }),
      });
  }

  get snapshot(): IndicatorScreenState {
    return this.subject.value;
  }

  loadProjectIndicators(projectId: string): void {
    this.projectId = projectId;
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

  addSource(request: AddSourceRequest): void {
    const code = this.snapshot.activeIndicator?.code;
    if (code === undefined) {
      return;
    }
    this.documents.addSource(code, request).subscribe((source) => {
      this.dispatch({ type: 'addSource', source });
    });
  }

  applyEdit(patch: IndicatorContent): void {
    this.dispatch({ type: 'applyContent', content: patch });
    this.dispatch({ type: 'setSaveStatus', status: 'dirty' });
  }

  generate(code?: string): void {
    const target = code ?? this.snapshot.activeIndicator?.code;
    if (target === undefined) {
      return;
    }
    this.dispatch({ type: 'startGenerating' });
    this.generateTrigger.next(target);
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
