import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AuthAltSignIn } from './auth-alt-sign-in';

describe('AuthAltSignIn', () => {
  it('renders the eduID button as a non-submitting button', async () => {
    const fixture = TestBed.createComponent(AuthAltSignIn);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(button?.getAttribute('type')).toBe('button');
    expect(button?.textContent).toContain('Continue with institutional account (eduID)');
  });

  it('hides the divider from assistive technology', async () => {
    const fixture = TestBed.createComponent(AuthAltSignIn);
    await fixture.whenStable();
    const divider = (fixture.nativeElement as HTMLElement).querySelector('[aria-hidden="true"]');
    expect(divider?.querySelector('.border-t')).not.toBeNull();
  });

  it('has no detectable accessibility violations', async () => {
    const fixture = TestBed.createComponent(AuthAltSignIn);
    await fixture.whenStable();
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
