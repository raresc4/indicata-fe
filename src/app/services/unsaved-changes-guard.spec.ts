import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { INDICATOR_A111_CONTENT } from '../mocks/indicator-a111.mock';
import { INDICATOR_A111_DETAIL, stubIndicatorApi } from '../mocks/indicator-api.stub';
import { UnsavedChangesChoice } from '../models/unsaved-changes-dialog.model';
import { IndicatorApiService } from './indicator-api.service';
import { IndicatorStateService } from './indicator-state.service';
import { UnsavedChangesGuard } from './unsaved-changes-guard';

describe('UnsavedChangesGuard', () => {
  let state: IndicatorStateService;
  let api: IndicatorApiService;
  let guard: UnsavedChangesGuard;
  let open: ReturnType<typeof vi.fn>;

  function answerWith(choice: UnsavedChangesChoice | undefined): void {
    open.mockReturnValue({
      afterClosed: (): Observable<UnsavedChangesChoice | undefined> => of(choice),
    });
  }

  beforeEach(() => {
    open = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        IndicatorStateService,
        UnsavedChangesGuard,
        { provide: MatDialog, useValue: { open } },
      ],
    });
    api = TestBed.inject(IndicatorApiService);
    stubIndicatorApi(api);
    state = TestBed.inject(IndicatorStateService);
    guard = TestBed.inject(UnsavedChangesGuard);
    state.loadProjectIndicators('project-1');
    state.selectIndicator('A.1.1.1');
  });

  it('runs the action immediately without a dialog when nothing is unsaved', () => {
    const action = vi.fn();

    guard.run(action);

    expect(action).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    expect(guard.hasUnsavedChanges).toBe(false);
  });

  it('treats dirty, saving and error states as unsaved', () => {
    state.markDirty();
    expect(guard.hasUnsavedChanges).toBe(true);

    state.setSaveStatus('saving');
    expect(guard.hasUnsavedChanges).toBe(true);

    state.setSaveStatus('error');
    expect(guard.hasUnsavedChanges).toBe(true);

    state.setSaveStatus('saved');
    expect(guard.hasUnsavedChanges).toBe(false);
  });

  it('asks first and does nothing when the dialog is cancelled', () => {
    state.markDirty();
    answerWith('cancel');
    const action = vi.fn();

    guard.run(action);

    expect(open).toHaveBeenCalledTimes(1);
    expect(action).not.toHaveBeenCalled();
    expect(state.snapshot.saveStatus).toBe('dirty');
  });

  it('does nothing when the dialog is dismissed without a choice', () => {
    state.markDirty();
    answerWith(undefined);
    const action = vi.fn();

    guard.run(action);

    expect(action).not.toHaveBeenCalled();
  });

  it('runs the action without saving when the changes are discarded', () => {
    state.markDirty();
    answerWith('discard');
    const saved = vi.fn();
    api.saveVersion = (...args) => {
      saved(...args);
      return of(INDICATOR_A111_DETAIL);
    };
    const action = vi.fn();

    guard.run(action);

    expect(action).toHaveBeenCalledTimes(1);
    expect(saved).not.toHaveBeenCalled();
  });

  it('saves first and then runs the action when the user chooses Save', () => {
    state.applyEdit(INDICATOR_A111_CONTENT);
    answerWith('save');
    const saved = vi.fn();
    api.saveVersion = (...args) => {
      saved(...args);
      return of(INDICATOR_A111_DETAIL);
    };
    const action = vi.fn();

    guard.run(action);

    expect(saved).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
    expect(state.snapshot.saveStatus).toBe('saved');
  });

  it('keeps the user where they are when saving fails', () => {
    state.applyEdit(INDICATOR_A111_CONTENT);
    answerWith('save');
    api.saveVersion = () => throwError(() => new Error('offline'));
    const action = vi.fn();

    guard.run(action);

    expect(action).not.toHaveBeenCalled();
    expect(state.snapshot.saveStatus).toBe('error');
  });

  it('offers to save as a new version while an older version is open', () => {
    api.getVersion = (_projectId: string, _indicatorId: string, versionId: string) =>
      of({ versionId, content: INDICATOR_A111_CONTENT, sources: [] });
    state.loadVersion('ver-older');
    state.markDirty();
    answerWith('cancel');

    guard.run(vi.fn());

    expect(open.mock.calls[0][1]).toEqual({ data: { saveLabel: 'Save as new version' } });
  });

  it('offers a plain Save on the current version', () => {
    state.markDirty();
    answerWith('cancel');

    guard.run(vi.fn());

    expect(open.mock.calls[0][1]).toEqual({ data: { saveLabel: 'Save' } });
  });

  it('answers a route leave with true when clean and with the dialog result otherwise', () => {
    let clean: boolean | undefined;
    guard.confirmProceed().subscribe((value) => (clean = value));
    expect(clean).toBe(true);

    state.markDirty();
    answerWith('cancel');
    let dirty: boolean | undefined;
    guard.confirmProceed().subscribe((value) => (dirty = value));
    expect(dirty).toBe(false);
  });
});
