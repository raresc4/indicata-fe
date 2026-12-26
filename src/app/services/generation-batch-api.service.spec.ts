import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RawGenerationBatch } from '../models/generation-batch-api.model';
import { GenerationBatch, GenerationBatchEvent } from '../models/generation-batch.model';
import { GenerationBatchApiService } from './generation-batch-api.service';

const URL = 'http://localhost:8000/projects/project-1/indicators/generate-all';

const RAW_BATCH: RawGenerationBatch = {
  batch_id: 'batch-1',
  active: true,
  total: 2,
  queued: 1,
  running: 0,
  succeeded: 1,
  failed: 0,
  items: [
    { indicator_id: 'ind-1', code: 'I.P.A.1.1.1', status: 'succeeded', error: null },
    { indicator_id: 'ind-2', code: 'I.P.A.1.2.1', status: 'queued', error: null },
  ],
};

const BATCH: GenerationBatch = {
  batchId: 'batch-1',
  active: true,
  total: 2,
  queued: 1,
  running: 0,
  succeeded: 1,
  failed: 0,
  items: [
    { indicatorId: 'ind-1', code: 'I.P.A.1.1.1', status: 'succeeded', error: null },
    { indicatorId: 'ind-2', code: 'I.P.A.1.2.1', status: 'queued', error: null },
  ],
};

class FakeEventSource {
  static instances: FakeEventSource[] = [];

  readonly listeners = new Map<string, (event: Event) => void>();
  onerror: (() => void) | null = null;
  closed = false;

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(name: string, listener: (event: Event) => void): void {
    this.listeners.set(name, listener);
  }

  close(): void {
    this.closed = true;
  }

  emit(name: string, data: string): void {
    this.listeners.get(name)?.(new MessageEvent(name, { data }));
  }
}

describe('GenerationBatchApiService', () => {
  let service: GenerationBatchApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GenerationBatchApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.unstubAllGlobals();
  });

  it('starts a batch with a bodiless POST and maps the snapshot', () => {
    let received: GenerationBatch | undefined;
    service.start('project-1').subscribe((batch) => (received = batch));

    const request = httpMock.expectOne(URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush(RAW_BATCH);

    expect(received).toEqual(BATCH);
  });

  it('reads the latest batch', () => {
    let received: GenerationBatch | null | undefined;
    service.get('project-1').subscribe((batch) => (received = batch));

    const request = httpMock.expectOne(URL);
    expect(request.request.method).toBe('GET');
    request.flush(RAW_BATCH);

    expect(received).toEqual(BATCH);
  });

  it('reads a missing batch as null', () => {
    let received: GenerationBatch | null | undefined;
    service.get('project-1').subscribe((batch) => (received = batch));

    httpMock.expectOne(URL).flush(null);

    expect(received).toBeNull();
  });

  it('opens the event stream and maps progress and done events', () => {
    const events: GenerationBatchEvent[] = [];
    let completed = false;
    service.watch('project-1').subscribe({
      next: (event) => events.push(event),
      complete: () => (completed = true),
    });

    const source = FakeEventSource.instances[0];
    expect(source.url).toBe(`${URL}/events`);

    source.emit('progress', JSON.stringify(RAW_BATCH));
    source.emit('done', JSON.stringify({ ...RAW_BATCH, active: false }));

    expect(events).toEqual([
      { kind: 'progress', batch: BATCH },
      { kind: 'done', batch: { ...BATCH, active: false } },
    ]);
    expect(completed).toBe(true);
  });

  it('maps a done event without a batch to null', () => {
    const events: GenerationBatchEvent[] = [];
    service.watch('project-1').subscribe((event) => events.push(event));

    FakeEventSource.instances[0].emit('done', 'null');

    expect(events).toEqual([{ kind: 'done', batch: null }]);
  });

  it('closes the stream when unsubscribed', () => {
    const subscription = service.watch('project-1').subscribe();

    subscription.unsubscribe();

    expect(FakeEventSource.instances[0].closed).toBe(true);
  });

  it('errors and closes when the connection drops', () => {
    let failed = false;
    service.watch('project-1').subscribe({ error: () => (failed = true) });

    FakeEventSource.instances[0].onerror?.();

    expect(failed).toBe(true);
    expect(FakeEventSource.instances[0].closed).toBe(true);
  });

  it('errors when an event carries invalid JSON', () => {
    let failed = false;
    service.watch('project-1').subscribe({ error: () => (failed = true) });

    FakeEventSource.instances[0].emit('progress', '{not json');

    expect(failed).toBe(true);
  });
});
