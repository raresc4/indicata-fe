import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import { RawGenerationBatch } from '../models/generation-batch-api.model';
import { GenerationBatch, GenerationBatchEvent } from '../models/generation-batch.model';
import { toGenerationBatch } from './generation-batch-api.mapper';

@Injectable({ providedIn: 'root' })
export class GenerationBatchApiService {
  private readonly http = inject(HttpClient);
  private readonly projectsUrl = `${environment.apiBaseUrl}/projects`;

  start(projectId: string): Observable<GenerationBatch> {
    return this.http
      .post<RawGenerationBatch>(this.batchUrl(projectId), null)
      .pipe(map(toGenerationBatch));
  }

  get(projectId: string): Observable<GenerationBatch | null> {
    return this.http
      .get<RawGenerationBatch | null>(this.batchUrl(projectId))
      .pipe(map((raw) => (raw === null ? null : toGenerationBatch(raw))));
  }

  watch(projectId: string): Observable<GenerationBatchEvent> {
    return new Observable<GenerationBatchEvent>((subscriber) => {
      const source = new EventSource(`${this.batchUrl(projectId)}/events`);

      source.addEventListener('progress', (event) => {
        try {
          const batch = parseBatch(event);
          if (batch !== null) {
            subscriber.next({ kind: 'progress', batch });
          }
        } catch (error) {
          subscriber.error(error);
        }
      });

      source.addEventListener('done', (event) => {
        try {
          subscriber.next({ kind: 'done', batch: parseBatch(event) });
          subscriber.complete();
        } catch (error) {
          subscriber.error(error);
        }
      });

      source.onerror = () => {
        subscriber.error(new Error('The generation progress stream was interrupted'));
      };

      return () => source.close();
    });
  }

  private batchUrl(projectId: string): string {
    return `${this.projectsUrl}/${projectId}/indicators/generate-all`;
  }
}

function parseBatch(event: Event): GenerationBatch | null {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string') {
    return null;
  }
  const raw = JSON.parse(event.data) as RawGenerationBatch | null;
  return raw === null ? null : toGenerationBatch(raw);
}
