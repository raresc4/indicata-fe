import { Level } from '../models/level.model';
import {
  ProjectLevelFilter,
  ProjectSort,
  ProjectStatus,
  ProjectStatusFilter,
} from '../models/project-summary.model';

export interface ProjectStatusPresentation {
  readonly label: string;
  readonly chip: string;
  readonly icon: 'circle' | 'progress' | 'check';
}

export interface SelectOption<T> {
  readonly value: T;
  readonly label: string;
}

export const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  doctorate: 'Doctorate',
  master: 'Master',
  bachelor: 'Bachelor',
};

export const STATUS_PRESENTATION: Readonly<Record<ProjectStatus, ProjectStatusPresentation>> = {
  not_started: {
    label: 'Not started',
    chip: 'border-outline-variant bg-surface-container text-on-surface-variant',
    icon: 'circle',
  },
  in_progress: {
    label: 'In progress',
    chip: 'border-warning/40 bg-warning-container text-on-warning-container',
    icon: 'progress',
  },
  complete: {
    label: 'Complete',
    chip: 'border-success/40 bg-success-container text-on-success-container',
    icon: 'check',
  },
};

export const LEVEL_FILTER_OPTIONS: readonly SelectOption<ProjectLevelFilter>[] = [
  { value: 'all', label: 'All levels' },
  { value: 'doctorate', label: 'Doctorate' },
  { value: 'master', label: 'Master' },
  { value: 'bachelor', label: 'Bachelor' },
];

export const STATUS_FILTER_OPTIONS: readonly SelectOption<ProjectStatusFilter>[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
];

export const SORT_OPTIONS: readonly SelectOption<ProjectSort>[] = [
  { value: 'activity', label: 'Last activity' },
  { value: 'progress', label: 'Progress' },
  { value: 'name', label: 'Name' },
];
