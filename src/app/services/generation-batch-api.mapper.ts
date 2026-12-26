import { RawGenerationBatch } from '../models/generation-batch-api.model';
import { GenerationBatch } from '../models/generation-batch.model';

export function toGenerationBatch(raw: RawGenerationBatch): GenerationBatch {
  return {
    batchId: raw.batch_id,
    active: raw.active,
    total: raw.total,
    queued: raw.queued,
    running: raw.running,
    succeeded: raw.succeeded,
    failed: raw.failed,
    items: raw.items.map((item) => ({
      indicatorId: item.indicator_id,
      code: item.code,
      status: item.status,
      error: item.error,
    })),
  };
}
