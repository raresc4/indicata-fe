import { Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

export interface ControlSnapshot {
  readonly touched: boolean;
  readonly invalid: boolean;
  readonly errors: ValidationErrors | null;
}

const EMPTY_SNAPSHOT: ControlSnapshot = { touched: false, invalid: false, errors: null };

function read(control: AbstractControl): ControlSnapshot {
  return { touched: control.touched, invalid: control.invalid, errors: control.errors };
}

export function controlSnapshot(control: Signal<AbstractControl>): Signal<ControlSnapshot> {
  return toSignal(
    toObservable(control).pipe(
      switchMap((current) =>
        current.events.pipe(
          startWith(null),
          map(() => read(current)),
        ),
      ),
    ),
    { initialValue: EMPTY_SNAPSHOT },
  );
}
