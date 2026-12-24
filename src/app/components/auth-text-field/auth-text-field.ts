import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { controlSnapshot } from '../../services/control-snapshot';

@Component({
  selector: 'app-auth-text-field',
  imports: [ReactiveFormsModule],
  templateUrl: './auth-text-field.html',
})
export class AuthTextField {
  readonly control = input.required<FormControl<string>>();
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly type = input<'text' | 'email' | 'password'>('text');
  readonly autocomplete = input<string>('off');
  readonly autocapitalize = input<string | null>(null);
  readonly spellcheck = input<'true' | 'false' | null>(null);
  readonly placeholder = input<string>('');
  readonly hint = input<string | null>(null);
  readonly errors = input<Readonly<Record<string, string>>>({});
  readonly extraError = input<string | null>(null);
  readonly extraDescribedBy = input<string | null>(null);
  readonly reserveTrailing = input<boolean>(false);

  private readonly snapshot = controlSnapshot(this.control);

  protected readonly errorMessage = computed<string | null>(() => {
    const state = this.snapshot();
    if (!state.touched) {
      return null;
    }
    const messages = this.errors();
    const key = Object.keys(messages).find((candidate) => state.errors?.[candidate]);
    return key === undefined ? this.extraError() : messages[key];
  });

  protected readonly invalid = computed<boolean>(() => {
    const state = this.snapshot();
    return state.touched && (state.invalid || this.extraError() !== null);
  });

  protected readonly describedBy = computed<string | null>(() => {
    const ids: string[] = [];
    if (this.errorMessage() !== null) {
      ids.push(`${this.inputId()}-error`);
    } else if (this.hint() !== null) {
      ids.push(`${this.inputId()}-hint`);
    }
    const extra = this.extraDescribedBy();
    if (extra !== null) {
      ids.push(extra);
    }
    return ids.length > 0 ? ids.join(' ') : null;
  });
}
