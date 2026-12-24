import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AuthSubmitButton } from './auth-submit-button';

@Component({
  imports: [FormsModule, AuthSubmitButton],
  template: `<form (ngSubmit)="submitted = submitted + 1">
    <app-auth-submit-button>Sign in</app-auth-submit-button>
  </form>`,
})
class Host {
  submitted = 0;
}

describe('AuthSubmitButton', () => {
  it('projects its label into a submit button', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(button?.getAttribute('type')).toBe('submit');
    expect(button?.textContent).toContain('Sign in');
  });

  it('submits the surrounding form', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.submitted).toBe(1);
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
