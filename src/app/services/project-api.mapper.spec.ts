import { rawProjectSummary } from '../mocks/project-summary.mock';
import { toProjectSummary } from './project-api.mapper';

describe('toProjectSummary', () => {
  it('maps every field to camelCase', () => {
    const raw = rawProjectSummary({
      id: 'p1',
      name: 'Doctorate - UPT',
      level: 'master',
      faculty: 'AC',
      program_name: 'Calculatoare',
      university_id: 'upt',
      university_name: 'UPT Name',
      university_acronym: 'UPT',
      status: 'complete',
      indicator_counts: { total: 5, empty: 0, generating: 0, ready: 5, failed: 0 },
      document_counts: { total: 2, pending: 0, processed: 2, failed: 0 },
      created_at: '2026-01-01T00:00:00Z',
      last_activity_at: '2026-02-02T00:00:00Z',
    });

    expect(toProjectSummary(raw)).toEqual({
      id: 'p1',
      name: 'Doctorate - UPT',
      level: 'master',
      faculty: 'AC',
      programName: 'Calculatoare',
      universityId: 'upt',
      universityName: 'UPT Name',
      universityAcronym: 'UPT',
      status: 'complete',
      indicatorCounts: { total: 5, empty: 0, generating: 0, ready: 5, failed: 0 },
      documentCounts: { total: 2, pending: 0, processed: 2, failed: 0 },
      createdAt: '2026-01-01T00:00:00Z',
      lastActivityAt: '2026-02-02T00:00:00Z',
    });
  });

  it('copies the count objects instead of sharing them', () => {
    const raw = rawProjectSummary({ id: 'p1' });
    const mapped = toProjectSummary(raw);

    expect(mapped.indicatorCounts).not.toBe(raw.indicator_counts);
    expect(mapped.documentCounts).not.toBe(raw.document_counts);
  });
});
