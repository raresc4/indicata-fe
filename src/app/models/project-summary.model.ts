import { FormControl } from '@angular/forms';

import { Level } from './level.model';

export type ProjectStatus = 'not_started' | 'in_progress' | 'complete';

export interface RawIndicatorCounts {
  readonly total: number;
  readonly empty: number;
  readonly generating: number;
  readonly ready: number;
  readonly failed: number;
}

export interface RawDocumentCounts {
  readonly total: number;
  readonly pending: number;
  readonly processed: number;
  readonly failed: number;
}

export interface RawProjectSummary {
  readonly id: string;
  readonly name: string;
  readonly level: Level;
  readonly faculty: string;
  readonly program_name: string;
  readonly university_id: string;
  readonly university_name: string;
  readonly university_acronym: string;
  readonly status: ProjectStatus;
  readonly indicator_counts: RawIndicatorCounts;
  readonly document_counts: RawDocumentCounts;
  readonly created_at: string;
  readonly last_activity_at: string;
}

export interface ProjectIndicatorCounts {
  readonly total: number;
  readonly empty: number;
  readonly generating: number;
  readonly ready: number;
  readonly failed: number;
}

export interface ProjectDocumentCounts {
  readonly total: number;
  readonly pending: number;
  readonly processed: number;
  readonly failed: number;
}

export interface ProjectSummary {
  readonly id: string;
  readonly name: string;
  readonly level: Level;
  readonly faculty: string;
  readonly programName: string;
  readonly universityId: string;
  readonly universityName: string;
  readonly universityAcronym: string;
  readonly status: ProjectStatus;
  readonly indicatorCounts: ProjectIndicatorCounts;
  readonly documentCounts: ProjectDocumentCounts;
  readonly createdAt: string;
  readonly lastActivityAt: string;
}

export interface ProjectFailure {
  readonly key: string;
  readonly projectName: string;
  readonly message: string;
}

export interface ProjectScreenState {
  readonly projects: readonly ProjectSummary[];
  readonly loaded: boolean;
  readonly loadFailed: boolean;
  readonly failures: readonly ProjectFailure[];
  readonly deleting: readonly string[];
}

export type ProjectLevelFilter = Level | 'all';
export type ProjectStatusFilter = ProjectStatus | 'all';
export type ProjectSort = 'activity' | 'progress' | 'name';

export interface ProjectFilterControls {
  readonly search: FormControl<string>;
  readonly level: FormControl<ProjectLevelFilter>;
  readonly status: FormControl<ProjectStatusFilter>;
  readonly sort: FormControl<ProjectSort>;
}

export interface ProjectFilterValues {
  readonly search: string;
  readonly level: ProjectLevelFilter;
  readonly status: ProjectStatusFilter;
  readonly sort: ProjectSort;
}
