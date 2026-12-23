import { IndicatorContent } from './indicator-content.model';
import { IndicatorSource } from './indicator-source.model';
import { IndicatorDomain } from './indicator-tree.model';
import { IndicatorVersion } from './indicator-version.model';
import { Indicator, IndicatorTreeStatus } from './indicator.model';

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export type EvidenceTab = 'sources' | 'versions' | 'diff';

export type GenerationFailure = 'noDocuments' | 'providerUnavailable' | 'unknown';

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
}
