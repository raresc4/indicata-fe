import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmsLeaving, unsavedChangesGuard } from './unsaved-changes.guard';

function runGuard(component: ConfirmsLeaving): Observable<boolean> {
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;
  const result = TestBed.runInInjectionContext(() =>
    unsavedChangesGuard(component, route, state, state),
  );
  return result as Observable<boolean>;
}

describe('unsavedChangesGuard', () => {
  it('lets the route deactivate when the page confirms', () => {
    let allowed: boolean | undefined;

    runGuard({ confirmLeave: () => of(true) }).subscribe((value) => (allowed = value));

    expect(allowed).toBe(true);
  });

  it('blocks the route when the page does not confirm', () => {
    let allowed: boolean | undefined;

    runGuard({ confirmLeave: () => of(false) }).subscribe((value) => (allowed = value));

    expect(allowed).toBe(false);
  });

  it('asks the page exactly once per navigation', () => {
    const confirmLeave = vi.fn(() => of(true));

    runGuard({ confirmLeave }).subscribe();

    expect(confirmLeave).toHaveBeenCalledTimes(1);
  });
});
