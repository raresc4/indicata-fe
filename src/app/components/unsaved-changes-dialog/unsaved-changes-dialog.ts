import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

import { UnsavedChangesDialogData } from '../../models/unsaved-changes-dialog.model';

@Component({
  selector: 'app-unsaved-changes-dialog',
  imports: [MatDialogModule],
  templateUrl: './unsaved-changes-dialog.html',
})
export class UnsavedChangesDialog {
  protected readonly data = inject<UnsavedChangesDialogData>(MAT_DIALOG_DATA);
}
