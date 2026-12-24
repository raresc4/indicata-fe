import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import axe from 'axe-core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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

describe('DashboardPage unsaved changes', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<DashboardPage>>;
  let state: IndicatorStateService;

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
    state = fixture.debugElement.injector.get(IndicatorStateService);
  });

  function fireBeforeUnload(): boolean {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('lets the user leave without a prompt when nothing is unsaved', () => {
    let allowed: boolean | undefined;

    fixture.componentInstance.confirmLeave().subscribe((value) => (allowed = value));

    expect(allowed).toBe(true);
  });

  it('does not warn on tab close when nothing is unsaved', () => {
    expect(fireBeforeUnload()).toBe(false);
  });

  it('warns on tab close while there are unsaved changes', () => {
    state.markDirty();

    expect(fireBeforeUnload()).toBe(true);
  });

  it('stops warning once the changes are saved', () => {
    state.markDirty();
    state.setSaveStatus('saved');

    expect(fireBeforeUnload()).toBe(false);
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

describe('DashboardPage responsive layout', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<DashboardPage>>;
  const originalWidth = window.innerWidth;

  function setWidth(width: number): void {
    Object.defineProperty(window, 'innerWidth', {
      value: width,
      configurable: true,
      writable: true,
    });
  }

  function create(width: number): void {
    setWidth(width);
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        { provide: ActivatedRoute, useValue: activatedRouteStub('project-123') },
      ],
    });
    const api = TestBed.inject(IndicatorApiService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
      of(
        indicatorId === 'id-a112'
          ? {
              ...DETAIL,
              indicator: {
                id: 'id-a112',
                code: 'A.1.1.2',
                title: 'Second',
                position: 2,
                status: 'ready' as const,
              },
            }
          : DETAIL,
      );
    TestBed.inject(DocumentApiService).list = () => of([]);
    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function toggle(label: string): HTMLButtonElement {
    const found = Array.from(el().querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').trim().startsWith(label),
    );
    if (found === undefined) {
      throw new Error(`No ${label} toggle`);
    }
    return found;
  }

  function resizeTo(width: number): void {
    setWidth(width);
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
  }

  function pressEscape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
  }

  function backdrop(): Element | null {
    return el().querySelector('.fixed.inset-0.z-40');
  }

  afterEach(() => {
    setWidth(originalWidth);
  });

  it('labels the toggles and starts with both drawers closed', () => {
    create(800);

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Evidence').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Evidence').textContent).toContain('Evidence (0)');
    expect(toggle('Indicators').getAttribute('aria-controls')).toBe('indicator-tree-panel');
    expect(toggle('Evidence').getAttribute('aria-controls')).toBe('indicator-evidence-panel');
    expect(backdrop()).toBeNull();
  });

  it('opens the tree as a drawer below the lg breakpoint', () => {
    create(800);

    toggle('Indicators').click();
    fixture.detectChanges();

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('true');
    expect(el().querySelector('button[aria-label="Close indicators"]')).not.toBeNull();
    expect(backdrop()).not.toBeNull();
  });

  it('closes the open drawer with Escape and returns focus to its toggle', () => {
    create(800);
    toggle('Indicators').click();
    fixture.detectChanges();

    pressEscape();

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('false');
    expect(backdrop()).toBeNull();
    expect(document.activeElement).toBe(toggle('Indicators'));
  });

  it('closes the drawer from its close button and from the backdrop', () => {
    create(800);
    toggle('Evidence').click();
    fixture.detectChanges();
    (el().querySelector('button[aria-label="Close evidence"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(toggle('Evidence').getAttribute('aria-expanded')).toBe('false');

    toggle('Evidence').click();
    fixture.detectChanges();
    (backdrop() as HTMLElement).click();
    fixture.detectChanges();
    expect(toggle('Evidence').getAttribute('aria-expanded')).toBe('false');
    expect(backdrop()).toBeNull();
  });

  it('keeps only one drawer open at a time', () => {
    create(800);

    toggle('Indicators').click();
    fixture.detectChanges();
    toggle('Evidence').click();
    fixture.detectChanges();

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Evidence').getAttribute('aria-expanded')).toBe('true');
  });

  it('uses a drawer for the evidence panel between lg and xl', () => {
    create(1100);

    toggle('Evidence').click();
    fixture.detectChanges();

    expect(el().querySelector('button[aria-label="Close evidence"]')).not.toBeNull();
    expect(backdrop()).not.toBeNull();
  });

  it('shows neither drawer chrome nor a backdrop when both panels fit inline', () => {
    create(1400);

    toggle('Evidence').click();
    toggle('Indicators').click();
    fixture.detectChanges();

    expect(el().querySelector('button[aria-label="Close evidence"]')).toBeNull();
    expect(el().querySelector('button[aria-label="Close indicators"]')).toBeNull();
    expect(backdrop()).toBeNull();
  });

  it('closes an open drawer when the window grows past its breakpoint', () => {
    create(800);
    toggle('Indicators').click();
    fixture.detectChanges();

    resizeTo(1400);

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('false');
    expect(backdrop()).toBeNull();
  });

  it('closes the tree drawer once another indicator is opened', () => {
    create(800);
    toggle('Indicators').click();
    fixture.detectChanges();

    fixture.debugElement.injector.get(IndicatorStateService).selectIndicator('A.1.1.2');
    fixture.detectChanges();

    expect(toggle('Indicators').getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps one main landmark and a labelled evidence region', () => {
    create(800);

    expect(el().querySelectorAll('main').length).toBe(1);
    expect(el().querySelector('aside[aria-label="Evidence"]')).not.toBeNull();
  });

  it('has no detectable accessibility violations with a drawer open', async () => {
    create(800);
    toggle('Indicators').click();
    fixture.detectChanges();

    const results = await axe.run(el(), {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it('has no detectable accessibility violations at a wide width', async () => {
    create(1400);

    const results = await axe.run(el(), {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('DashboardPage without a project id', () => {
  it('says the project is unavailable instead of loading forever', () => {
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    const text = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

    expect(text).toContain("This project isn't available.");
    expect(text).not.toContain('Loading indicators…');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('main').length).toBe(1);
  });
});
