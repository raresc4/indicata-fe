import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import {
  IndicatorListItemDto,
  RawIndicatorDetail,
  RawIndicatorVersionCurrent,
} from '../models/indicator-api.model';
import { IndicatorDetail, IndicatorApiService, LoadedVersion } from './indicator-api.service';
import { IndicatorDomain } from '../models/indicator-tree.model';
import { IndicatorContent } from '../models/indicator-content.model';
import { htmlToIndicatorContent } from './indicator-html';

function firstParagraphText(content: IndicatorContent): string {
  const block = content.sections[0].blocks[0];
  if (block.kind === 'list') {
    throw new Error('expected a paragraph block');
  }
  return block.runs.map((run) => run.text).join('');
}

describe('IndicatorApiService read endpoints', () => {
  let api: IndicatorApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), IndicatorApiService],
    });
    api = TestBed.inject(IndicatorApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches the project list and maps it into a nested tree', () => {
    const list: readonly IndicatorListItemDto[] = [
      { id: 'id-a111', code: 'A.1.1.1', title: 'First', position: 1, status: 'ready' },
      { id: 'id-a112', code: 'A.1.1.2', title: 'Second', position: 2, status: 'empty' },
    ];

    let tree: readonly IndicatorDomain[] | undefined;
    api.getTree('project-123').subscribe((value) => {
      tree = value;
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/projects/project-123/indicators`);
    expect(req.request.method).toBe('GET');
    req.flush(list);

    expect(tree).toBeDefined();
    expect(tree?.length).toBe(1);
    expect(tree?.[0].id).toBe('domain-a');
    expect(tree?.[0].criteria[0].indicators.map((row) => row.code)).toEqual(['A.1.1.1', 'A.1.1.2']);
    expect(tree?.[0].criteria[0].indicators[0].status).toBe('draft');
  });

  it('fetches a detail by id and maps snake_case into plain-text content', () => {
    const raw: RawIndicatorDetail = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      current_version: {
        id: 'ver-1',
        version_number: 1,
        origin: 'generated',
        created_at: '2026-01-01T00:00:00Z',
        content: '<p>Backend text</p>',
        sources: [],
      },
      versions: [
        {
          id: 'ver-1',
          version_number: 1,
          origin: 'generated',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    };

    let detail: IndicatorDetail | undefined;
    api.getIndicatorDetail('project-123', 'id-a111').subscribe((value) => {
      detail = value;
    });

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/projects/project-123/indicators/id-a111`,
    );
    expect(req.request.method).toBe('GET');
    req.flush(raw);

    expect(detail?.indicator.code).toBe('A.1.1.1');
    expect(firstParagraphText(detail?.content as IndicatorContent)).toBe('Backend text');
    expect(detail?.versions[0].versionNumber).toBe(1);
    expect(detail?.sources).toEqual([]);
  });

  it('maps the sources of the current version into numbered evidence sources', () => {
    const raw: RawIndicatorDetail = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      current_version: {
        id: 'ver-1',
        version_number: 1,
        origin: 'generated',
        created_at: '2026-01-01T00:00:00Z',
        content: '<p>Backend text</p>',
        sources: [
          {
            document_id: 'doc-1',
            title: 'Carta',
            source_type: 'upload',
            source_url: null,
            excerpt: 'Art. 1',
          },
        ],
      },
      versions: [],
    };

    let detail: IndicatorDetail | undefined;
    api.getIndicatorDetail('project-123', 'id-a111').subscribe((value) => {
      detail = value;
    });
    httpMock
      .expectOne(`${environment.apiBaseUrl}/projects/project-123/indicators/id-a111`)
      .flush(raw);

    expect(detail?.sources).toEqual([
      {
        ref: 1,
        documentTitle: 'Carta',
        sourceType: 'upload',
        excerpt: 'Art. 1',
        provenance: 'Uploaded PDF',
        documentId: 'doc-1',
      },
    ]);
  });

  it('saves a version via PUT with the serialized HTML content and maps the response', () => {
    const content = htmlToIndicatorContent('<p>Edited text</p>');
    const raw: RawIndicatorDetail = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      current_version: {
        id: 'ver-3',
        version_number: 3,
        origin: 'edited',
        created_at: '2026-02-02T00:00:00Z',
        content: '<p>Edited text</p>',
        sources: [],
      },
      versions: [
        { id: 'ver-3', version_number: 3, origin: 'edited', created_at: '2026-02-02T00:00:00Z' },
      ],
    };

    let detail: IndicatorDetail | undefined;
    api.saveVersion('project-123', 'id-a111', 'ver-3', content).subscribe((value) => {
      detail = value;
    });

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/projects/project-123/indicators/id-a111/versions/ver-3`,
    );
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ content: '<p>Edited text</p>' });
    req.flush(raw);

    expect(detail?.currentVersionId).toBe('ver-3');
    expect(firstParagraphText(detail?.content as IndicatorContent)).toBe('Edited text');
  });

  it('fetches a single version and maps its content into editor content', () => {
    const raw: RawIndicatorVersionCurrent = {
      id: 'ver-3',
      version_number: 3,
      origin: 'edited',
      created_at: '2026-02-02T00:00:00Z',
      content: '<p>Version three text</p>',
      sources: [],
    };

    let loaded: LoadedVersion | undefined;
    api.getVersion('project-123', 'id-a111', 'ver-3').subscribe((value) => {
      loaded = value;
    });

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/projects/project-123/indicators/id-a111/versions/ver-3`,
    );
    expect(req.request.method).toBe('GET');
    req.flush(raw);

    expect(loaded?.versionId).toBe('ver-3');
    expect(loaded?.sources).toEqual([]);
    expect(firstParagraphText(loaded?.content as IndicatorContent)).toBe('Version three text');
  });

  it('generates an indicator via POST under the project with a null body', () => {
    const raw: RawIndicatorDetail = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      current_version: {
        id: 'ver-1',
        version_number: 1,
        origin: 'generated',
        created_at: '2026-01-01T00:00:00Z',
        content: '<p>Generated text</p>',
        sources: [],
      },
      versions: [
        {
          id: 'ver-1',
          version_number: 1,
          origin: 'generated',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    };

    let detail: IndicatorDetail | undefined;
    api.generate('project-123', 'id-a111').subscribe((value) => {
      detail = value;
    });

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/projects/project-123/indicators/id-a111/generate`,
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush(raw);

    expect(detail?.currentVersionId).toBe('ver-1');
    expect(firstParagraphText(detail?.content as IndicatorContent)).toBe('Generated text');
  });

  it('creates a new version via POST with the serialized HTML content and maps the response', () => {
    const content = htmlToIndicatorContent('<p>Fresh text</p>');
    const raw: RawIndicatorDetail = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      current_version: {
        id: 'ver-4',
        version_number: 4,
        origin: 'edited',
        created_at: '2026-03-03T00:00:00Z',
        content: '<p>Fresh text</p>',
        sources: [],
      },
      versions: [
        { id: 'ver-3', version_number: 3, origin: 'edited', created_at: '2026-02-02T00:00:00Z' },
        { id: 'ver-4', version_number: 4, origin: 'edited', created_at: '2026-03-03T00:00:00Z' },
      ],
    };

    let detail: IndicatorDetail | undefined;
    api.createVersion('project-123', 'id-a111', content).subscribe((value) => {
      detail = value;
    });

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/projects/project-123/indicators/id-a111/versions`,
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: '<p>Fresh text</p>' });
    req.flush(raw);

    expect(detail?.currentVersionId).toBe('ver-4');
    expect(detail?.versions.map((version) => version.versionNumber)).toEqual([3, 4]);
    expect(firstParagraphText(detail?.content as IndicatorContent)).toBe('Fresh text');
  });
});
