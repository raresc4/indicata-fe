import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { NEVER, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenerationBatchApiService } from '../../services/generation-batch-api.service';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { INDICATOR_A111_CONTENT } from '../../mocks/indicator-a111.mock';
import { INDICATOR_A111_DETAIL, stubIndicatorApi } from '../../mocks/indicator-api.stub';
import { IndicatorApiService } from '../../services/indicator-api.service';
import { IndicatorEditorToolbar } from './indicator-editor-toolbar';

describe('IndicatorEditorToolbar', () => {
  let state: IndicatorStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditorToolbar],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    const api = TestBed.inject(IndicatorApiService);
    stubIndicatorApi(api);
    state = TestBed.inject(IndicatorStateService);
  });

  function create(): ReturnType<typeof TestBed.createComponent<IndicatorEditorToolbar>> {
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.componentRef.setInput('viewToken', 'draft');
    fixture.detectChanges();
    return fixture;
  }

  it('renders the active code and a status badge from the view token', () => {
    const fixture = create();
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('A.1.1.1');
    expect(text).toContain('AI Draft');
  });

  it('renders the current version label when an active version is loaded', () => {
    const api = TestBed.inject(IndicatorApiService);
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: { sections: [] }, sources: [] });
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    state.loadVersion('ver-a111-v3');

    const fixture = create();
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('v3');
  });

  it('shows a Failed badge for a failed indicator and no Mark as reviewed button', () => {
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.componentRef.setInput('viewToken', 'empty');
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Failed');
    expect(text).not.toContain('Mark as reviewed');
  });

  it('wraps its actions instead of overflowing on narrow panes', () => {
    const fixture = create();

    expect((fixture.nativeElement as HTMLElement).classList.contains('flex-wrap')).toBe(true);
  });

  it('does not render a Regenerate button', () => {
    const fixture = create();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    expect(buttons.some((b) => (b.textContent ?? '').trim().startsWith('Regenerate'))).toBe(false);
  });

  it('emits save and enables the Save button once an active version is loaded', () => {
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');

    const fixture = create();
    let emitted = false;
    fixture.componentInstance.save.subscribe(() => {
      emitted = true;
    });

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const saveButton = buttons.find((b) => (b.textContent ?? '').trim() === 'Save');

    expect(saveButton).toBeDefined();
    expect(saveButton?.disabled).toBe(false);

    saveButton?.click();
    expect(emitted).toBe(true);
  });

  it('disables the Save button when no active version is loaded', () => {
    const fixture = create();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const saveButton = buttons.find((b) => (b.textContent ?? '').trim() === 'Save');

    expect(saveButton?.disabled).toBe(true);
  });

  it('shows an unsaved indicator after an edit and a saved indicator after saving', () => {
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');

    const api = TestBed.inject(IndicatorApiService);
    api.saveVersion = () => of(INDICATOR_A111_DETAIL);

    const fixture = create();
    state.applyEdit(INDICATOR_A111_CONTENT);
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ')).toContain(
      'Unsaved changes',
    );

    state.saveActiveVersion();
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ')).toContain('Saved');
  });

  it('labels the Save button "Save as new version" while viewing an older version', () => {
    const api = TestBed.inject(IndicatorApiService);
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: { sections: [] }, sources: [] });
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    const fixture = create();
    const labels = (): string[] =>
      Array.from(fixture.nativeElement.querySelectorAll('button')).map((b) =>
        ((b as HTMLButtonElement).textContent ?? '').trim(),
      );
    expect(labels()).toContain('Save');

    state.loadVersion('ver-older');
    fixture.detectChanges();

    expect(labels()).toContain('Save as new version');
    expect(labels()).not.toContain('Save');
  });

  it('disables Generate while the indicator is generating', () => {
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.componentRef.setInput('viewToken', 'generating');
    fixture.detectChanges();
    const generate = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => (b.textContent ?? '').trim() === 'Generate');

    expect(generate?.disabled).toBe(true);
  });

  it('keeps Generate enabled when the indicator is not generating', () => {
    const fixture = create();
    const generate = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => (b.textContent ?? '').trim() === 'Generate');

    expect(generate?.disabled).toBe(false);
  });
});

describe('IndicatorEditorToolbar generate with unsaved changes', () => {
  let state: IndicatorStateService;
  const open = vi.fn();

  beforeEach(() => {
    open.mockReset();
    TestBed.configureTestingModule({
      imports: [IndicatorEditorToolbar],
      providers: [
        provideHttpClient(),
        IndicatorStateService,
        UnsavedChangesGuard,
        { provide: MatDialog, useValue: { open } },
      ],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    state = TestBed.inject(IndicatorStateService);
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  function generateButton(
    fixture: ReturnType<typeof TestBed.createComponent<IndicatorEditorToolbar>>,
  ): HTMLButtonElement {
    return (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => (b.textContent ?? '').trim() === 'Generate') as HTMLButtonElement;
  }

  it('generates without a prompt when nothing is unsaved', () => {
    const generate = vi.spyOn(state, 'generate');
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.detectChanges();

    generateButton(fixture).click();

    expect(open).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('does not generate when the prompt about unsaved edits is cancelled', () => {
    const generate = vi.spyOn(state, 'generate');
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.detectChanges();
    state.markDirty();
    open.mockReturnValue({ afterClosed: () => of('cancel') });

    generateButton(fixture).click();

    expect(open).toHaveBeenCalledTimes(1);
    expect(generate).not.toHaveBeenCalled();
  });

  it('generates after the unsaved edits are discarded', () => {
    const generate = vi.spyOn(state, 'generate');
    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.detectChanges();
    state.markDirty();
    open.mockReturnValue({ afterClosed: () => of('discard') });

    generateButton(fixture).click();

    expect(generate).toHaveBeenCalledTimes(1);
  });
});

describe('IndicatorEditorToolbar with a running batch', () => {
  it('disables Generate while the open indicator is waiting in the batch', () => {
    TestBed.configureTestingModule({
      imports: [IndicatorEditorToolbar],
      providers: [provideHttpClient(), IndicatorStateService, UnsavedChangesGuard],
    });
    stubIndicatorApi(TestBed.inject(IndicatorApiService));
    const batchApi = TestBed.inject(GenerationBatchApiService);
    batchApi.get = () => of(null);
    batchApi.start = () =>
      of({
        batchId: 'batch-1',
        active: true,
        total: 1,
        queued: 1,
        running: 0,
        succeeded: 0,
        failed: 0,
        items: [{ indicatorId: 'id', code: 'A.1.1.1', status: 'queued', error: null }],
      });
    batchApi.watch = () => NEVER;
    const state = TestBed.inject(IndicatorStateService);
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
    state.generateAllEmpty();

    const fixture = TestBed.createComponent(IndicatorEditorToolbar);
    fixture.componentRef.setInput('code', 'A.1.1.1');
    fixture.detectChanges();
    const generate = (
      Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
    ).find((b) => (b.textContent ?? '').trim() === 'Generate');

    expect(generate?.disabled).toBe(true);
  });
});
