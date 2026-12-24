import { Component, ElementRef, inject, Injector } from '@angular/core';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthAltSignIn } from '../auth-alt-sign-in/auth-alt-sign-in';
import { AuthCardHeader } from '../auth-card-header/auth-card-header';
import { AuthLayout } from '../auth-layout/auth-layout';
import { AuthPasswordField } from '../auth-password-field/auth-password-field';
import { AuthSubmitButton } from '../auth-submit-button/auth-submit-button';
import { AuthTextField } from '../auth-text-field/auth-text-field';
import { focusFirstInvalid } from '../../services/focus-first-invalid';

@Component({
  selector: 'app-login-page',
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
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss',
})
export class LoginPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly emailErrors = {
    required: 'Enter your institutional email.',
    email: 'Enter a valid email address.',
  };

  protected readonly passwordErrors = { required: 'Enter your password.' };

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    remember: [false],
  });

  protected get email(): FormControl<string> {
    return this.form.controls.email;
  }

  protected get password(): FormControl<string> {
    return this.form.controls.password;
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host.nativeElement, this.injector);
      return;
    }
  }
}
