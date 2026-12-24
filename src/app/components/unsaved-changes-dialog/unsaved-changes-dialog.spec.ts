import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UnsavedChangesDialogData } from '../../models/unsaved-changes-dialog.model';
import { UnsavedChangesDialog } from './unsaved-changes-dialog';

describe('UnsavedChangesDialog', () => {
  let close: ReturnType<typeof vi.fn>;
  let fixture: ReturnType<typeof TestBed.createComponent<UnsavedChangesDialog>>;

  function create(data: UnsavedChangesDialogData): void {
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [UnsavedChangesDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    fixture = TestBed.createComponent(UnsavedChangesDialog);
    fixture.detectChanges();
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((candidate) => (candidate.textContent ?? '').trim() === label);
    if (found === undefined) {
      throw new Error(`No ${label} button`);
    }
    return found;
  }

  beforeEach(() => {
    create({ saveLabel: 'Save' });
  });

  it('explains the situation and offers cancel, discard and save', () => {
    const content = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

    expect(content).toContain('Unsaved changes');
    expect(content).toContain("haven't been saved");
    expect(button('Cancel')).toBeDefined();
    expect(button('Discard changes')).toBeDefined();
    expect(button('Save')).toBeDefined();
  });

  it('closes with the chosen action', () => {
    button('Save').click();
    button('Discard changes').click();
    button('Cancel').click();

    expect(close.mock.calls.map((call) => call[0])).toEqual(['save', 'discard', 'cancel']);
  });

  it('shows the save label it is given', () => {
    TestBed.resetTestingModule();
    create({ saveLabel: 'Save as new version' });

    expect(button('Save as new version')).toBeDefined();
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
