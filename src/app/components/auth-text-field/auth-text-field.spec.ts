import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AuthTextField } from './auth-text-field';

@Component({
  imports: [AuthTextField],
  template: `<app-auth-text-field
    [control]="control"
    inputId="email"
    label="Institutional email"
    type="email"
    autocomplete="username"
    autocapitalize="off"
    spellcheck="false"
    placeholder="name@university.ro"
    [hint]="hint"
    [errors]="errors"
    [extraError]="extraError()"
  />`,
})
class Host {
  readonly control = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  readonly hint = 'Requires an academic domain.';
  readonly errors = {
    required: 'Enter your institutional email.',
    email: 'Enter a valid email address.',
  };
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

describe('AuthTextField', () => {
  it('links the label to the input and applies the field attributes', async () => {
    const { host, input } = await render();
    expect(host.querySelector('label')?.getAttribute('for')).toBe('email');
    expect(input.id).toBe('email');
    expect(input.getAttribute('type')).toBe('email');
    expect(input.getAttribute('autocomplete')).toBe('username');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('placeholder')).toBe('name@university.ro');
  });

  it('shows the hint, described by the input, until there is an error', async () => {
    const { host, input } = await render();
    expect(host.querySelector('#email-hint')?.textContent).toContain('academic domain');
    expect(input.getAttribute('aria-describedby')).toBe('email-hint');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('keeps the error hidden until the control is touched', async () => {
    const { host } = await render();
    expect(host.querySelector('#email-error')).toBeNull();
  });

  it('shows the first matching error and marks the input invalid once touched', async () => {
    const { fixture, host, input } = await render();
    fixture.componentInstance.control.markAsTouched();
    await fixture.whenStable();

    expect(host.querySelector('#email-error')?.textContent).toContain(
      'Enter your institutional email.',
    );
    expect(host.querySelector('#email-hint')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-error');

    fixture.componentInstance.control.setValue('not-an-email');
    await fixture.whenStable();
    expect(host.querySelector('#email-error')?.textContent).toContain(
      'Enter a valid email address.',
    );
  });

  it('clears the error when the value becomes valid', async () => {
    const { fixture, host, input } = await render();
    fixture.componentInstance.control.markAsTouched();
    fixture.componentInstance.control.setValue('a@univ.ro');
    await fixture.whenStable();
    expect(host.querySelector('#email-error')).toBeNull();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('shows an extra error from the parent once touched', async () => {
    const { fixture, host, input } = await render();
    fixture.componentInstance.control.setValue('a@univ.ro');
    fixture.componentInstance.control.markAsTouched();
    fixture.componentInstance.extraError.set('Already registered.');
    await fixture.whenStable();
    expect(host.querySelector('#email-error')?.textContent).toContain('Already registered.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('styles the invalid state through aria-invalid variants', async () => {
    const { input } = await render();
    expect(input.classList.contains('aria-invalid:border-error')).toBe(true);
    expect(input.classList.contains('rounded-md')).toBe(true);
  });

  it('has no detectable accessibility violations in the valid and invalid states', async () => {
    const { fixture, host } = await render();
    const options = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
    expect((await axe.run(host, options)).violations).toEqual([]);

    fixture.componentInstance.control.markAsTouched();
    await fixture.whenStable();
    expect((await axe.run(host, options)).violations).toEqual([]);
  });
});
