export type GenerationJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface GenerationBatchItem {
  readonly indicatorId: string;
  readonly code: string;
  readonly status: GenerationJobStatus;
  readonly error: string | null;
}

export interface GenerationBatch {
  readonly batchId: string;
  readonly active: boolean;
  readonly total: number;
  readonly queued: number;
  readonly running: number;
  readonly succeeded: number;
  readonly failed: number;
  readonly items: readonly GenerationBatchItem[];
}

export interface GenerationBatchSummary {
  readonly succeeded: number;
  readonly failed: number;
  readonly reason: string | null;
}

export type GenerationBatchEvent =
  | { readonly kind: 'progress'; readonly batch: GenerationBatch }
  | { readonly kind: 'done'; readonly batch: GenerationBatch | null };

export interface BatchGenerationView {
  readonly emptyCount: number;
  readonly active: boolean;
  readonly completed: number;
  readonly total: number;
  readonly failureMessage: string | null;
  readonly summary: GenerationBatchSummary | null;
}
