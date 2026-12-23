import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RawProjectDocument } from '../models/document.model';
import { DocumentApiService } from './document-api.service';

const BASE = 'http://localhost:8000/projects/project-1/documents';

function rawDocument(overrides: Partial<RawProjectDocument> = {}): RawProjectDocument {
  return {
    id: 'doc-1',
    project_id: 'project-1',
    title: 'Carta Universitatii',
    filename: 'carta.pdf',
    source_type: 'upload',
    mime_type: 'application/pdf',
    status: 'processed',
    error: null,
    chunk_count: 12,
    created_at: '2026-12-23T10:00:00Z',
    ...overrides,
  };
}

describe('DocumentApiService', () => {
  let service: DocumentApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DocumentApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists the documents of a project and maps them to camelCase', () => {
    let received: unknown;
    service.list('project-1').subscribe((documents) => (received = documents));

    const request = httpMock.expectOne(BASE);
    expect(request.request.method).toBe('GET');
    request.flush([rawDocument()]);

    expect(received).toEqual([
      {
        id: 'doc-1',
        projectId: 'project-1',
        title: 'Carta Universitatii',
        filename: 'carta.pdf',
        sourceType: 'upload',
        status: 'processed',
        error: null,
        chunkCount: 12,
        createdAt: '2026-12-23T10:00:00Z',
      },
    ]);
  });

  it('falls back to the filename when the title is missing', () => {
    let title = '';
    service.list('project-1').subscribe((documents) => (title = documents[0].title));

    httpMock.expectOne(BASE).flush([rawDocument({ title: null })]);

    expect(title).toBe('carta.pdf');
  });

  it('falls back to a generic title when title and filename are missing', () => {
    let title = '';
    service.list('project-1').subscribe((documents) => (title = documents[0].title));

    httpMock.expectOne(BASE).flush([rawDocument({ title: null, filename: null })]);

    expect(title).toBe('Untitled document');
  });

  it('uploads a file as multipart form data under the file field', () => {
    const file = new File(['%PDF-1.7'], 'regulament.pdf', { type: 'application/pdf' });
    let status = '';
    service.upload('project-1', file).subscribe((document) => (status = document.status));

    const request = httpMock.expectOne(BASE);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get('file') as File).name).toBe('regulament.pdf');
    request.flush(rawDocument({ status: 'pending', chunk_count: 0 }), {
      status: 202,
      statusText: 'Accepted',
    });

    expect(status).toBe('pending');
  });

  it('fetches one document', () => {
    let id = '';
    service.get('project-1', 'doc-1').subscribe((document) => (id = document.id));

    const request = httpMock.expectOne(`${BASE}/doc-1`);
    expect(request.request.method).toBe('GET');
    request.flush(rawDocument());

    expect(id).toBe('doc-1');
  });

  it('deletes a document', () => {
    let completed = false;
    service.delete('project-1', 'doc-1').subscribe({ complete: () => (completed = true) });

    const request = httpMock.expectOne(`${BASE}/doc-1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(completed).toBe(true);
  });
});
