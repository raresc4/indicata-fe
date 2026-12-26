import { GenerationBatch, GenerationBatchSummary } from '../models/generation-batch.model';
import { IndicatorContent } from '../models/indicator-content.model';
import {
  EvidenceTab,
  GenerationFailure,
  IndicatorScreenState,
  LoadFailure,
  LoadTarget,
  SaveStatus,
} from '../models/indicator-screen-state.model';
import { IndicatorSource } from '../models/indicator-source.model';
import { IndicatorDomain } from '../models/indicator-tree.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator, IndicatorTreeStatus } from '../models/indicator.model';
import { backendStatusToTreeStatus } from './indicator-api.mapper';

export const INITIAL_INDICATOR_SCREEN_STATE: IndicatorScreenState = Object.freeze({
  tree: [],
  treeLoaded: false,
  expandedDomainIds: [],
  filterQuery: '',
  filterStatuses: [],
  activeIndicator: null,
  activeVersionId: null,
  currentVersionId: null,
  currentVersionContent: null,
  content: null,
  sources: [],
  currentVersionSources: [],
  versions: [],
  selectedSourceId: null,
  evidenceTab: 'sources',
  diffSelection: [],
  saveStatus: 'idle',
  generationFailure: null,
  generationBackup: null,
  loadFailure: null,
  indicatorLoading: false,
  batch: null,
  batchStarting: false,
  batchFailure: null,
  batchSummary: null,
});

export interface IndicatorDetailLoad {
  readonly indicator: Indicator;
  readonly content: IndicatorContent;
  readonly sources: readonly IndicatorSource[];
  readonly versions: readonly IndicatorVersion[];
  readonly currentVersionId: string | null;
  readonly currentVersionContent: IndicatorContent | null;
}

export type IndicatorAction =
  | { readonly type: 'setTree'; readonly tree: readonly IndicatorDomain[] }
  | { readonly type: 'loadStarted'; readonly target: LoadTarget }
  | { readonly type: 'loadFailed'; readonly failure: LoadFailure }
  | { readonly type: 'loadIndicator'; readonly detail: IndicatorDetailLoad }
  | {
      readonly type: 'setFilter';
      readonly query: string;
      readonly statuses: readonly IndicatorTreeStatus[];
    }
  | { readonly type: 'toggleDomain'; readonly id: string }
  | { readonly type: 'selectSource'; readonly ref: number | null }
  | { readonly type: 'setEvidenceTab'; readonly tab: EvidenceTab }
  | { readonly type: 'toggleDiffVersion'; readonly versionId: string }
  | { readonly type: 'clearDiffVersions' }
  | { readonly type: 'applyContent'; readonly content: IndicatorContent }
  | {
      readonly type: 'loadVersionContent';
      readonly content: IndicatorContent;
      readonly sources: readonly IndicatorSource[];
      readonly versionId: string;
    }
  | { readonly type: 'loadCurrentVersion' }
  | { readonly type: 'setSaveStatus'; readonly status: SaveStatus }
  | { readonly type: 'startGenerating' }
  | { readonly type: 'generateFailed'; readonly failure: GenerationFailure }
  | { readonly type: 'clearGenerationFailure' }
  | { readonly type: 'finishGenerating'; readonly detail: IndicatorDetailLoad }
  | { readonly type: 'finishSaveVersion'; readonly detail: IndicatorDetailLoad }
  | { readonly type: 'finishCreateVersion'; readonly detail: IndicatorDetailLoad }
  | { readonly type: 'batchReset' }
  | { readonly type: 'batchStarting' }
  | { readonly type: 'batchStartFailed'; readonly message: string }
  | { readonly type: 'batchProgress'; readonly batch: GenerationBatch }
  | { readonly type: 'batchFinished'; readonly batch: GenerationBatch }
  | { readonly type: 'dismissBatchSummary' }
  | { readonly type: 'dismissBatchFailure' };

export function indicatorReducer(
  state: IndicatorScreenState,
  action: IndicatorAction,
): IndicatorScreenState {
  switch (action.type) {
    case 'setTree':
      return { ...state, tree: action.tree, treeLoaded: true, loadFailure: null };
    case 'loadStarted':
      return {
        ...state,
        loadFailure: null,
        indicatorLoading: action.target !== 'tree',
      };
    case 'loadFailed':
      return { ...state, loadFailure: action.failure, indicatorLoading: false };
    case 'loadIndicator':
      return {
        ...state,
        tree: withTreeStatus(state.tree, action.detail.indicator),
        loadFailure: null,
        indicatorLoading: false,
        activeIndicator: action.detail.indicator,
        activeVersionId: action.detail.currentVersionId,
        currentVersionId: action.detail.currentVersionId,
        currentVersionContent: action.detail.currentVersionContent,
        content: action.detail.content,
        sources: action.detail.sources,
        currentVersionSources: action.detail.sources,
        versions: action.detail.versions,
        selectedSourceId: null,
        diffSelection: [],
        saveStatus: 'idle',
        generationFailure: null,
        generationBackup: null,
      };
    case 'setFilter':
      return { ...state, filterQuery: action.query, filterStatuses: action.statuses };
    case 'toggleDomain':
      return { ...state, expandedDomainIds: toggleId(state.expandedDomainIds, action.id) };
    case 'selectSource':
      return { ...state, selectedSourceId: action.ref };
    case 'setEvidenceTab':
      return { ...state, evidenceTab: action.tab };
    case 'toggleDiffVersion':
      return {
        ...state,
        diffSelection: toggleDiffVersion(state.diffSelection, action.versionId),
      };
    case 'clearDiffVersions':
      return state.diffSelection.length === 0 ? state : { ...state, diffSelection: [] };
    case 'applyContent':
      return { ...state, content: action.content };
    case 'loadVersionContent':
      return {
        ...state,
        loadFailure: null,
        indicatorLoading: false,
        saveStatus: 'idle',
        content: action.content,
        sources: action.sources,
        selectedSourceId: null,
        activeVersionId: action.versionId,
      };
    case 'loadCurrentVersion':
      return state.currentVersionContent === null
        ? state
        : {
            ...state,
            loadFailure: null,
            indicatorLoading: false,
            saveStatus: 'idle',
            content: state.currentVersionContent,
            sources: state.currentVersionSources,
            selectedSourceId: null,
            activeVersionId: state.currentVersionId,
          };
    case 'setSaveStatus':
      return state.saveStatus === action.status ? state : { ...state, saveStatus: action.status };
    case 'startGenerating':
      return {
        ...state,
        activeIndicator:
          state.activeIndicator === null
            ? null
            : { ...state.activeIndicator, status: 'generating' },
        activeVersionId: null,
        content: null,
        saveStatus: 'idle',
        generationFailure: null,
        generationBackup: {
          activeIndicator: state.activeIndicator,
          activeVersionId: state.activeVersionId,
          content: state.content,
          saveStatus: state.saveStatus,
        },
      };
    case 'generateFailed': {
      const backup = state.generationBackup;
      if (backup === null) {
        return { ...state, generationFailure: action.failure };
      }
      const restored = backup.activeIndicator;
      const restoredIndicator =
        restored !== null && action.failure === 'providerUnavailable'
          ? { ...restored, status: 'failed' as const }
          : restored;
      return {
        ...state,
        tree: withTreeStatus(state.tree, restoredIndicator),
        activeIndicator: restoredIndicator,
        activeVersionId: backup.activeVersionId,
        content: backup.content,
        saveStatus: backup.saveStatus,
        generationFailure: action.failure,
        generationBackup: null,
      };
    }
    case 'clearGenerationFailure':
      return state.generationFailure === null ? state : { ...state, generationFailure: null };
    case 'finishGenerating':
      return {
        ...state,
        tree: withTreeStatus(state.tree, action.detail.indicator),
        activeIndicator: action.detail.indicator,
        activeVersionId: action.detail.currentVersionId,
        currentVersionId: action.detail.currentVersionId,
        currentVersionContent: action.detail.currentVersionContent,
        content: action.detail.content,
        sources: action.detail.sources,
        currentVersionSources: action.detail.sources,
        versions: action.detail.versions,
        selectedSourceId: null,
        diffSelection: [],
        saveStatus: 'idle',
        generationFailure: null,
        generationBackup: null,
      };
    case 'finishCreateVersion':
      return {
        ...state,
        tree: withTreeStatus(state.tree, action.detail.indicator),
        activeIndicator: action.detail.indicator,
        activeVersionId: action.detail.currentVersionId,
        currentVersionId: action.detail.currentVersionId,
        currentVersionContent: action.detail.currentVersionContent,
        sources: action.detail.sources,
        currentVersionSources: action.detail.sources,
        versions: action.detail.versions,
        selectedSourceId: null,
        diffSelection: [],
      };
    case 'finishSaveVersion':
      return {
        ...state,
        tree: withTreeStatus(state.tree, action.detail.indicator),
        activeIndicator: action.detail.indicator,
        currentVersionId: action.detail.currentVersionId,
        currentVersionContent: action.detail.currentVersionContent,
        currentVersionSources: action.detail.sources,
        sources:
          state.activeVersionId === action.detail.currentVersionId
            ? action.detail.sources
            : state.sources,
        versions: action.detail.versions,
      };
    case 'batchReset':
      return {
        ...state,
        batch: null,
        batchStarting: false,
        batchFailure: null,
        batchSummary: null,
      };
    case 'batchStarting':
      return { ...state, batchStarting: true, batchFailure: null, batchSummary: null };
    case 'batchStartFailed':
      return { ...state, batchStarting: false, batchFailure: action.message };
    case 'batchProgress':
      return {
        ...state,
        tree: withGeneratedRows(state.tree, action.batch),
        batch: action.batch,
        batchStarting: false,
        batchFailure: null,
      };
    case 'batchFinished':
      return {
        ...state,
        batch: action.batch,
        batchStarting: false,
        batchSummary:
          state.batchStarting || state.batch?.active === true
            ? summarizeBatch(action.batch)
            : state.batchSummary,
      };
    case 'dismissBatchSummary':
      return state.batchSummary === null ? state : { ...state, batchSummary: null };
    case 'dismissBatchFailure':
      return state.batchFailure === null ? state : { ...state, batchFailure: null };
  }
}

function summarizeBatch(batch: GenerationBatch): GenerationBatchSummary {
  const failure = batch.items.find((item) => item.status === 'failed' && item.error !== null);
  return {
    succeeded: batch.succeeded,
    failed: batch.failed,
    reason: failure?.error ?? null,
  };
}

function withGeneratedRows(
  tree: readonly IndicatorDomain[],
  batch: GenerationBatch,
): readonly IndicatorDomain[] {
  const generated = new Set(
    batch.items.filter((item) => item.status === 'succeeded').map((item) => item.code),
  );
  if (generated.size === 0) {
    return tree;
  }
  let changed = false;
  const next = tree.map((domain) => ({
    ...domain,
    criteria: domain.criteria.map((criterion) => ({
      ...criterion,
      indicators: criterion.indicators.map((row) => {
        if (row.status !== 'empty' || !generated.has(row.code)) {
          return row;
        }
        changed = true;
        return { ...row, status: 'draft' as const };
      }),
    })),
  }));
  return changed ? next : tree;
}

function withTreeStatus(
  tree: readonly IndicatorDomain[],
  indicator: Indicator | null,
): readonly IndicatorDomain[] {
  if (indicator === null) {
    return tree;
  }
  const status = backendStatusToTreeStatus(indicator.status);
  let changed = false;
  const next = tree.map((domain) => ({
    ...domain,
    criteria: domain.criteria.map((criterion) => ({
      ...criterion,
      indicators: criterion.indicators.map((row) => {
        if (row.code !== indicator.code || row.status === status) {
          return row;
        }
        changed = true;
        return { ...row, status };
      }),
    })),
  }));
  return changed ? next : tree;
}

function toggleId(ids: readonly string[], id: string): readonly string[] {
  return ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
}

function toggleDiffVersion(selection: readonly string[], versionId: string): readonly string[] {
  if (selection.includes(versionId)) {
    return selection.filter((value) => value !== versionId);
  }
  if (selection.length >= 2) {
    return [selection[1], versionId];
  }
  return [...selection, versionId];
}
