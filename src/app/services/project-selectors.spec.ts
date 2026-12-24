import * as fc from 'fast-check';

import { projectSummary } from '../mocks/project-summary.mock';
import { ProjectIndicatorCounts, ProjectSummary } from '../models/project-summary.model';
import {
  DEFAULT_PROJECT_FILTERS,
  filterProjects,
  hasActiveFilters,
  progressPercent,
  progressSegments,
  projectLink,
  selectVisibleProjects,
  sortProjects,
} from './project-selectors';

function counts(overrides: Partial<ProjectIndicatorCounts>): ProjectIndicatorCounts {
  return { total: 0, empty: 0, generating: 0, ready: 0, failed: 0, ...overrides };
}

const countsArbitrary = fc
  .record({
    ready: fc.integer({ min: 0, max: 60 }),
    generating: fc.integer({ min: 0, max: 60 }),
    failed: fc.integer({ min: 0, max: 60 }),
    empty: fc.integer({ min: 0, max: 60 }),
  })
  .map((parts) => ({
    ...parts,
    total: parts.ready + parts.generating + parts.failed + parts.empty,
  }));

const projectArbitrary = fc
  .record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 20 }),
    level: fc.constantFrom(...(['bachelor', 'master', 'doctorate'] as const)),
    status: fc.constantFrom(...(['not_started', 'in_progress', 'complete'] as const)),
    indicatorCounts: countsArbitrary,
    lastActivityAt: fc
      .integer({ min: 1_700_000_000_000, max: 1_800_000_000_000 })
      .map((time) => new Date(time).toISOString()),
  })
  .map((fields) => projectSummary(fields as Partial<ProjectSummary> & { id: string }));

describe('progressPercent', () => {
  it('is 0 when there are no indicators', () => {
    expect(progressPercent(counts({ total: 0 }))).toBe(0);
  });

  it('rounds ready over total', () => {
    expect(progressPercent(counts({ total: 39, ready: 12, empty: 27 }))).toBe(31);
    expect(progressPercent(counts({ total: 3, ready: 3 }))).toBe(100);
  });

  it('stays between 0 and 100', () => {
    fc.assert(
      fc.property(countsArbitrary, (value) => {
        const percent = progressPercent(value);
        return percent >= 0 && percent <= 100;
      }),
    );
  });
});

describe('progressSegments', () => {
  it('is all zero without indicators', () => {
    expect(progressSegments(counts({}))).toEqual({ ready: 0, generating: 0, failed: 0, empty: 0 });
  });

  it('adds up to 100 when the counts add up to the total', () => {
    fc.assert(
      fc.property(
        countsArbitrary.filter((value) => value.total > 0),
        (value) => {
          const segments = progressSegments(value);
          const sum = segments.ready + segments.generating + segments.failed + segments.empty;
          return Math.abs(sum - 100) < 1e-9;
        },
      ),
    );
  });
});

describe('filterProjects', () => {
  const upt = projectSummary({
    id: 'a',
    name: 'Doctorate - UPT - Calculatoare',
    universityName: 'Universitatea Politehnica Timișoara',
    universityAcronym: 'UPT',
    faculty: 'Automatică și Calculatoare',
    programName: 'Calculatoare',
    level: 'doctorate',
    status: 'in_progress',
  });
  const uvt = projectSummary({
    id: 'b',
    name: 'Master - UVT - Informatică',
    universityName: 'Universitatea de Vest din Timișoara',
    universityAcronym: 'UVT',
    faculty: 'Matematică și Informatică',
    programName: 'Informatică',
    level: 'master',
    status: 'complete',
  });
  const all = [upt, uvt];

  it('returns everything for the default filters', () => {
    expect(filterProjects(all, DEFAULT_PROJECT_FILTERS)).toEqual(all);
  });

  it('matches name, university, acronym, faculty and program', () => {
    for (const search of ['calculatoare', 'politehnica', 'uvt', 'matematica', 'informatica']) {
      expect(filterProjects(all, { ...DEFAULT_PROJECT_FILTERS, search }).length).toBeGreaterThan(0);
    }
  });

  it('ignores case, diacritics and extra spaces', () => {
    const result = filterProjects(all, {
      ...DEFAULT_PROJECT_FILTERS,
      search: '  TIMISOARA   vest ',
    });
    expect(result).toEqual([uvt]);
  });

  it('requires every term to match', () => {
    expect(filterProjects(all, { ...DEFAULT_PROJECT_FILTERS, search: 'upt informatica' })).toEqual(
      [],
    );
  });

  it('filters by level and status', () => {
    expect(filterProjects(all, { ...DEFAULT_PROJECT_FILTERS, level: 'master' })).toEqual([uvt]);
    expect(filterProjects(all, { ...DEFAULT_PROJECT_FILTERS, status: 'in_progress' })).toEqual([
      upt,
    ]);
    expect(
      filterProjects(all, { ...DEFAULT_PROJECT_FILTERS, level: 'master', status: 'in_progress' }),
    ).toEqual([]);
  });

  it('returns a subset of the input', () => {
    fc.assert(
      fc.property(
        fc.array(projectArbitrary, { maxLength: 12 }),
        fc.string({ maxLength: 6 }),
        (projects, search) => {
          const result = filterProjects(projects, { ...DEFAULT_PROJECT_FILTERS, search });
          return result.every((project) => projects.includes(project));
        },
      ),
    );
  });
});

describe('sortProjects', () => {
  const early = projectSummary({
    id: 'early',
    name: 'Bravo',
    lastActivityAt: '2026-01-01T00:00:00Z',
    indicatorCounts: counts({ total: 10, ready: 9, empty: 1 }),
  });
  const late = projectSummary({
    id: 'late',
    name: 'Alpha',
    lastActivityAt: '2026-06-01T00:00:00Z',
    indicatorCounts: counts({ total: 10, ready: 2, empty: 8 }),
  });
  const none = projectSummary({
    id: 'none',
    name: 'Charlie',
    lastActivityAt: '2026-03-01T00:00:00Z',
    indicatorCounts: counts({}),
  });
  const all = [early, late, none];

  it('sorts by last activity, newest first', () => {
    expect(sortProjects(all, 'activity').map((project) => project.id)).toEqual([
      'late',
      'none',
      'early',
    ]);
  });

  it('sorts by progress, highest first', () => {
    expect(sortProjects(all, 'progress').map((project) => project.id)).toEqual([
      'early',
      'late',
      'none',
    ]);
  });

  it('sorts by name, ignoring case', () => {
    expect(sortProjects(all, 'name').map((project) => project.id)).toEqual([
      'late',
      'early',
      'none',
    ]);
  });

  it('does not change the input array', () => {
    const input = [...all];
    sortProjects(input, 'name');
    expect(input).toEqual(all);
  });

  it('is a permutation of the input', () => {
    fc.assert(
      fc.property(
        fc.array(projectArbitrary, { maxLength: 12 }),
        fc.constantFrom(...(['activity', 'progress', 'name'] as const)),
        (projects, sort) => {
          const result = sortProjects(projects, sort);
          return (
            result.length === projects.length &&
            projects.every((project) => result.includes(project))
          );
        },
      ),
    );
  });
});

describe('selectVisibleProjects', () => {
  it('filters then sorts', () => {
    const first = projectSummary({ id: 'a', name: 'B', level: 'master' });
    const second = projectSummary({ id: 'b', name: 'A', level: 'master' });
    const third = projectSummary({ id: 'c', name: 'C', level: 'doctorate' });

    const result = selectVisibleProjects([first, second, third], {
      ...DEFAULT_PROJECT_FILTERS,
      level: 'master',
      sort: 'name',
    });

    expect(result.map((project) => project.id)).toEqual(['b', 'a']);
  });
});

describe('hasActiveFilters', () => {
  it('is false for the defaults, even with a different sort or blank search', () => {
    expect(hasActiveFilters(DEFAULT_PROJECT_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_PROJECT_FILTERS, sort: 'name', search: '   ' })).toBe(
      false,
    );
  });

  it('is true for a search, level or status', () => {
    expect(hasActiveFilters({ ...DEFAULT_PROJECT_FILTERS, search: 'upt' })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_PROJECT_FILTERS, level: 'master' })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_PROJECT_FILTERS, status: 'complete' })).toBe(true);
  });
});

describe('projectLink', () => {
  it('opens indicators when there are indicators and a processed document', () => {
    const project = projectSummary({
      id: 'p1',
      indicatorCounts: counts({ total: 5, empty: 5 }),
      documentCounts: { total: 1, pending: 0, processed: 1, failed: 0 },
    });
    expect(projectLink(project)).toEqual(['/project', 'p1', 'indicators']);
  });

  it('opens documents when no document is processed yet', () => {
    const project = projectSummary({
      id: 'p1',
      indicatorCounts: counts({ total: 5, empty: 5 }),
      documentCounts: { total: 1, pending: 1, processed: 0, failed: 0 },
    });
    expect(projectLink(project)).toEqual(['/project', 'p1', 'documents']);
  });

  it('opens documents for a level without indicators', () => {
    const project = projectSummary({
      id: 'p1',
      level: 'bachelor',
      indicatorCounts: counts({}),
      documentCounts: { total: 2, pending: 0, processed: 2, failed: 0 },
    });
    expect(projectLink(project)).toEqual(['/project', 'p1', 'documents']);
  });
});
