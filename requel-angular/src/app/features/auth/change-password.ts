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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { InputText } from '@openng/optimus-ui/inputtext';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AuthService } from '../../core/auth.service';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AuthPageComponent, focusOnOpen } from '../../shared/auth-page';
import { applyCommandErrors, clearServerErrors, passwordsMatch } from '../../shared/form-errors';
import { PasswordRevealComponent } from '../../shared/password-reveal';
import { PASSWORD_MAX_LENGTH } from '../../shared/validation-limits';

/** The button is disabled while it saves, which takes the focus off it. */
const SUBMIT = '[data-testid="change-password-submit"] button';
const FAILED = "Your password wasn't changed. Try again in a few minutes.";

/**
 * Issue #381: change the signed-in user's password. A user who must change it (the built-in admin
 * on its default password, or anyone an admin flagged) is sent here by `authGuard` and can go
 * nowhere else until it is done; the server refuses every other call meanwhile. Outside the app
 * shell, like the login page, so nothing else on screen fires requests that would be refused.
 *
 * The same form is where someone comes from My account to change it by choice (#642). They get a way
 * back there in place of Sign out, and no reason for being here.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-change-password',
  standalone: true,
  imports: [ReactiveFormsModule, InputText, ButtonModule, AuthPageComponent, PasswordRevealComponent,
    SubmitErrorComponent, AppFieldComponent, AppFieldControlDirective],
  template: `
    <app-auth-page title="Change your password" leadTestid="change-password-required"
                   [lead]="required ? 'Choose a new password before you can continue to Requel.' : null">
      <app-submit-error [message]="errorMessage()" testid="change-password-error" />
      <form [formGroup]="form" (ngSubmit)="onSubmit()">
        <app-field label="Current password" controlId="currentPassword" [control]="form.controls.currentPassword"
                   [submitted]="submitted()" [stacked]="true" [divider]="false">
          <app-password-reveal name="current password">
            <input pInputText appFieldControl type="password" id="currentPassword" formControlName="currentPassword"
                   autocomplete="current-password" />
          </app-password-reveal>
        </app-field>
        <app-field label="New password" controlId="newPassword" [control]="form.controls.newPassword"
                   [submitted]="submitted()" [stacked]="true" [divider]="false">
          <app-password-reveal name="new password">
            <input pInputText appFieldControl type="password" id="newPassword" formControlName="newPassword"
                   autocomplete="new-password" />
          </app-password-reveal>
        </app-field>
        <app-field label="Confirm new password" controlId="confirmPassword" [control]="form.controls.confirmPassword"
                   [submitted]="submitted()" [stacked]="true" [divider]="false">
          <app-password-reveal name="confirmed password">
            <input pInputText appFieldControl type="password" id="confirmPassword" formControlName="confirmPassword"
                   autocomplete="new-password" />
          </app-password-reveal>
        </app-field>

        <!-- Neither way out while it saves: the answer brings a new session and opens the dashboard. -->
        <div class="actions">
          @if (required) {
            <button type="button" class="rq-action-link" data-testid="change-password-sign-out" [disabled]="saving()"
                    (click)="onSignOut()">Sign out</button>
          } @else {
            <button type="button" class="rq-action-link" data-testid="change-password-cancel" [disabled]="saving()"
                    (click)="onCancel()">Cancel</button>
          }
          <p-button type="submit" label="Change password" data-testid="change-password-submit" [loading]="saving()"
                    [disabled]="saving()" [buttonProps]="{ autofocus: false }" />
        </div>
      </form>
    </app-auth-page>
  `,
  styles: [`
    app-submit-error:has(*) { margin-bottom: var(--rq-space-2); }
    input { width: 100%; }
    .actions { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-3);
      margin-top: var(--rq-space-3); }
    .actions button:disabled { opacity: 0.6; cursor: default; text-decoration: none; }
  `],
})
export class ChangePasswordComponent {
  /**
   * The client checks only what it can know: all three filled, the two new ones equal, and the
   * server's length bound. Whether the current password is right, and that the new one differs
   * from it, come back from the server as field violations.
   */
  readonly form = new FormGroup(
    {
      currentPassword: new FormControl('', { validators: Validators.required, nonNullable: true }),
      newPassword: new FormControl('', {
        validators: [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH)],
        nonNullable: true,
      }),
      confirmPassword: new FormControl('', { validators: Validators.required, nonNullable: true }),
    },
    { validators: passwordsMatch('newPassword', 'confirmPassword') }
  );

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Read once: true when the user was sent here rather than choosing to come. */
  readonly required = this.authService.mustChangePassword();

  constructor() {
    if (focusOnOpen()) this.focusLater('#currentPassword');
  }

  async onSubmit(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);
    clearServerErrors(this.form);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusLater('input.ng-invalid');
      return;
    }

    this.saving.set(true);
    try {
      const refusal = await this.authService.changePassword(this.form.getRawValue());
      if (!refusal) {
        await this.router.navigate(['/']);
        return;
      }
      const unresolved = applyCommandErrors(this.form, refusal.violations);
      if (unresolved.length) {
        this.errorMessage.set(unresolved.join('; '));
      } else if (!refusal.violations?.length) {
        this.errorMessage.set(refusal.error ?? FAILED);
      }
      this.focusLater(this.form.invalid ? 'input.ng-invalid' : SUBMIT);
    } catch (err: unknown) {
      this.errorMessage.set(err instanceof Error ? err.message : FAILED);
      this.focusLater(SUBMIT);
    } finally {
      this.saving.set(false);
    }
  }

  onCancel(): void {
    void this.router.navigate(['/account']);
  }

  onSignOut(): void {
    this.authService.logout();
  }

  private focusLater(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}
