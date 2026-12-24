import { Component, input, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { AuthTextField } from '../auth-text-field/auth-text-field';

@Component({
  selector: 'app-auth-password-field',
  imports: [AuthTextField],
  templateUrl: './auth-password-field.html',
})
export class AuthPasswordField {
  readonly control = input.required<FormControl<string>>();
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly autocomplete = input<string>('current-password');
  readonly hint = input<string | null>(null);
  readonly errors = input<Readonly<Record<string, string>>>({});
  readonly extraError = input<string | null>(null);
  readonly extraDescribedBy = input<string | null>(null);

  protected readonly visible = signal(false);

  protected toggleVisibility(): void {
    this.visible.update((current) => !current);
  }
}
