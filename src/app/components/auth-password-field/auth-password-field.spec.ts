import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AuthPasswordField } from './auth-password-field';

@Component({
  imports: [AuthPasswordField],
  template: `<app-auth-password-field
    [control]="control"
    inputId="password"
    label="Password"
    autocomplete="new-password"
    hint="At least 8 characters."
    extraDescribedBy="strength"
    [errors]="errors"
    [extraError]="extraError()"
  >
    <div data-testid="meter">meter</div>
    <p fieldAside id="strength" aria-live="polite" data-testid="aside">Weak</p>
  </app-auth-password-field>`,
})
class Host {
  readonly control = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(8)],
  });
  readonly errors = { required: 'Enter a password.', minlength: 'Use at least 8 characters.' };
  readonly extraError = signal<string | null>(null);
}

async function render(): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  host: HTMLElement;
  input: HTMLInputElement;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host, input: host.querySelector('input') as HTMLInputElement };
}

describe('AuthPasswordField', () => {
  it('hides the password by default with an unpressed toggle', async () => {
    const { host, input } = await render();
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="Show password"]');
    expect(input.getAttribute('type')).toBe('password');
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
  });

  it('switches to a text input after the toggle is pressed', async () => {
    const { fixture, host, input } = await render();
    host.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')?.click();
    await fixture.whenStable();

    expect(input.getAttribute('type')).toBe('text');
    const hide = host.querySelector('button[aria-label="Hide password"]');
    expect(hide?.getAttribute('aria-pressed')).toBe('true');
  });

  it('reserves room for the toggle and gives it a touch-sized width', async () => {
    const { host, input } = await render();
    expect(input.classList.contains('pr-11')).toBe(true);
    expect(host.querySelector('button')?.classList.contains('w-11')).toBe(true);
  });

  it('projects the extra content and the aside, and describes the input with both', async () => {
    const { host, input } = await render();
    expect(host.querySelector('[data-testid="meter"]')).not.toBeNull();
    const aside = host.querySelector('[data-testid="aside"]');
    expect(aside?.getAttribute('aria-live')).toBe('polite');
    expect(aside?.closest('.flex.justify-between')).not.toBeNull();
    expect(input.getAttribute('aria-describedby')).toBe('password-hint strength');
  });

  it('shows the mapped error and the extra error', async () => {
    const { fixture, host } = await render();
    fixture.componentInstance.control.markAsTouched();
    await fixture.whenStable();
    expect(host.querySelector('#password-error')?.textContent).toContain('Enter a password.');

    fixture.componentInstance.control.setValue('long-enough-1');
    fixture.componentInstance.extraError.set('Passwords do not match.');
    await fixture.whenStable();
    expect(host.querySelector('#password-error')?.textContent).toContain('Passwords do not match.');
  });

  it('has no detectable accessibility violations', async () => {
    const { fixture, host } = await render();
    const options = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe.run(host, options)).violations).toEqual([]);

    fixture.componentInstance.control.markAsTouched();
    await fixture.whenStable();
    expect((await axe.run(host, options)).violations).toEqual([]);
  });
});
