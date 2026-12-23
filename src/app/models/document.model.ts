import { SourceType } from './indicator-source.model';

export type DocumentStatus = 'pending' | 'processed' | 'failed';

export interface RawProjectDocument {
  readonly id: string;
  readonly project_id: string;
  readonly title: string | null;
  readonly filename: string | null;
  readonly source_type: SourceType;
  readonly mime_type: string;
  readonly status: DocumentStatus;
  readonly error: string | null;
  readonly chunk_count: number;
  readonly created_at: string;
}

export interface ProjectDocument {
  readonly id: string;
  readonly projectId: string;
  readonly title: string;
  readonly filename: string;
  readonly sourceType: SourceType;
  readonly status: DocumentStatus;
  readonly error: string | null;
  readonly chunkCount: number;
  readonly createdAt: string;
}
