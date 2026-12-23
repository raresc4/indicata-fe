import { DocumentSummary } from '../models/document-screen-state.model';
import { ProjectDocument } from '../models/document.model';

export function summarizeDocuments(documents: readonly ProjectDocument[]): DocumentSummary {
  return {
    total: documents.length,
    ready: documents.filter((document) => document.status === 'processed').length,
    processing: documents.filter((document) => document.status === 'pending').length,
    failed: documents.filter((document) => document.status === 'failed').length,
  };
}

export function hasPendingDocuments(documents: readonly ProjectDocument[]): boolean {
  return documents.some((document) => document.status === 'pending');
}
