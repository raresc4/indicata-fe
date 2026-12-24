import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AuthCardHeader } from './auth-card-header';

@Component({
  imports: [AuthCardHeader],
  template: `<app-auth-card-header heading="Sign in" />`,
})
class Host {}

describe('AuthCardHeader', () => {
  it('renders the title as the page heading', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const heading = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(heading?.textContent?.trim()).toBe('Sign in');
  });

  it('hides the decorative icon from assistive technology', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const icon = (fixture.nativeElement as HTMLElement).querySelector('.material-symbols-outlined');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  it('has no detectable accessibility violations', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
