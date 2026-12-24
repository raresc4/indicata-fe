import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';

export interface ConfirmsLeaving {
  confirmLeave(): Observable<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<ConfirmsLeaving> = (component) =>
  component.confirmLeave();
