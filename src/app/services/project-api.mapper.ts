import { ProjectSummary, RawProjectSummary } from '../models/project-summary.model';

export function toProjectSummary(raw: RawProjectSummary): ProjectSummary {
  return {
    id: raw.id,
    name: raw.name,
    level: raw.level,
    faculty: raw.faculty,
    programName: raw.program_name,
    universityId: raw.university_id,
    universityName: raw.university_name,
    universityAcronym: raw.university_acronym,
    status: raw.status,
    indicatorCounts: { ...raw.indicator_counts },
    documentCounts: { ...raw.document_counts },
    createdAt: raw.created_at,
    lastActivityAt: raw.last_activity_at,
  };
}
