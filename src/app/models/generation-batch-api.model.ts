import { GenerationJobStatus } from './generation-batch.model';

export interface RawGenerationBatchItem {
  readonly indicator_id: string;
  readonly code: string;
  readonly status: GenerationJobStatus;
  readonly error: string | null;
}

export interface RawGenerationBatch {
  readonly batch_id: string;
  readonly active: boolean;
  readonly total: number;
  readonly queued: number;
  readonly running: number;
  readonly succeeded: number;
  readonly failed: number;
  readonly items: readonly RawGenerationBatchItem[];
}
