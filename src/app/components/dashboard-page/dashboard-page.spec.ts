import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import axe from 'axe-core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { INDICATOR_A111_CONTENT } from '../../mocks/indicator-a111.mock';
import { IndicatorListItemDto } from '../../models/indicator-api.model';
import { DocumentApiService } from '../../services/document-api.service';
import { DocumentStateService } from '../../services/document-state.service';
import { IndicatorApiService, IndicatorDetail } from '../../services/indicator-api.service';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { DashboardPage } from './dashboard-page';

const LIST: readonly IndicatorListItemDto[] = [
  { id: 'id-a111', code: 'A.1.1.1', title: 'First', position: 1, status: 'ready' },
  { id: 'id-a112', code: 'A.1.1.2', title: 'Second', position: 2, status: 'empty' },
];

const DETAIL: IndicatorDetail = {
  indicator: { id: 'id-a111', code: 'A.1.1.1', title: 'First', position: 1, status: 'ready' },
  content: INDICATOR_A111_CONTENT,
  sources: [],
  versions: [],
  currentVersionId: null,
  currentVersionContent: null,
};

function activatedRouteStub(projectId: string): Partial<ActivatedRoute> {
  return {
    snapshot: {
      paramMap: convertToParamMap({ projectId }),
    } as ActivatedRoute['snapshot'],
  };
}

describe('DashboardPage', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<DashboardPage>>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        { provide: ActivatedRoute, useValue: activatedRouteStub('project-123') },
      ],
    });

    const api = TestBed.inject(IndicatorApiService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => of(DETAIL);
    TestBed.inject(DocumentApiService).list = () => of([]);

    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
  });

  it('loads the documents of the project for the sidebar badge', () => {
    const documents = TestBed.inject(DocumentStateService);

    expect(documents.snapshot.loaded).toBe(true);
  });

  it('links the sidebar to the documents and indicators pages of the project', () => {
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(
      (anchor) => anchor.getAttribute('href'),
    );

    expect(hrefs).toContain('/project/project-123/documents');
    expect(hrefs).toContain('/project/project-123/indicators');
  });

  it('composes the four columns of the Indicators screen', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-sidebar-nav')).toBeTruthy();
    expect(el.querySelector('app-indicator-tree')).toBeTruthy();
    expect(el.querySelector('app-indicator-editor')).toBeTruthy();
    expect(el.querySelector('app-evidence-panel')).toBeTruthy();
  });

  it('loads the project tree from the route param and auto-selects the first indicator', () => {
    const state = fixture.debugElement.injector.get(IndicatorStateService);
    expect(state.snapshot.tree.length).toBeGreaterThan(0);
    expect(state.snapshot.expandedDomainIds).toContain('domain-a');
    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.1');
  });

  it('exposes exactly one main landmark for the editor column', () => {
    const el = fixture.nativeElement as HTMLElement;
    const mains = el.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0].querySelector('app-indicator-editor')).toBeTruthy();
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('DashboardPage with an empty project', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<DashboardPage>>;
  let detailCalls: number;

  beforeEach(() => {
    detailCalls = 0;
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        { provide: ActivatedRoute, useValue: activatedRouteStub('project-empty') },
      ],
    });

    const api = TestBed.inject(IndicatorApiService);
    TestBed.inject(DocumentApiService).list = () => of([]);
    api.getProjectIndicators = () => of([]);
    api.getIndicatorDetail = () => {
      detailCalls += 1;
      return of(DETAIL);
    };

    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
  });

  it('selects nothing and shows the empty-project message in the tree and the editor', () => {
    const state = fixture.debugElement.injector.get(IndicatorStateService);
    const text = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

    expect(state.snapshot.activeIndicator).toBeNull();
    expect(detailCalls).toBe(0);
    expect(text.split('This project has no indicators yet.').length - 1).toBe(2);
    expect(text).not.toContain('Select an indicator to begin.');
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
