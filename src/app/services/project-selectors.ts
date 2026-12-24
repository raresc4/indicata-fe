import {
  ProjectFilterValues,
  ProjectIndicatorCounts,
  ProjectSort,
  ProjectSummary,
} from '../models/project-summary.model';

export interface ProgressSegments {
  readonly ready: number;
  readonly generating: number;
  readonly failed: number;
  readonly empty: number;
}

export const DEFAULT_PROJECT_FILTERS: ProjectFilterValues = Object.freeze({
  search: '',
  level: 'all',
  status: 'all',
  sort: 'activity',
});

export function progressPercent(counts: ProjectIndicatorCounts): number {
  if (counts.total <= 0) {
    return 0;
  }
  return Math.round((counts.ready / counts.total) * 100);
}

export function progressSegments(counts: ProjectIndicatorCounts): ProgressSegments {
  if (counts.total <= 0) {
    return { ready: 0, generating: 0, failed: 0, empty: 0 };
  }
  const share = (count: number): number => (count / counts.total) * 100;
  return {
    ready: share(counts.ready),
    generating: share(counts.generating),
    failed: share(counts.failed),
    empty: share(counts.empty),
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function searchableText(project: ProjectSummary): string {
  return normalizeSearchText(
    [
      project.name,
      project.universityName,
      project.universityAcronym,
      project.faculty,
      project.programName,
    ].join(' '),
  );
}

export function filterProjects(
  projects: readonly ProjectSummary[],
  filters: Pick<ProjectFilterValues, 'search' | 'level' | 'status'>,
): readonly ProjectSummary[] {
  const terms = normalizeSearchText(filters.search)
    .split(' ')
    .filter((term) => term.length > 0);
  return projects.filter((project) => {
    if (filters.level !== 'all' && project.level !== filters.level) {
      return false;
    }
    if (filters.status !== 'all' && project.status !== filters.status) {
      return false;
    }
    if (terms.length === 0) {
      return true;
    }
    const text = searchableText(project);
    return terms.every((term) => text.includes(term));
  });
}

function activityTime(project: ProjectSummary): number {
  const time = Date.parse(project.lastActivityAt);
  return Number.isNaN(time) ? 0 : time;
}

function compareByName(first: ProjectSummary, second: ProjectSummary): number {
  return first.name.localeCompare(second.name, undefined, { sensitivity: 'base' });
}

function compareFor(sort: ProjectSort): (first: ProjectSummary, second: ProjectSummary) => number {
  switch (sort) {
    case 'name':
      return compareByName;
    case 'progress':
      return (first, second) =>
        progressPercent(second.indicatorCounts) - progressPercent(first.indicatorCounts) ||
        second.indicatorCounts.ready - first.indicatorCounts.ready ||
        compareByName(first, second);
    case 'activity':
      return (first, second) =>
        activityTime(second) - activityTime(first) || compareByName(first, second);
  }
}

export function sortProjects(
  projects: readonly ProjectSummary[],
  sort: ProjectSort,
): readonly ProjectSummary[] {
  return [...projects].sort(compareFor(sort));
}

export function selectVisibleProjects(
  projects: readonly ProjectSummary[],
  filters: ProjectFilterValues,
): readonly ProjectSummary[] {
  return sortProjects(filterProjects(projects, filters), filters.sort);
}

export function hasActiveFilters(filters: ProjectFilterValues): boolean {
  return (
    normalizeSearchText(filters.search).length > 0 ||
    filters.level !== DEFAULT_PROJECT_FILTERS.level ||
    filters.status !== DEFAULT_PROJECT_FILTERS.status
  );
}

export function hasIndicators(project: ProjectSummary): boolean {
  return project.indicatorCounts.total > 0;
}

export function projectLink(project: ProjectSummary): readonly string[] {
  const opensIndicators = hasIndicators(project) && project.documentCounts.processed > 0;
  return ['/project', project.id, opensIndicators ? 'indicators' : 'documents'];
}
