/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { InputText } from '@openng/optimus-ui/inputtext';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AuthService } from '../../core/auth.service';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AuthPageComponent, focusOnOpen } from '../../shared/auth-page';
import { PasswordRevealComponent } from '../../shared/password-reveal';

/** Why a sign-in didn't work: what to say, and whether it was the username or password. */
interface SignInError { heading: string; message: string; credentials: boolean }

/** Signed in, but the page after it couldn't be fetched. */
const NOT_OPENED: SignInError = { heading: "Requel didn't open", credentials: false,
  message: 'Your username and password are right. Check your connection, then try again.' };

/**
 * Sign in (#642). A failure is about the username and password together, or about neither, so it is one
 * message over the form and never says which of the two was wrong.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, InputText, ButtonModule, AuthPageComponent, PasswordRevealComponent, SubmitErrorComponent,
    AppFieldComponent, AppFieldControlDirective],
  template: `
    <app-auth-page title="Sign in">
      <app-submit-error [heading]="error()?.heading ?? null" [message]="error()?.message ?? null" testid="login-error" />
      <form [formGroup]="form" (ngSubmit)="onLogin()">
        <app-field label="Username" controlId="username" [control]="form.controls.username" [submitted]="submitted()"
                   [stacked]="true" [divider]="false" [errorMessages]="{ required: 'Enter your username.' }">
          <input pInputText appFieldControl id="username" formControlName="username" autocomplete="username" autocapitalize="none"
                 spellcheck="false" />
        </app-field>
        <app-field label="Password" controlId="password" [control]="form.controls.password" [submitted]="submitted()"
                   [stacked]="true" [divider]="false" [errorMessages]="{ required: 'Enter your password.' }">
          <app-password-reveal>
            <input pInputText appFieldControl type="password" id="password" formControlName="password"
                   autocomplete="current-password" />
          </app-password-reveal>
        </app-field>
        <!-- Not disabled while a field is empty: a browser that filled them in may not have told the form yet. -->
        <p-button type="submit" label="Sign in" data-testid="login-submit" [loading]="loading()" [disabled]="loading()"
                  [fluid]="true" [buttonProps]="{ autofocus: false }" />
      </form>
      <p below class="help"><strong>Need help signing in?</strong> Contact your Requel administrator.</p>
    </app-auth-page>
  `,
  styles: [`
    app-submit-error:has(*) { margin-bottom: var(--rq-space-2); }
    input { width: 100%; }
    p-button { display: block; margin-top: var(--rq-space-3); }
    .help { margin: var(--rq-space-4) 0 0; text-align: center; color: var(--p-text-secondary-color); }
    .help strong { color: var(--p-text-color); }
  `],
})
export class LoginComponent {
  /** Both are needed, which is all the page can know; the server decides whether they are right. */
  readonly form = new FormGroup({
    username: new FormControl('', { validators: Validators.required, nonNullable: true }),
    password: new FormControl('', { validators: Validators.required, nonNullable: true }),
  });

  readonly submitted = signal(false);
  readonly loading = signal(false);
  readonly error = signal<SignInError | null>(null);

  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    if (focusOnOpen()) this.focusLater('#username');
  }

  async onLogin(): Promise<void> {
    if (this.loading()) return;
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusLater('input.ng-invalid');
      return;
    }

    this.loading.set(true);
    // Here rather than in the template, where Angular warns about a disabled reactive control.
    this.form.disable({ emitEvent: false });
    let signedIn = false;
    try {
      await this.authService.login(this.form.getRawValue());
      signedIn = true;
      // #381: a user who must change their password goes straight to that page.
      await this.router.navigate([this.authService.mustChangePassword() ? '/change-password' : '/']);
    } catch (err: unknown) {
      const error = signedIn ? NOT_OPENED : signInError(err);
      this.error.set(error);
      if (error.credentials) {
        // An empty password isn't an error of its own until the next try.
        this.submitted.set(false);
        this.form.controls.password.reset();
      }
      this.focusLater(error.credentials ? '#password' : '[data-testid="login-submit"] button');
    } finally {
      this.form.enable({ emitEvent: false });
      this.loading.set(false);
    }
  }

  /** After the next render: a field that was just enabled can't take the focus before that. */
  private focusLater(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}

/** #642: a rejected pair, too many attempts (#448) and a server that didn't answer the question read differently. */
function signInError(err: unknown): SignInError {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 401) {
      return { heading: "Couldn't sign in", message: 'Check your username and password, then try again.', credentials: true };
    }
    return { heading: 'Sign-in is unavailable', credentials: false, message: err.status === 0
      ? "Requel can't be reached. Check your connection, then try again."
      : "The server couldn't check your username and password. Try again in a few minutes." };
  }
  // AuthService gives the server's own words for too many attempts.
  return { heading: "Couldn't sign in", credentials: false,
    message: err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.' };
}
