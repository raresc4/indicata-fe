import { ProjectDocument, RawProjectDocument } from '../models/document.model';

const UNTITLED_DOCUMENT = 'Untitled document';

export function toProjectDocument(raw: RawProjectDocument): ProjectDocument {
  const filename = raw.filename ?? '';
  return {
    id: raw.id,
    projectId: raw.project_id,
    title: raw.title ?? (filename.length > 0 ? filename : UNTITLED_DOCUMENT),
    filename,
    sourceType: raw.source_type,
    status: raw.status,
    error: raw.error,
    chunkCount: raw.chunk_count,
    createdAt: raw.created_at,
  };
}
