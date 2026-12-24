import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { LoadFailure } from '../../models/indicator-screen-state.model';
import { LoadFailureAlert } from './load-failure-alert';

function create(
  failure: LoadFailure,
): ReturnType<typeof TestBed.createComponent<LoadFailureAlert>> {
  TestBed.configureTestingModule({ imports: [LoadFailureAlert] });
  const fixture = TestBed.createComponent(LoadFailureAlert);
  fixture.componentRef.setInput('failure', failure);
  fixture.detectChanges();
  return fixture;
}

describe('LoadFailureAlert', () => {
  it('describes each failure target', () => {
    const cases: ReadonlyArray<readonly [LoadFailure, string]> = [
      [{ target: 'tree', kind: 'unknown' }, "Couldn't load the indicators."],
      [{ target: 'tree', kind: 'notFound' }, "This project isn't available."],
      [{ target: 'indicator', kind: 'unknown', code: 'A.1.1.1' }, "Couldn't load this indicator."],
      [{ target: 'version', kind: 'unknown', versionId: 'v' }, "Couldn't load this version."],
    ];
    for (const [failure, message] of cases) {
      TestBed.resetTestingModule();
      const fixture = create(failure);
      expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(message);
    }
  });

  it('emits retry from the Retry button for an unknown failure', () => {
    const fixture = create({ target: 'tree', kind: 'unknown' });
    const retried = vi.fn();
    fixture.componentInstance.retry.subscribe(retried);

    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();

    expect(retried).toHaveBeenCalledTimes(1);
  });

  it('offers no Retry button when the resource is not found', () => {
    const fixture = create({ target: 'tree', kind: 'notFound' });
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('has no detectable accessibility violations', async () => {
    const fixture = create({ target: 'tree', kind: 'unknown' });
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
