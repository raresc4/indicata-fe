import { GenerationBatch, GenerationBatchSummary } from './generation-batch.model';
import { IndicatorContent } from './indicator-content.model';
import { IndicatorSource } from './indicator-source.model';
import { IndicatorDomain } from './indicator-tree.model';
import { IndicatorVersion } from './indicator-version.model';
import { Indicator, IndicatorTreeStatus } from './indicator.model';

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export type EvidenceTab = 'sources' | 'versions' | 'diff';

export type GenerationFailure = 'noDocuments' | 'providerUnavailable' | 'unknown';

export type LoadFailureKind = 'notFound' | 'unknown';

export type LoadFailure =
  | { readonly target: 'tree'; readonly kind: LoadFailureKind }
  | { readonly target: 'indicator'; readonly kind: LoadFailureKind; readonly code: string }
  | { readonly target: 'version'; readonly kind: LoadFailureKind; readonly versionId: string };

export type LoadTarget = LoadFailure['target'];

export interface GenerationBackup {
  readonly activeIndicator: Indicator | null;
  readonly activeVersionId: string | null;
  readonly content: IndicatorContent | null;
  readonly saveStatus: SaveStatus;
}

export interface IndicatorScreenState {
  readonly tree: readonly IndicatorDomain[];
  readonly treeLoaded: boolean;
  readonly expandedDomainIds: readonly string[];
  readonly filterQuery: string;
  readonly filterStatuses: readonly IndicatorTreeStatus[];
  readonly activeIndicator: Indicator | null;
  readonly activeVersionId: string | null;
  readonly currentVersionId: string | null;
  readonly currentVersionContent: IndicatorContent | null;
  readonly content: IndicatorContent | null;
  readonly sources: readonly IndicatorSource[];
  readonly currentVersionSources: readonly IndicatorSource[];
  readonly versions: readonly IndicatorVersion[];
  readonly selectedSourceId: number | null;
  readonly evidenceTab: EvidenceTab;
  readonly diffSelection: readonly string[];
  readonly saveStatus: SaveStatus;
  readonly generationFailure: GenerationFailure | null;
  readonly generationBackup: GenerationBackup | null;
  readonly loadFailure: LoadFailure | null;
  readonly indicatorLoading: boolean;
  readonly batch: GenerationBatch | null;
  readonly batchStarting: boolean;
  readonly batchFailure: string | null;
  readonly batchSummary: GenerationBatchSummary | null;
}
