import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfirmDialogData } from '../../models/confirm-dialog.model';
import { ConfirmDialog } from './confirm-dialog';

const DATA: ConfirmDialogData = {
  title: 'Delete this document?',
  message: '"Carta" will be removed.',
  confirmLabel: 'Delete',
};

describe('ConfirmDialog', () => {
  let close: ReturnType<typeof vi.fn>;
  let fixture: ReturnType<typeof TestBed.createComponent<ConfirmDialog>>;

  beforeEach(() => {
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ConfirmDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: DATA },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    fixture = TestBed.createComponent(ConfirmDialog);
    fixture.detectChanges();
  });

  function button(label: string): HTMLButtonElement {
    const found = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((candidate) => (candidate.textContent ?? '').trim() === label);
    if (found === undefined) {
      throw new Error(`No ${label} button`);
    }
    return found;
  }

  it('shows the title, the message and the confirm label', () => {
    const content = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

    expect(content).toContain('Delete this document?');
    expect(content).toContain('"Carta" will be removed.');
    expect(button('Delete')).toBeDefined();
  });

  it('closes with true when confirmed', () => {
    button('Delete').click();

    expect(close).toHaveBeenCalledWith(true);
  });

  it('closes with false when cancelled', () => {
    button('Cancel').click();

    expect(close).toHaveBeenCalledWith(false);
  });
});
