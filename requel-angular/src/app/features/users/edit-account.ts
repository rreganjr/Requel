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
import { Component, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { AccountPageComponent } from './account-page';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { InputText } from '@openng/optimus-ui/inputtext';
import { RouterLink } from '@angular/router';
import { SelectModule } from '@openng/optimus-ui/select';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AuthService } from '../../core/auth.service';
import { CommandService, isNetworkError } from '../../core/command.service';
import { UserService } from '../../core/user.service';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppFieldGroupComponent } from '../../shared/app-field-group';
import { UserDto } from '../../models/user';
import { applyCommandErrors, clearServerErrors, notBlank } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';


/**
 * Separator for several command-level messages sharing the one page-level banner.
 * Semicolons, not spaces: two sentence fragments run together ("Email is invalid Phone
 * is required") read as one broken sentence. This is the separator the pre-#132 code
 * used and e2e/account.e2e.ts asserts.
 */
const SEPARATOR = '; ';

/**
 * My account's Profile tab (#641), at /account: the current user updates their own profile.
 * Non-admin users can only change name, email, phone and organization.
 * Role/permission editing is restricted to the admin user editor.
 *
 * #446: the password isn't edited here. Your own password changes only on the Change Password
 * page, which asks for the current one; `EditUser` refuses it for your own account.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-edit-account',
  standalone: true,
  imports: [
    AccountPageComponent,
    ReactiveFormsModule,
    InputText,
    RouterLink,
    SelectModule,
    ButtonModule,
    MessageModule,
    SubmitErrorComponent,
    AppFieldComponent,
    AppFieldControlDirective,
    AppFieldGroupComponent,
  ],
  template: `
    <app-account-page tab="profile">
      <div class="edit-account" data-testid="account-editor">
        <app-submit-error
          [message]="errorMessage()"
          [retryable]="retryable()"
          (retry)="onSave()"
          testid="account-editor-error" />
        <div role="status" aria-live="polite">
          @if (successMessage()) {
            <p-message severity="success" [text]="successMessage()!" />
          }
        </div>

        <form class="rq-panel" [formGroup]="form" (ngSubmit)="onSave()" aria-labelledby="profileTitle">
          <div class="rq-panel-head"><h2 id="profileTitle" class="rq-heading">Profile details</h2></div>
          <!--
            controlId values match the ids the e2e page objects locate (#username, #name,
            #email).
          -->
          <app-field-group class="rq-panel-body rq-panel-fields" [columns]="2">
            <app-field label="Username" controlId="username" [control]="form.controls.username" [stacked]="true">
              <input pInputText appFieldControl id="username" formControlName="username" autocomplete="username" />
            </app-field>

            <app-field label="Name" controlId="name" [control]="form.controls.name" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="name" formControlName="name" autocomplete="name"
                     [attr.maxlength]="nameMaxLength" />
            </app-field>

            <app-field label="Email" controlId="email" [control]="form.controls.emailAddress" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="email" type="email" formControlName="emailAddress"
                     autocomplete="email" />
            </app-field>

            <app-field label="Phone" controlId="phone" [control]="form.controls.phoneNumber" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="phone" formControlName="phoneNumber" autocomplete="tel" />
            </app-field>

            <app-field label="Organization" controlId="account-org-input" [control]="form.controls.organizationName"
                       [stacked]="true" [submitted]="submitted()">
              <p-select
                appFieldControl
                inputId="account-org-input"
                data-testid="account-organization"
                formControlName="organizationName"
                [options]="orgOptions()"
                [editable]="true"
                appendTo="body"
                placeholder="Select or type organization"
              />
            </app-field>
          </app-field-group>
          <div class="rq-panel-foot">
            <p-button type="submit" label="Save profile" icon="pi pi-check" data-testid="account-save"
                      [loading]="saving()"
                      [disabled]="form.invalid || form.pristine || saving()" />
          </div>
        </form>

        <!-- #446: your own password changes on its own page, which asks for the current one. -->
        <section class="rq-panel password" aria-labelledby="passwordTitle">
          <div>
            <h2 id="passwordTitle" class="rq-subheading">Password</h2>
            <p>Have your current password ready to change it.</p>
          </div>
          <a class="p-button p-button-outlined p-button-secondary" routerLink="/change-password"
             data-testid="account-change-password">Change password <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
        </section>
      </div>
    </app-account-page>
  `,
  styles: [`
    .edit-account { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: var(--rq-account-max, 64rem); }
    .edit-account > :empty, [role='status']:empty { display: none; }
    .password { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3);
      padding: var(--rq-space-4) var(--rq-space-6); }
    @media (max-width: 40rem) { .password { padding-inline: var(--rq-space-4); } }
    .password p { margin: var(--rq-space-1) 0 0; color: var(--p-text-secondary-color); }
  `]
})
export class EditAccountComponent implements OnInit, DirtyCheckable {

  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  readonly successMessage = signal<string | null>(null);

  readonly username = computed(() => this.authService.user()?.username ?? '');

  readonly organizations = signal<{label: string; value: string}[]>([]);
  readonly orgOptions = computed(() => this.organizations());

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * `username` is disabled rather than read-only, matching the previous markup and the
   * e2e assertion that it is disabled. Disabled controls are excluded from `form.value`,
   * so the save path reads `getRawValue()`.
   */
  readonly form = new FormGroup(
    {
      username: new FormControl('', { nonNullable: true }),
      name: new FormControl('', {
        validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
        nonNullable: true,
      }),
      emailAddress: new FormControl('', { validators: [Validators.required, Validators.email], nonNullable: true }),
      phoneNumber: new FormControl('', { nonNullable: true }),
      // Required by the server (#398): a user without an organization can't be saved.
      organizationName: new FormControl('', { validators: notBlank(), nonNullable: true }),
    }
  );

  constructor(
    private authService: AuthService,
    private commandService: CommandService,
    private userService: UserService
  ) {
    this.form.controls.username.disable();
  }

  /** Derived from the form, so there is no NgForm ViewChild to reach through (#132). */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  async ngOnInit(): Promise<void> {
    const user = this.authService.user();
    if (user) {
      this.form.patchValue({
        username: user.username ?? '',
        name: user.name ?? '',
        emailAddress: user.emailAddress ?? '',
        phoneNumber: user.phoneNumber ?? '',
        organizationName: user.organizationName ?? '',
      });
      this.form.markAsPristine();
    }
    try {
      const orgs = await this.userService.listOrganizations();
      this.organizations.set(orgs.map(o => ({ label: o.name, value: o.name })));
    } catch {
      // org list is optional — dropdown still works as editable text input
    }
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    // Also when nothing is sent: what the last save said isn't true of this one.
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.retryable.set(false);
    // Before the validity check: a server error from the last attempt makes its control
    // invalid, so clearing afterwards would leave the form permanently unsubmittable.
    clearServerErrors(this.form);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);

    try {
      const value = this.form.getRawValue();
      const input: Record<string, unknown> = {
        username: this.username(),
        name: value.name,
        emailAddress: value.emailAddress,
        phoneNumber: value.phoneNumber,
        organizationName: value.organizationName || null
      };

      const result = await this.commandService.execute<UserDto>('EditUser', input);
      if (result.success) {
        this.authService.accountSaved(result.entity);
        this.successMessage.set('Account updated.');
        this.form.markAsPristine();
        this.submitted.set(false);
        return;
      }

      const unresolved = applyCommandErrors(this.form, result.violations);
      this.retryable.set(isNetworkError(result));
      if (unresolved.length) {
        this.errorMessage.set(unresolved.join(SEPARATOR));
      } else if (!result.violations?.length) {
        this.errorMessage.set(result.error ?? 'Save failed.');
      }
    } catch (err: unknown) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      this.saving.set(false);
    }
  }
}
