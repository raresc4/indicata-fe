import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { first } from 'rxjs/operators';
import { beforeEach, describe, expect, it } from 'vitest';

import { INDICATOR_A111_CONTENT } from '../mocks/indicator-a111.mock';
import { IndicatorListItemDto } from '../models/indicator-api.model';
import { IndicatorContent } from '../models/indicator-content.model';
import { IndicatorSource } from '../models/indicator-source.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator } from '../models/indicator.model';
import { IndicatorApiService, IndicatorDetail } from './indicator-api.service';
import { IndicatorStateService } from './indicator-state.service';

const INDICATOR: Indicator = {
  id: 'ind-test',
  code: 'A.1.1.1',
  title: 'Test indicator title',
  position: 1,
  status: 'empty',
};

const LIST: readonly IndicatorListItemDto[] = [
  { id: 'ind-test', code: 'A.1.1.1', title: 'Test indicator title', position: 1, status: 'empty' },
];

function detailWith(status: Indicator['status'], content: IndicatorContent): IndicatorDetail {
  return {
    indicator: { ...INDICATOR, status },
    content,
    sources: [],
    versions: [],
    currentVersionId: null,
    currentVersionContent: null,
  };
}

function latest<T>(source: Observable<T>): T {
  let value!: T;
  source.pipe(first()).subscribe((emitted) => {
    value = emitted;
  });
  return value;
}

describe('IndicatorStateService generate flow', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => of(detailWith('empty', { sections: [] }));
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('transitions to generating, then populates the draft from the returned detail', () => {
    const requested: Array<readonly [string, string]> = [];
    api.generate = (projectId: string, indicatorId: string) => {
      requested.push([projectId, indicatorId]);
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    const tokens: string[] = [];
    state.viewToken$.subscribe((token) => tokens.push(token));

    state.generate();

    expect(tokens).toContain('generating');
    expect(requested).toEqual([['project-1', 'ind-test']]);
    expect(latest(state.viewToken$)).toBe('draft');
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('cancels a prior in-flight request so only the latest run populates', () => {
    const stale = new Subject<IndicatorDetail>();
    let call = 0;
    api.generate = () => {
      call += 1;
      return call === 1 ? stale.asObservable() : of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.generate();
    expect(latest(state.viewToken$)).toBe('generating');

    state.generate();
    expect(latest(state.viewToken$)).toBe('draft');

    stale.next(detailWith('ready', { sections: [] }));
    stale.complete();

    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('goes back to the empty view and asks for documents when the server answers 409', () => {
    api.generate = () => throwError(() => new HttpErrorResponse({ status: 409 }));

    state.generate();

    expect(state.snapshot.generationFailure).toBe('noDocuments');
    expect(state.snapshot.activeIndicator?.status).toBe('empty');
    expect(latest(state.viewToken$)).toBe('empty');
    expect(latest(state.saveStatus$)).toBe('idle');
  });

  it('marks the indicator failed when the language model cannot be reached', () => {
    api.generate = () => throwError(() => new HttpErrorResponse({ status: 502 }));

    state.generate();

    expect(state.snapshot.generationFailure).toBe('providerUnavailable');
    expect(state.snapshot.activeIndicator?.status).toBe('failed');
    expect(latest(state.viewToken$)).toBe('empty');
  });

  it('reports an unknown failure for any other error', () => {
    api.generate = () => throwError(() => new Error('provider down'));

    state.generate();

    expect(state.snapshot.generationFailure).toBe('unknown');
    expect(state.snapshot.activeIndicator?.status).toBe('empty');
  });

  it('can generate again after a failure', () => {
    let call = 0;
    api.generate = () => {
      call += 1;
      return call === 1
        ? throwError(() => new HttpErrorResponse({ status: 502 }))
        : of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.generate();
    state.generate();

    expect(state.snapshot.generationFailure).toBeNull();
    expect(latest(state.viewToken$)).toBe('draft');
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('keeps the existing draft on screen when regenerating fails', () => {
    api.getIndicatorDetail = () =>
      of({
        ...detailWith('ready', INDICATOR_A111_CONTENT),
        currentVersionId: 'ver-current',
        currentVersionContent: INDICATOR_A111_CONTENT,
      });
    state.selectIndicator('A.1.1.1');
    api.generate = () => throwError(() => new HttpErrorResponse({ status: 502 }));

    state.generate();

    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
    expect(state.snapshot.activeVersionId).toBe('ver-current');
    expect(latest(state.viewToken$)).toBe('draft');
    expect(state.snapshot.generationFailure).toBe('providerUnavailable');
  });

  it('clears the failure when it is dismissed', () => {
    api.generate = () => throwError(() => new Error('down'));
    state.generate();

    state.dismissGenerationFailure();

    expect(state.snapshot.generationFailure).toBeNull();
  });

  it('clears the failure when another indicator is opened', () => {
    api.generate = () => throwError(() => new Error('down'));
    state.generate();

    state.selectIndicator('A.1.1.1');

    expect(state.snapshot.generationFailure).toBeNull();
  });

  it('does nothing when no indicator can be resolved', () => {
    const requested: string[] = [];
    api.generate = (_projectId: string, indicatorId: string) => {
      requested.push(indicatorId);
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.generate('Z.9.9.9');

    expect(requested).toEqual([]);
    expect(state.snapshot.activeIndicator?.status).toBe('empty');
    expect(latest(state.viewToken$)).toBe('empty');
  });

  describe('when another indicator becomes active during generation', () => {
    const TWO: readonly IndicatorListItemDto[] = [
      ...LIST,
      { id: 'ind-other', code: 'A.1.1.2', title: 'Other', position: 2, status: 'empty' },
    ];
    const OTHER_DETAIL: IndicatorDetail = {
      ...detailWith('empty', { sections: [] }),
      indicator: { ...INDICATOR, id: 'ind-other', code: 'A.1.1.2', title: 'Other' },
    };

    function startGenerationThenOpenOther(pending: Subject<IndicatorDetail>): void {
      api.getProjectIndicators = () => of(TWO);
      api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
        of(indicatorId === 'ind-other' ? OTHER_DETAIL : detailWith('empty', { sections: [] }));
      api.generate = () => pending.asObservable();
      state.loadProjectIndicators('project-1');
      state.selectIndicator('A.1.1.1');
      state.generate();
      state.selectIndicator('A.1.1.2');
    }

    it('does not overwrite the screen with the finished indicator', () => {
      const pending = new Subject<IndicatorDetail>();
      startGenerationThenOpenOther(pending);

      pending.next(detailWith('ready', INDICATOR_A111_CONTENT));
      pending.complete();

      expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');
      expect(state.snapshot.content).toEqual({ sections: [] });
      expect(state.snapshot.versions).toEqual([]);
    });

    it('does not show the failure of the other indicator', () => {
      const pending = new Subject<IndicatorDetail>();
      startGenerationThenOpenOther(pending);

      pending.error(new HttpErrorResponse({ status: 409 }));

      expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');
      expect(state.snapshot.generationFailure).toBeNull();
    });
  });
});

describe('IndicatorStateService edit marks dirty', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () =>
      of({
        ...detailWith('ready', INDICATOR_A111_CONTENT),
        currentVersionId: 'ver-current',
        currentVersionContent: INDICATOR_A111_CONTENT,
      });
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('marks the save status dirty on edit without calling the api', () => {
    expect(latest(state.saveStatus$)).toBe('idle');

    state.applyEdit(INDICATOR_A111_CONTENT);

    expect(latest(state.saveStatus$)).toBe('dirty');
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('returns to the dirty state when editing after a failed save', () => {
    api.saveVersion = () => throwError(() => new Error('offline'));
    state.saveActiveVersion();
    expect(latest(state.saveStatus$)).toBe('error');

    state.applyEdit(INDICATOR_A111_CONTENT);
    expect(latest(state.saveStatus$)).toBe('dirty');
  });
});

describe('IndicatorStateService save active version', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const OLDER_CONTENT: IndicatorContent = {
    sections: [
      {
        id: 'section-content',
        heading: '',
        blocks: [{ id: 'block-content', runs: [{ text: 'Older version text' }] }],
      },
    ],
  };

  function detailWithCurrent(content: IndicatorContent): IndicatorDetail {
    return {
      ...detailWith('ready', content),
      currentVersionId: 'ver-current',
      currentVersionContent: content,
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => of(detailWithCurrent(INDICATOR_A111_CONTENT));
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('overwrites the current version in place when saving it', () => {
    const edited: IndicatorContent = {
      sections: [
        {
          id: 'section-content',
          heading: '',
          blocks: [{ id: 'block-content', runs: [{ text: 'Edited current text' }] }],
        },
      ],
    };
    state.applyEdit(edited);
    const requested: Array<readonly [string, string, string, IndicatorContent]> = [];
    api.saveVersion = (
      projectId: string,
      indicatorId: string,
      versionId: string,
      content: IndicatorContent,
    ) => {
      requested.push([projectId, indicatorId, versionId, content]);
      return of(detailWithCurrent(edited));
    };
    api.createVersion = () => {
      throw new Error('must not create a version');
    };

    state.saveActiveVersion();

    expect(requested).toEqual([['project-1', 'ind-test', 'ver-current', edited]]);
    expect(latest(state.savesAsNewVersion$)).toBe(false);
    expect(latest(state.saveStatus$)).toBe('saved');
  });

  it('saves an edited older version as a new current version without touching the old one', () => {
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: OLDER_CONTENT, sources: [] });
    state.loadVersion('ver-older');
    expect(latest(state.savesAsNewVersion$)).toBe(true);

    const edited: IndicatorContent = {
      sections: [
        {
          id: 'section-content',
          heading: '',
          blocks: [{ id: 'block-content', runs: [{ text: 'Edited older text' }] }],
        },
      ],
    };
    state.applyEdit(edited);

    const created: IndicatorVersion[] = [
      { id: 'ver-new', versionNumber: 3, origin: 'edited', createdAt: '2026-01-03T00:00:00Z' },
    ];
    const requested: Array<readonly [string, string, IndicatorContent]> = [];
    api.createVersion = (projectId: string, indicatorId: string, content: IndicatorContent) => {
      requested.push([projectId, indicatorId, content]);
      return of({
        ...detailWith('ready', edited),
        sources: [],
        versions: created,
        currentVersionId: 'ver-new',
        currentVersionContent: edited,
      });
    };
    api.saveVersion = () => {
      throw new Error('must not overwrite the older version');
    };

    state.saveActiveVersion();

    expect(requested).toEqual([['project-1', 'ind-test', edited]]);
    expect(latest(state.activeVersionId$)).toBe('ver-new');
    expect(state.snapshot.currentVersionId).toBe('ver-new');
    expect(state.snapshot.content).toEqual(edited);
    expect(state.snapshot.versions).toEqual(created);
    expect(state.snapshot.diffSelection).toEqual([]);
    expect(latest(state.savesAsNewVersion$)).toBe(false);
    expect(latest(state.saveStatus$)).toBe('saved');
  });

  it('keeps the older version active and reports an error when creating the version fails', () => {
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: OLDER_CONTENT, sources: [] });
    state.loadVersion('ver-older');
    state.applyEdit(OLDER_CONTENT);
    api.createVersion = () => throwError(() => new Error('offline'));

    state.saveActiveVersion();

    expect(latest(state.saveStatus$)).toBe('error');
    expect(latest(state.activeVersionId$)).toBe('ver-older');
    expect(latest(state.savesAsNewVersion$)).toBe(true);
  });

  it('flushes a pending editor edit before reading the content to save', () => {
    const typed: IndicatorContent = {
      sections: [
        {
          id: 'section-content',
          heading: '',
          blocks: [{ id: 'block-content', runs: [{ text: 'Typed a moment ago' }] }],
        },
      ],
    };
    state.flushRequests$.subscribe(() => state.applyEdit(typed));
    const saved: IndicatorContent[] = [];
    api.saveVersion = (
      _projectId: string,
      _indicatorId: string,
      _versionId: string,
      content: IndicatorContent,
    ) => {
      saved.push(content);
      return of(detailWithCurrent(typed));
    };

    state.saveActiveVersion();

    expect(saved).toEqual([typed]);
  });

  it('stays dirty when an edit arrives while a save is in flight', () => {
    const pending = new Subject<IndicatorDetail>();
    api.saveVersion = () => pending.asObservable();
    state.applyEdit(INDICATOR_A111_CONTENT);

    state.saveActiveVersion();
    expect(latest(state.saveStatus$)).toBe('saving');
    state.markDirty();
    pending.next(detailWithCurrent(INDICATOR_A111_CONTENT));
    pending.complete();

    expect(latest(state.saveStatus$)).toBe('dirty');
  });

  it('sets the save status to error when saving fails', () => {
    api.saveVersion = () => throwError(() => new Error('offline'));

    state.saveActiveVersion();

    expect(latest(state.saveStatus$)).toBe('error');
  });

  it('is a no-op when there is no active version', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    const freshApi = TestBed.inject(IndicatorApiService);
    const freshState = TestBed.inject(IndicatorStateService);

    let called = false;
    freshApi.saveVersion = () => {
      called = true;
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    freshState.saveActiveVersion();

    expect(called).toBe(false);
  });
});

describe('IndicatorStateService project loading', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
  });

  it('loads a project tree and resolves a code to its backend id for detail', () => {
    const requested: Array<readonly [string, string]> = [];
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = (projectId: string, id: string) => {
      requested.push([projectId, id]);
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.loadProjectIndicators('project-1');
    expect(state.snapshot.tree.length).toBe(1);

    state.selectIndicator('A.1.1.1');
    expect(requested).toEqual([['project-1', 'ind-test']]);
    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.1');
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('ignores selection of an unknown code', () => {
    let calls = 0;
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => {
      calls += 1;
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.loadProjectIndicators('project-1');
    state.selectIndicator('Z.9.9.9');
    expect(calls).toBe(0);
  });
});

describe('IndicatorStateService version loading', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const OLDER_CONTENT: IndicatorContent = {
    sections: [
      {
        id: 'section-content',
        heading: '',
        blocks: [{ id: 'block-content', runs: [{ text: 'Older version text' }] }],
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () => of(detailWith('ready', INDICATOR_A111_CONTENT));
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('loads a version by id, swapping content and recording the active version', () => {
    const requested: Array<readonly [string, string, string]> = [];
    api.getVersion = (projectId: string, indicatorId: string, versionId: string) => {
      requested.push([projectId, indicatorId, versionId]);
      return of({ versionId, content: OLDER_CONTENT, sources: [] });
    };

    state.loadVersion('ver-older');

    expect(requested).toEqual([['project-1', 'ind-test', 'ver-older']]);
    expect(state.snapshot.content).toEqual(OLDER_CONTENT);
    expect(latest(state.activeVersionId$)).toBe('ver-older');
  });

  it('clears the active version when a fresh indicator detail loads', () => {
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: OLDER_CONTENT, sources: [] });
    state.loadVersion('ver-older');
    expect(latest(state.activeVersionId$)).toBe('ver-older');

    state.selectIndicator('A.1.1.1');
    expect(latest(state.activeVersionId$)).toBeNull();
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('skips the request when the requested version is already loaded', () => {
    let calls = 0;
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) => {
      calls += 1;
      return of({ versionId, content: OLDER_CONTENT, sources: [] });
    };

    state.loadVersion('ver-older');
    expect(calls).toBe(1);

    state.loadVersion('ver-older');
    expect(calls).toBe(1);

    state.loadVersion('ver-newer');
    expect(calls).toBe(2);
  });

  it('skips the request for the current version already in memory after detail load', () => {
    let calls = 0;
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) => {
      calls += 1;
      return of({ versionId, content: OLDER_CONTENT, sources: [] });
    };
    api.getIndicatorDetail = () =>
      of({
        ...detailWith('ready', INDICATOR_A111_CONTENT),
        currentVersionId: 'ver-current',
        currentVersionContent: INDICATOR_A111_CONTENT,
      });
    state.selectIndicator('A.1.1.1');

    state.loadVersion('ver-current');

    expect(calls).toBe(0);
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
  });

  it('restores the cached current version without a request after viewing an older one', () => {
    let calls = 0;
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) => {
      calls += 1;
      return of({ versionId, content: OLDER_CONTENT, sources: [] });
    };
    api.getIndicatorDetail = () =>
      of({
        ...detailWith('ready', INDICATOR_A111_CONTENT),
        currentVersionId: 'ver-current',
        currentVersionContent: INDICATOR_A111_CONTENT,
      });
    state.selectIndicator('A.1.1.1');

    state.loadVersion('ver-older');
    expect(calls).toBe(1);
    expect(state.snapshot.content).toEqual(OLDER_CONTENT);

    state.loadVersion('ver-current');
    expect(calls).toBe(1);
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
    expect(latest(state.activeVersionId$)).toBe('ver-current');
  });

  it('shows the sources of the viewed version and restores the current ones afterwards', () => {
    const sourceOf = (title: string): IndicatorSource => ({
      ref: 1,
      documentTitle: title,
      sourceType: 'upload',
      provenance: 'Uploaded PDF',
      documentId: `doc-${title}`,
    });
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: OLDER_CONTENT, sources: [sourceOf('Older')] });
    api.getIndicatorDetail = () =>
      of({
        ...detailWith('ready', INDICATOR_A111_CONTENT),
        sources: [sourceOf('Current')],
        currentVersionId: 'ver-current',
        currentVersionContent: INDICATOR_A111_CONTENT,
      });
    state.selectIndicator('A.1.1.1');
    expect(state.snapshot.sources.map((source) => source.documentTitle)).toEqual(['Current']);

    state.selectSource(1);
    state.loadVersion('ver-older');
    expect(state.snapshot.sources.map((source) => source.documentTitle)).toEqual(['Older']);
    expect(state.snapshot.selectedSourceId).toBeNull();

    state.loadVersion('ver-current');
    expect(state.snapshot.sources.map((source) => source.documentTitle)).toEqual(['Current']);
  });

  it('is a no-op when there is no active indicator', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    const freshApi = TestBed.inject(IndicatorApiService);
    const freshState = TestBed.inject(IndicatorStateService);

    let called = false;
    freshApi.getVersion = () => {
      called = true;
      return of({ versionId: 'x', content: { sections: [] }, sources: [] });
    };

    freshState.loadVersion('x');

    expect(called).toBe(false);
    expect(latest(freshState.activeVersionId$)).toBeNull();
  });
});

describe('IndicatorStateService recovery after failed generation', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const RECOVERED_CONTENT: IndicatorContent = {
    sections: [
      {
        id: 'section-content',
        heading: '',
        blocks: [{ id: 'block-content', runs: [{ text: 'Recovered version text' }] }],
      },
    ],
  };

  function failedDetailWithContent(content: IndicatorContent): IndicatorDetail {
    return {
      ...detailWith('failed', content),
      currentVersionId: 'ver-recovered',
      currentVersionContent: content,
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
  });

  it('renders the latest version as a draft when the indicator status is failed', () => {
    api.getIndicatorDetail = () => of(failedDetailWithContent(RECOVERED_CONTENT));
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');

    expect(latest(state.viewToken$)).toBe('draft');
    expect(state.snapshot.content).toEqual(RECOVERED_CONTENT);
  });

  it('shows the empty view for a failed indicator that has no version content', () => {
    api.getIndicatorDetail = () => of(detailWith('failed', { sections: [] }));
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');

    expect(latest(state.viewToken$)).toBe('empty');
  });

  it('renders a selected version as a draft even when the indicator status is failed', () => {
    api.getIndicatorDetail = () => of(detailWith('failed', { sections: [] }));
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: RECOVERED_CONTENT, sources: [] });
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    expect(latest(state.viewToken$)).toBe('empty');

    state.loadVersion('ver-older');

    expect(latest(state.viewToken$)).toBe('draft');
    expect(state.snapshot.content).toEqual(RECOVERED_CONTENT);
  });
});

describe('IndicatorStateService project scoping', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const VERSIONS: readonly IndicatorVersion[] = [
    { id: 'ver-1', versionNumber: 1, origin: 'generated', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'ver-2', versionNumber: 2, origin: 'edited', createdAt: '2026-01-02T00:00:00Z' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(LIST);
    api.getIndicatorDetail = () =>
      of({ ...detailWith('ready', INDICATOR_A111_CONTENT), versions: VERSIONS });
  });

  it('fetches both diff versions under the loaded project', () => {
    const requested: Array<readonly [string, string, string]> = [];
    api.getVersion = (projectId: string, indicatorId: string, versionId: string) => {
      requested.push([projectId, indicatorId, versionId]);
      return of({ versionId, content: INDICATOR_A111_CONTENT, sources: [] });
    };
    state.loadProjectIndicators('project-9');
    state.selectIndicator('A.1.1.1');
    state.diff$.subscribe();

    state.toggleDiffVersion('ver-1');
    state.toggleDiffVersion('ver-2');

    expect(requested).toEqual([
      ['project-9', 'ind-test', 'ver-1'],
      ['project-9', 'ind-test', 'ver-2'],
    ]);
  });

  it('makes no detail request before a project is loaded', () => {
    let calls = 0;
    api.getIndicatorDetail = () => {
      calls += 1;
      return of(detailWith('ready', INDICATOR_A111_CONTENT));
    };

    state.selectIndicator('A.1.1.1');

    expect(calls).toBe(0);
  });
});

describe('IndicatorStateService empty project', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
  });

  it('is not reported empty before the list has loaded', () => {
    expect(state.snapshot.treeLoaded).toBe(false);
    expect(latest(state.projectEmpty$)).toBe(false);
  });

  it('is reported empty once the list loads with no indicators', () => {
    api.getProjectIndicators = () => of([]);

    state.loadProjectIndicators('project-empty');

    expect(state.snapshot.treeLoaded).toBe(true);
    expect(state.snapshot.tree).toEqual([]);
    expect(latest(state.projectEmpty$)).toBe(true);
  });

  it('is not reported empty when the list has indicators', () => {
    api.getProjectIndicators = () => of(LIST);

    state.loadProjectIndicators('project-1');

    expect(state.snapshot.treeLoaded).toBe(true);
    expect(latest(state.projectEmpty$)).toBe(false);
  });
});

describe('IndicatorStateService load failures and races', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;

  const TWO: readonly IndicatorListItemDto[] = [
    ...LIST,
    { id: 'ind-other', code: 'A.1.1.2', title: 'Other', position: 2, status: 'empty' },
  ];
  const OTHER_DETAIL: IndicatorDetail = {
    ...detailWith('empty', { sections: [] }),
    indicator: { ...INDICATOR, id: 'ind-other', code: 'A.1.1.2', title: 'Other' },
  };
  const OLDER_CONTENT: IndicatorContent = {
    sections: [
      {
        id: 'section-content',
        heading: '',
        blocks: [{ id: 'block-content', runs: [{ text: 'Older version text' }] }],
      },
    ],
  };

  function detailFor(indicatorId: string): IndicatorDetail {
    return indicatorId === 'ind-other'
      ? OTHER_DETAIL
      : {
          ...detailWith('ready', INDICATOR_A111_CONTENT),
          currentVersionId: 'ver-current',
          currentVersionContent: INDICATOR_A111_CONTENT,
        };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), IndicatorStateService],
    });
    api = TestBed.inject(IndicatorApiService);
    state = TestBed.inject(IndicatorStateService);
    api.getProjectIndicators = () => of(TWO);
    api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
      of(detailFor(indicatorId));
  });

  it('records an unknown tree failure and offers a retry that loads the tree', () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.loadProjectIndicators('project-1');

    expect(state.snapshot.treeLoaded).toBe(false);
    expect(state.snapshot.loadFailure).toEqual({ target: 'tree', kind: 'unknown' });
    expect(latest(state.treeLoading$)).toBe(false);

    api.getProjectIndicators = () => of(TWO);
    state.retryLoad();

    expect(state.snapshot.loadFailure).toBeNull();
    expect(state.snapshot.treeLoaded).toBe(true);
    expect(state.snapshot.tree.length).toBe(1);
  });

  it('reports a missing or forbidden project as notFound', () => {
    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    state.loadProjectIndicators('project-1');
    expect(state.snapshot.loadFailure).toEqual({ target: 'tree', kind: 'notFound' });

    api.getProjectIndicators = () => throwError(() => new HttpErrorResponse({ status: 403 }));
    state.loadProjectIndicators('project-1');
    expect(state.snapshot.loadFailure).toEqual({ target: 'tree', kind: 'notFound' });
  });

  it('reports the tree as loading until the list resolves', () => {
    const pending = new Subject<readonly IndicatorListItemDto[]>();
    api.getProjectIndicators = () => pending.asObservable();
    state.loadProjectIndicators('project-1');
    expect(latest(state.treeLoading$)).toBe(true);

    pending.next(TWO);
    expect(latest(state.treeLoading$)).toBe(false);
  });

  it('keeps the current indicator and records a failure when opening another one fails', () => {
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    api.getIndicatorDetail = () => throwError(() => new HttpErrorResponse({ status: 500 }));

    state.selectIndicator('A.1.1.2');

    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.1');
    expect(state.snapshot.loadFailure).toEqual({
      target: 'indicator',
      kind: 'unknown',
      code: 'A.1.1.2',
    });
    expect(state.snapshot.indicatorLoading).toBe(false);
    expect(latest(state.saveStatus$)).toBe('idle');

    api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
      of(detailFor(indicatorId));
    state.retryLoad();

    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');
    expect(state.snapshot.loadFailure).toBeNull();
  });

  it('does not report a failed version load as a save error', () => {
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    api.getVersion = () => throwError(() => new HttpErrorResponse({ status: 500 }));

    state.loadVersion('ver-older');

    expect(latest(state.saveStatus$)).toBe('idle');
    expect(state.snapshot.loadFailure).toEqual({
      target: 'version',
      kind: 'unknown',
      versionId: 'ver-older',
    });
    expect(state.snapshot.content).toEqual(INDICATOR_A111_CONTENT);
    expect(state.snapshot.activeVersionId).toBe('ver-current');

    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: OLDER_CONTENT, sources: [] });
    state.retryLoad();

    expect(state.snapshot.content).toEqual(OLDER_CONTENT);
    expect(state.snapshot.loadFailure).toBeNull();
  });

  it('retries nothing when there is no failure', () => {
    let calls = 0;
    api.getProjectIndicators = () => {
      calls += 1;
      return of(TWO);
    };

    state.retryLoad();

    expect(calls).toBe(0);
  });

  it('applies only the latest indicator selection when responses arrive out of order', () => {
    state.loadProjectIndicators('project-1');
    const first = new Subject<IndicatorDetail>();
    api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
      indicatorId === 'ind-test' ? first.asObservable() : of(detailFor(indicatorId));

    state.selectIndicator('A.1.1.1');
    state.selectIndicator('A.1.1.2');
    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');

    first.next(detailFor('ind-test'));
    first.complete();

    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');
  });

  it('drops a pending version response once another indicator is opened', () => {
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    const pending = new Subject<{
      versionId: string;
      content: IndicatorContent;
      sources: IndicatorSource[];
    }>();
    api.getVersion = () => pending.asObservable();

    state.loadVersion('ver-older');
    state.selectIndicator('A.1.1.2');
    pending.next({ versionId: 'ver-older', content: OLDER_CONTENT, sources: [] });
    pending.complete();

    expect(state.snapshot.activeIndicator?.code).toBe('A.1.1.2');
    expect(state.snapshot.content).toEqual({ sections: [] });
    expect(state.snapshot.activeVersionId).toBeNull();
  });

  it('clears a failure when another load starts', () => {
    state.loadProjectIndicators('project-1');
    api.getIndicatorDetail = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    state.selectIndicator('A.1.1.1');
    expect(state.snapshot.loadFailure).not.toBeNull();

    api.getIndicatorDetail = (_projectId: string, indicatorId: string) =>
      of(detailFor(indicatorId));
    state.selectIndicator('A.1.1.2');

    expect(state.snapshot.loadFailure).toBeNull();
  });

  it('keeps the diff stream alive when a version cannot be fetched', () => {
    const versions: readonly IndicatorVersion[] = [
      { id: 'ver-1', versionNumber: 1, origin: 'generated', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'ver-2', versionNumber: 2, origin: 'edited', createdAt: '2026-01-02T00:00:00Z' },
    ];
    api.getIndicatorDetail = () => of({ ...detailFor('ind-test'), versions });
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    api.getVersion = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    const seen: unknown[] = [];
    state.diff$.subscribe((diff) => seen.push(diff));

    state.toggleDiffVersion('ver-1');
    state.toggleDiffVersion('ver-2');
    expect(seen[seen.length - 1]).toBeNull();

    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: INDICATOR_A111_CONTENT, sources: [] });
    state.clearDiffVersions();
    state.toggleDiffVersion('ver-1');
    state.toggleDiffVersion('ver-2');

    expect(seen[seen.length - 1]).not.toBeNull();
  });
});
