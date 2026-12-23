import { ProjectDocument } from './document.model';

export interface PendingUpload {
  readonly key: string;
  readonly filename: string;
}

export interface DocumentFailure {
  readonly key: string;
  readonly filename: string;
  readonly message: string;
}

export interface DocumentScreenState {
  readonly documents: readonly ProjectDocument[];
  readonly loaded: boolean;
  readonly loadFailed: boolean;
  readonly uploads: readonly PendingUpload[];
  readonly failures: readonly DocumentFailure[];
  readonly deleting: readonly string[];
}

export interface DocumentSummary {
  readonly total: number;
  readonly ready: number;
  readonly processing: number;
  readonly failed: number;
}
