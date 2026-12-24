import { ProjectSummary, RawProjectSummary } from '../models/project-summary.model';

export function projectSummary(
  overrides: Partial<ProjectSummary> & { id: string },
): ProjectSummary {
  return {
    name: `Project ${overrides.id}`,
    level: 'doctorate',
    faculty: 'Automatică și Calculatoare',
    programName: 'Calculatoare',
    universityId: 'upt',
    universityName: 'Universitatea Politehnica Timișoara',
    universityAcronym: 'UPT',
    status: 'in_progress',
    indicatorCounts: { total: 10, empty: 4, generating: 1, ready: 4, failed: 1 },
    documentCounts: { total: 3, pending: 1, processed: 2, failed: 0 },
    createdAt: '2026-12-01T10:00:00Z',
    lastActivityAt: '2026-12-23T10:00:00Z',
    ...overrides,
  };
}

export function rawProjectSummary(
  overrides: Partial<RawProjectSummary> & { id: string },
): RawProjectSummary {
  return {
    name: `Project ${overrides.id}`,
    level: 'doctorate',
    faculty: 'Automatică și Calculatoare',
    program_name: 'Calculatoare',
    university_id: 'upt',
    university_name: 'Universitatea Politehnica Timișoara',
    university_acronym: 'UPT',
    status: 'in_progress',
    indicator_counts: { total: 10, empty: 4, generating: 1, ready: 4, failed: 1 },
    document_counts: { total: 3, pending: 1, processed: 2, failed: 0 },
    created_at: '2026-12-01T10:00:00Z',
    last_activity_at: '2026-12-23T10:00:00Z',
    ...overrides,
  };
}
