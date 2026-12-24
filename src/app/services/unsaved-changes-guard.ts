import { DestroyRef, Service, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Observable, of } from 'rxjs';
import { filter, map, switchMap, take } from 'rxjs/operators';

import {
  UnsavedChangesChoice,
  UnsavedChangesDialogData,
} from '../models/unsaved-changes-dialog.model';
import { UnsavedChangesDialog } from '../components/unsaved-changes-dialog/unsaved-changes-dialog';
import { IndicatorStateService } from './indicator-state.service';

@Service({ autoProvided: false })
export class UnsavedChangesGuard {
  private readonly state = inject(IndicatorStateService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  get hasUnsavedChanges(): boolean {
    const status = this.state.snapshot.saveStatus;
    return status === 'dirty' || status === 'saving' || status === 'error';
  }

  run(action: () => void): void {
    this.confirmProceed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((proceed) => {
        if (proceed) {
          action();
        }
      });
  }

  confirmProceed(): Observable<boolean> {
    if (!this.hasUnsavedChanges) {
      return of(true);
    }
    const snapshot = this.state.snapshot;
    const savesAsNewVersion =
      snapshot.activeVersionId !== null &&
      snapshot.currentVersionId !== null &&
      snapshot.activeVersionId !== snapshot.currentVersionId;
    const data: UnsavedChangesDialogData = {
      saveLabel: savesAsNewVersion ? 'Save as new version' : 'Save',
    };
    return this.dialog
      .open<UnsavedChangesDialog, UnsavedChangesDialogData, UnsavedChangesChoice>(
        UnsavedChangesDialog,
        { data },
      )
      .afterClosed()
      .pipe(switchMap((choice) => this.resolve(choice)));
  }

  private resolve(choice: UnsavedChangesChoice | undefined): Observable<boolean> {
    switch (choice) {
      case 'discard':
        return of(true);
      case 'save':
        return this.saveAndWait();
      default:
        return of(false);
    }
  }

  private saveAndWait(): Observable<boolean> {
    this.state.saveActiveVersion();
    const status = this.state.snapshot.saveStatus;
    if (status === 'dirty' || status === 'idle') {
      return of(false);
    }
    return this.state.saveStatus$.pipe(
      filter((value) => value === 'saved' || value === 'error' || value === 'dirty'),
      take(1),
      map((value) => value === 'saved'),
    );
  }
}
