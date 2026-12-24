import { Component, computed, ElementRef, inject, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  type ValidationErrors,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { AuthAltSignIn } from '../auth-alt-sign-in/auth-alt-sign-in';
import { AuthCardHeader } from '../auth-card-header/auth-card-header';
import { AuthLayout } from '../auth-layout/auth-layout';
import { AuthPasswordField } from '../auth-password-field/auth-password-field';
import { AuthSubmitButton } from '../auth-submit-button/auth-submit-button';
import { AuthTextField } from '../auth-text-field/auth-text-field';
import { focusFirstInvalid } from '../../services/focus-first-invalid';
import {
  PasswordStrengthService,
  type PasswordStrengthResult,
} from '../../services/password-strength.service';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;

  if (!confirmPassword) {
    return null;
  }

  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthAltSignIn,
    AuthCardHeader,
    AuthLayout,
    AuthPasswordField,
    AuthSubmitButton,
    AuthTextField,
  ],
  templateUrl: './register-page.html',
  styleUrl: './register-page.scss',
})
export class RegisterPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly passwordStrength = inject(PasswordStrengthService);

  protected readonly fullNameErrors = { required: 'Enter your full name.' };

  protected readonly emailErrors = {
    required: 'Enter your institutional email.',
    email: 'Enter a valid email address.',
  };

  protected readonly institutionErrors = { required: 'Enter your university or institution.' };

  protected readonly passwordErrors = {
    required: 'Enter a password.',
    minlength: 'Use at least 8 characters.',
  };

  protected readonly confirmPasswordErrors = { required: 'Confirm your password.' };

  protected readonly form = this.fb.group(
    {
      fullName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      institution: ['', [Validators.required]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
      terms: [false, [Validators.requiredTrue]],
    },
    { validators: passwordsMatch },
  );

  protected readonly passwordMismatch = toSignal(
    this.form.statusChanges.pipe(map(() => this.form.hasError('passwordMismatch'))),
    { initialValue: false },
  );

  protected readonly strength = toSignal(
    this.password.valueChanges.pipe(startWith(this.password.value), takeUntilDestroyed()),
    { initialValue: this.password.value },
  );

  protected readonly strengthResult = computed<PasswordStrengthResult>(() =>
    this.passwordStrength.evaluate(this.strength()),
  );

  protected readonly strengthTicks = computed<readonly boolean[]>(() => {
    const score = this.strengthResult().score;
    return [score >= 1, score >= 2, score >= 3, score >= 4];
  });

  protected get fullName(): FormControl<string> {
    return this.form.controls.fullName;
  }

  protected get email(): FormControl<string> {
    return this.form.controls.email;
  }

  protected get institution(): FormControl<string> {
    return this.form.controls.institution;
  }

  protected get password(): FormControl<string> {
    return this.form.controls.password;
  }

  protected get confirmPassword(): FormControl<string> {
    return this.form.controls.confirmPassword;
  }

  protected get terms(): FormControl<boolean> {
    return this.form.controls.terms;
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host.nativeElement, this.injector);
      return;
    }
  }
}
