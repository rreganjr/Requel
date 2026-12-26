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
import {
  Component, ElementRef, Injector, OnInit, afterNextRender, signal, computed, ChangeDetectionStrategy, inject, DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PageHeaderComponent } from '../../shared/page-header';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { InputText } from '@openng/optimus-ui/inputtext';
import { Password } from '@openng/optimus-ui/password';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { SelectModule } from '@openng/optimus-ui/select';
import { MessageModule } from '@openng/optimus-ui/message';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { UserDto } from '../../models/user';
import { RoleDto, compareRoles, permissionLabel, roleDescription, roleLabel } from '../../models/role';
import { UserService } from '../../core/user.service';
import { AuthService } from '../../core/auth.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { CommandService, isNetworkError, isStaleVersion } from '../../core/command.service';
import { LoadingStateComponent } from '../../shared/loading-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppFieldGroupComponent } from '../../shared/app-field-group';
import { carriedListState, listCommands, openedFromList, returnToList } from '../../shared/list-return';
import {
  applyCommandErrors,
  atLeastOne,
  clearServerErrors,
  firstErrorMessage,
  notBlank,
  passwordsMatch,
} from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '../../shared/validation-limits';

/**
 * Separator for several command-level messages sharing the one page-level banner.
 * Semicolons, not spaces: two sentence fragments run together ("Email is invalid Phone
 * is required") read as one broken sentence. This is the separator the pre-#132 code
 * used and e2e/account.e2e.ts asserts.
 */
const SEPARATOR = '; ';

type UserTab = 'details' | 'roles' | 'password';

/** #641: the page's tabs, in the order a failed save looks through them. The first leaves `tab` off the URL. */
const TABS: readonly { key: UserTab; label: string; controls: readonly string[] }[] = [
  { key: 'details', label: 'Details', controls: ['username', 'name', 'emailAddress', 'phoneNumber', 'organizationName'] },
  { key: 'roles', label: 'Roles and access', controls: ['userRoleNames', 'permissions'] },
  { key: 'password', label: 'Password', controls: ['password', 'repassword', 'mustChangePassword'] },
];

/**
 * A user's page, and the one that makes a new user, at /users/:username (administrators only).
 *
 * #641: Details, Roles and access, and Password are three tabs of one form with one Save. When a save finds
 * something wrong it opens the first tab with an error and puts the focus on it. The tab is in the URL.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-user-editor',
  standalone: true,
  imports: [
    RouterLink,
    PageHeaderComponent,
    AppCardComponent,
    ReactiveFormsModule,
    InputText,
    Password,
    ButtonModule,
    CheckboxModule,
    SelectModule,
    MessageModule,
    SubmitErrorComponent,
    LoadingStateComponent,
    ErrorStateComponent,
    AppFieldComponent,
    AppFieldControlDirective,
    AppFieldGroupComponent,
  ],
  template: `
    <div class="user-editor" data-testid="user-editor">
      <a class="rq-action-link back" [routerLink]="back.commands" [queryParams]="back.queryParams" [state]="{ returning: true }"
         data-testid="user-back"><i class="pi pi-arrow-left" aria-hidden="true"></i> Users</a>
      <div class="rq-display">
        <app-page-header [title]="title()" />
        @if (subtitle()) { <p class="rq-display-text" data-testid="user-subtitle">{{ subtitle() }}</p> }
      </div>

      <!-- Outside what loading replaces: a new user is loaded again after it is made, and this is announced. -->
      <div class="saved" role="status" aria-live="polite">
        @if (successMessage()) {
          <p-message severity="success" [text]="successMessage()!" />
        }
      </div>

      @if (loading()) {
        <app-card class="state">
          <app-loading-state label="Loading user…" [lines]="5" testid="user-editor-loading" />
        </app-card>
      } @else if (loadError()) {
        <app-error-state class="state" [message]="loadError()!" testid="user-editor-load-error"
                         (retry)="retryLoad()" />
      } @else {
      <nav class="rq-tabs" aria-label="User views" data-testid="user-tabs">
        @for (t of tabs; track t.key; let first = $first) {
          <a [routerLink]="[]" [queryParams]="{ tab: first ? null : t.key }" queryParamsHandling="merge" [state]="listState"
             [attr.aria-current]="tab() === t.key ? 'page' : null" [attr.data-testid]="'user-tab-' + t.key">{{ t.label }}</a>
        }
      </nav>

      <div class="content">
      <app-submit-error
        [message]="errorMessage()"
        [retryable]="retryable()"
        (retry)="onSave()"
        testid="user-editor-error" />
      <!-- #641: one form over the three tabs. They stay built, so each keeps what was typed in it. -->
      <form class="rq-panel" [formGroup]="form" (ngSubmit)="onSave()">
          <!--
            controlId values match the ids the e2e page objects locate. For #password and
            #repassword the id lands on the INNER input rather than the p-password host.
          -->
          <section [hidden]="tab() !== 'details'" aria-labelledby="detailsTitle" data-testid="user-panel-details">
          <div class="rq-panel-head"><h2 id="detailsTitle" class="rq-heading">Details</h2></div>
          <app-field-group class="rq-panel-body rq-panel-fields" [columns]="2">
            <app-field label="Username" controlId="username" [control]="form.controls.username" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="username" formControlName="username" autocomplete="off"
                     [attr.maxlength]="nameMaxLength" />
            </app-field>

            <app-field label="Name" controlId="name" [control]="form.controls.name" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="name" formControlName="name"
                     [attr.maxlength]="nameMaxLength" />
            </app-field>

            <app-field label="Email" controlId="email" [control]="form.controls.emailAddress" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="email" type="email" formControlName="emailAddress" />
            </app-field>

            <app-field label="Phone" controlId="phone" [control]="form.controls.phoneNumber" [stacked]="true"
                       [submitted]="submitted()">
              <input pInputText appFieldControl id="phone" formControlName="phoneNumber" />
            </app-field>

            <app-field label="Organization" controlId="userOrgInput" [stacked]="true"
                       [control]="form.controls.organizationName" [submitted]="submitted()">
              <p-select appFieldControl inputId="userOrgInput" data-testid="user-organization"
                        formControlName="organizationName"
                        [options]="orgOptions()" [editable]="true" appendTo="body"
                        placeholder="Select or type organization" />
            </app-field>
          </app-field-group>
          </section>

          <section [hidden]="tab() !== 'roles'" aria-labelledby="rolesTitle" data-testid="user-roles-section">
            <div class="rq-panel-head">
              <h2 id="rolesTitle" class="rq-heading">System roles</h2>
              <p>Set access across this Requel installation. Access to individual projects is managed under Stakeholders.</p>
            </div>
            @for (role of availableRoles(); track role.roleName) {
              <div class="role" data-testid="user-role-group" [attr.data-role-name]="role.roleName">
                <div class="choice">
                  <p-checkbox [formControl]="form.controls.userRoleNames" [value]="role.roleName" [inputId]="'role-' + role.roleName" />
                  <label class="role-name" [for]="'role-' + role.roleName" data-testid="user-role-label">{{ label(role) }}</label>
                </div>
                @if (description(role); as text) { <p class="role-description">{{ text }}</p> }
                @if (isRoleSelected(role.roleName) && role.availablePermissions.length) {
                  <div class="permissions rq-strip" role="group" [attr.aria-label]="label(role) + ' permissions'">
                    @for (perm of role.availablePermissions; track perm.name) {
                      <div class="choice">
                        <p-checkbox [formControl]="permissionsControl(role.roleName)" [value]="perm.name"
                                    [inputId]="'permission-' + role.roleName + '-' + perm.name" />
                        <label [for]="'permission-' + role.roleName + '-' + perm.name"
                               [attr.data-testid]="'user-permission-' + perm.name">{{ permission(perm.name) }}</label>
                      </div>
                    }
                  </div>
                }
              </div>
            }

            <!--
              The roles error has no single control to sit under — it is about the group —
              so it renders here, next to the checkboxes it concerns, with the same
              role="alert" treatment an app-field error gets.
            -->
            @if (showRolesError()) {
              <p class="roles-error" role="alert" data-testid="user-roles-error">
                {{ rolesErrorMessage() }}
              </p>
            }
          </section>

          <section [hidden]="tab() !== 'password'" aria-labelledby="passwordTitle" data-testid="user-panel-password">
            <div class="rq-panel-head">
              <h2 id="passwordTitle" class="rq-heading">Password</h2>
              <p>{{ passwordIntro() }}</p>
            </div>
            <div class="rq-panel-body">
            <!-- #446: an admin's own password changes on the Change Password page, which asks
                 for the current one; resetting someone else's stays here. -->
            @if (isSelf()) {
              <a class="p-button p-button-outlined p-button-secondary" routerLink="/change-password"
                 data-testid="user-change-own-password">Change password <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
            } @else {
            <app-field-group class="rq-panel-fields" [columns]="2">
              <app-field [label]="isNew() ? 'Password' : 'New password'" controlId="password" [control]="form.controls.password"
                         [stacked]="true" [submitted]="submitted()">
                <p-password appFieldControl inputId="password" formControlName="password"
                            [feedback]="false" [toggleMask]="true" autocomplete="new-password" />
              </app-field>

              <app-field label="Confirm password" controlId="repassword" [stacked]="true"
                         [control]="form.controls.repassword" [submitted]="submitted()">
                <p-password appFieldControl inputId="repassword" formControlName="repassword"
                            [feedback]="false" [toggleMask]="true" autocomplete="new-password" />
              </app-field>
            </app-field-group>
            }

            <!-- #381: the user can sign in, but must choose a new password before anything else. -->
            <div class="choice must-change-password">
              <p-checkbox formControlName="mustChangePassword" [binary]="true" inputId="mustChangePassword"
                          data-testid="user-must-change-password" />
              <label for="mustChangePassword">Must change password at next sign-in</label>
            </div>
            </div>
          </section>

          <div class="rq-panel-foot">
            <p-button type="button" label="Cancel" severity="secondary" data-testid="user-cancel"
                      (onClick)="onCancel()" [outlined]="true" />
            <!-- Not disabled by an invalid form: the field at fault may be on another tab, and saving shows it. -->
            <p-button type="submit" [label]="isNew() ? 'Create user' : 'Save user'" icon="pi pi-check" data-testid="user-save"
                      [loading]="saving()" [disabled]="form.pristine || saving()" />
          </div>
      </form>
      </div>
      }
    </div>
  `,
  styles: [`
    .back { margin-bottom: var(--rq-space-3); }
    .state { display: block; margin-top: var(--rq-space-6); }
    .content { display: flex; flex-direction: column; gap: var(--rq-space-4); max-width: 64rem; }
    .content > app-submit-error:empty { display: none; }
    .saved:not(:empty) { max-width: 64rem; margin-top: var(--rq-space-4); }
    .role { padding: var(--rq-space-4) var(--rq-space-6); }
    .role + .role { border-top: 1px solid var(--rq-card-border); }
    .choice { display: flex; align-items: center; gap: var(--rq-space-3); min-height: var(--rq-target-min); }
    .choice label { cursor: pointer; }
    .role-name { font-size: var(--rq-font-size-lg); font-weight: var(--rq-font-weight-bold); }
    .role-description, .permissions { margin: var(--rq-space-1) 0 0 calc(1.25rem + var(--rq-space-3)); }
    .role-description { color: var(--p-text-secondary-color); }
    .permissions { display: flex; flex-direction: column; gap: var(--rq-space-2); margin-top: var(--rq-space-3);
      font-weight: var(--rq-font-weight-semibold); }
    .must-change-password { margin-top: var(--rq-space-4); }
    .roles-error {
      margin: 0;
      padding: 0 var(--rq-space-6) var(--rq-space-4);
      color: var(--rq-field-error-fg);
      font-size: var(--rq-text-helper-size);
      line-height: var(--rq-text-helper-line);
    }
    @media (max-width: 40rem) { .role { padding-inline: var(--rq-space-4); } }
  `]
})
export class UserEditorComponent implements OnInit, DirtyCheckable {

  readonly isNew = signal(true);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  readonly successMessage = signal<string | null>(null);
  // Load failures tracked separately from save/inline errors so the retryable
  // error state replaces the form only when the initial load fails.
  readonly loadError = signal<string | null>(null);
  private lastUsernameParam: string | null = null;

  private readonly authService = inject(AuthService);
  private readonly artifactName = inject(ArtifactNameService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly tabs = TABS;
  readonly tab = signal<UserTab>('details');
  /** The user as last read or saved, for the title; what is being typed stays in the form. */
  readonly saved = signal<UserDto | null>(null);
  readonly title = computed(() => this.isNew() ? 'New user' : this.saved()?.name || this.editedUsername() || 'User');
  readonly subtitle = computed(() => this.isNew() ? ''
    : [this.saved()?.username, this.saved()?.organizationName].filter(Boolean).join(' · '));
  readonly passwordIntro = computed(() =>
    this.isSelf() ? 'Your own password changes on its own page, which asks for the current one.'
      : this.isNew() ? 'Choose the password they first sign in with.'
      : 'Set a new password for this user, or leave both fields blank to keep the current one.');
  /** The list this page was opened from, with its filters (#632), and what keeps it over the page's own links. */
  protected readonly listState = carriedListState();
  protected readonly back: { commands: string[]; queryParams?: Params };
  /** The username in the route, as a signal so {@link isSelf} follows it. */
  private readonly editedUsername = signal<string | null>(null);
  /** #446: the admin is editing their own account, so the password rows give way to a link. */
  readonly isSelf = computed(() =>
    !this.isNew() && this.editedUsername() !== null
      && this.editedUsername() === this.authService.user()?.username);

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * `permissions` is a nested group with one `string[]` control per role, filled in once
   * the role list arrives. Keeping it inside the form is what makes ticking a permission
   * mark the form dirty — with the checkboxes outside the form, Save would have stayed
   * disabled after a permission-only change.
   *
   * Password is required on create and optional on edit; {@link applyPasswordRules} sets
   * that once `isNew` is known. `minLength(1)` is a no-op on an empty value, so the edit
   * case needs no conditional branch beyond dropping `required`.
   */
  readonly form = new FormGroup(
    {
      username: new FormControl('', {
        validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
        nonNullable: true,
      }),
      name: new FormControl('', {
        validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
        nonNullable: true,
      }),
      emailAddress: new FormControl('', { validators: [Validators.required, Validators.email], nonNullable: true }),
      phoneNumber: new FormControl('', { nonNullable: true }),
      // Required by the server (#398): a user without an organization can't be saved.
      organizationName: new FormControl('', { validators: notBlank(), nonNullable: true }),
      password: new FormControl('', { nonNullable: true }),
      repassword: new FormControl('', { nonNullable: true }),
      mustChangePassword: new FormControl(false, { nonNullable: true }),
      userRoleNames: new FormControl<string[]>([], { validators: atLeastOne(), nonNullable: true }),
      permissions: new FormGroup<Record<string, FormControl<string[]>>>({}),
    },
    { validators: passwordsMatch('password', 'repassword') }
  );

  // Identity for optimistic locking
  private userId: number | null = null;
  private userVersion: number = 0;

  readonly availableRoles = signal<RoleDto[]>([]);

  // Organization dropdown
  readonly organizations = signal<{label: string; value: string}[]>([]);
  readonly orgOptions = computed(() => this.organizations());

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService,
    private commandService: CommandService
  ) {
    this.back = openedFromList(router, '', 'users', '') ?? { commands: listCommands('', 'users', '') };
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params =>
      this.tab.set(TABS.find(t => t.key === params.get('tab'))?.key ?? 'details'));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const usernameParam = params.get('username');
      this.isNew.set(usernameParam === 'new' || !usernameParam);
      this.loadData(usernameParam);
    });
  }

  /** Derived from the form, so there is no NgForm ViewChild to reach through (#132). */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /** Re-run the last attempted load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadData(this.lastUsernameParam);
  }

  /** The per-role permission control, created lazily so the template can bind it. */
  permissionsControl(roleName: string): FormControl<string[]> {
    const group = this.form.controls.permissions;
    let control = group.controls[roleName];
    if (!control) {
      control = new FormControl<string[]>([], { nonNullable: true });
      group.addControl(roleName, control);
    }
    return control;
  }

  /**
   * Whether to show the "select at least one role" message. Same visibility rule
   * `app-field` applies to a control-level error: only after the user has engaged, or
   * after a save attempt — never on a create form nobody has filled in yet.
   */
  showRolesError(): boolean {
    const control = this.form.controls.userRoleNames;
    return control.invalid && (control.touched || this.submitted());
  }

  /**
   * The roles message, resolved through the shared map rather than written here — the
   * wording for `atLeastOne` (and for a `server` violation mapped onto this control)
   * lives in form-errors.ts with every other validation message.
   */
  rolesErrorMessage(): string | null {
    return firstErrorMessage(this.form.controls.userRoleNames);
  }

  private applyPasswordRules(): void {
    const password = this.form.controls.password;
    password.setValidators(
      this.isNew()
        ? [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH)]
        : [Validators.minLength(1), Validators.maxLength(PASSWORD_MAX_LENGTH)]
    );
    password.updateValueAndValidity({ emitEvent: false });
  }

  private async loadData(usernameParam: string | null): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.submitted.set(false);
    this.lastUsernameParam = usernameParam;
    this.editedUsername.set(usernameParam);
    this.userId = null;
    this.userVersion = 0;
    this.saved.set(null);

    // Username is the identity of an existing user and cannot be changed; disabling the
    // control both matches the previous [disabled]="!isNew()" markup and keeps it out of
    // the validity calculation, which getRawValue() then reads past.
    if (this.isNew()) {
      this.form.controls.username.enable({ emitEvent: false });
    } else {
      this.form.controls.username.disable({ emitEvent: false });
    }
    this.applyPasswordRules();
    if (this.isNew()) this.artifactName.set('New user');

    try {
      // Load reference data in parallel
      const [roles, orgs] = await Promise.all([
        this.userService.listRoles(),
        this.userService.listOrganizations()
      ]);
      this.availableRoles.set([...roles].sort((a, b) => compareRoles(a.roleName, b.roleName)));
      this.organizations.set(orgs.map(o => ({ label: o.name, value: o.name })));

      // A control per role, so a permission tick is a form change like any other.
      for (const role of roles) {
        this.permissionsControl(role.roleName).setValue([], { emitEvent: false });
      }

      // Load existing user if editing
      if (!this.isNew() && usernameParam) {
        const user = await this.userService.getUser(usernameParam);
        this.populateForm(user);
      }
      // The ChangeDetectorRef.detectChanges() that used to be needed here is gone: the
      // p-checkbox and p-select value accessors are written to directly by setValue, so
      // they no longer race the empty-then-populate sequence that plain properties had.
      this.form.markAsPristine();
    } catch (err: unknown) {
      // Previously uncaught: a failed load left a blank form with no feedback.
      this.loadError.set(err instanceof Error ? err.message : 'Failed to load user.');
    } finally {
      this.loading.set(false);
    }
  }

  protected label(role: RoleDto): string {
    return roleLabel(role.roleName, role.displayName);
  }

  protected description(role: RoleDto): string | null {
    return roleDescription(role.roleName);
  }

  protected readonly permission = permissionLabel;

  isRoleSelected(roleName: string): boolean {
    return this.form.controls.userRoleNames.value.includes(roleName);
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    // Also when nothing is sent: what the last save said isn't true of this one.
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.retryable.set(false);
    // Before the validity check — see term-editor: a standing server error would
    // otherwise make the form permanently unsubmittable.
    clearServerErrors(this.form);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showFirstError();
      return;
    }

    this.saving.set(true);

    try {
      const value = this.form.getRawValue();
      const sent = JSON.stringify(value);
      const input: Record<string, unknown> = {
        id: this.userId,
        version: this.userVersion,
        username: value.username,
        name: value.name,
        emailAddress: value.emailAddress,
        phoneNumber: value.phoneNumber,
        organizationName: value.organizationName,
        editable: true,
        mustChangePassword: value.mustChangePassword,
        userRoleNames: value.userRoleNames,
        // Only the selected roles' permissions, so a deselected role does not ship a
        // stale permission list the server would have to ignore.
        userRolePermissionNames: this.selectedPermissionsPayload(value.userRoleNames),
      };

      // Only include password if set (#446: never for your own account)
      if (value.password && !this.isSelf()) {
        input['password'] = value.password;
        input['repassword'] = value.repassword;
      }

      const result = await this.commandService.execute<UserDto>('EditUser', input);
      if (result.success) {
        this.successMessage.set('User saved successfully.');
        this.submitted.set(false);
        this.authService.accountSaved(result.entity);
        if (this.isNew()) {
          this.form.markAsPristine();
          // Back then goes to the list, not to an empty form for another user.
          await this.router.navigate(['/users', value.username], { state: this.listState, replaceUrl: true });
        } else if (JSON.stringify(this.form.getRawValue()) === sent) {
          if (result.entity) this.populateForm(result.entity);
          this.form.markAsPristine();
        } else {
          // What was typed while the save was on its way isn't saved yet, so it stays; the password that went doesn't.
          if (result.entity) this.takeSaved(result.entity);
          if (this.form.controls.password.value === value.password) this.form.patchValue({ password: '', repassword: '' });
        }
        return;
      }
      if (isStaleVersion(result) && this.isNew()) {
        // The command looks the username up, and takes a new user with one there already is as an old edit of that one.
        applyCommandErrors(this.form, [{ field: 'username', message: 'There is already a user with that username.' }]);
        this.showFirstError();
        return;
      }
      if (isStaleVersion(result)) {
        this.errorMessage.set('This user was changed elsewhere, so nothing was saved. Reload the page to see the latest, '
          + 'then make your changes again.');
        return;
      }

      const unresolved = applyCommandErrors(this.form, result.violations);
      this.retryable.set(isNetworkError(result));
      if (unresolved.length) {
        this.errorMessage.set(unresolved.join(SEPARATOR));
      } else if (!result.violations?.length) {
        this.errorMessage.set(result.error ?? 'Save failed.');
      }
      this.showFirstError();
    } catch (err: unknown) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * #641: opens the first tab with an error on it and puts the focus on the first field at fault, or on the
   * first role when none was picked. Nothing when the form itself has no error.
   */
  private showFirstError(): void {
    const tab = TABS.find(t => t.controls.some(name => this.form.get(name)?.invalid));
    if (!tab) return;
    if (tab.key !== this.tab()) {
      this.tab.set(tab.key);
      void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab === TABS[0] ? null : tab.key },
        queryParamsHandling: 'merge', state: this.listState, replaceUrl: true });
    }
    afterNextRender(() => {
      const field = this.host.nativeElement.querySelector<HTMLElement>(tab.key === 'roles'
        ? '[data-testid="user-role-group"] input' : `section:not([hidden]) [aria-invalid="true"]`);
      field?.focus();
      field?.scrollIntoView?.({ block: 'nearest' });
    }, { injector: this.injector });
  }

  /** `{ roleName: permissionName[] }` for the selected roles only. */
  private selectedPermissionsPayload(roleNames: string[]): Record<string, string[]> {
    const payload: Record<string, string[]> = {};
    for (const roleName of roleNames) {
      payload[roleName] = this.permissionsControl(roleName).value;
    }
    return payload;
  }

  onCancel(): void {
    returnToList(this.router, '', 'users', '');
  }

  /** The user as it is on the server. Each save moves the version, and the next one has to send the new one. */
  private takeSaved(user: UserDto): void {
    this.userId = user.id ?? null;
    this.userVersion = user.version ?? 0;
    this.saved.set(user);
    this.artifactName.set(user.name || user.username);
  }

  private populateForm(user: UserDto): void {
    this.takeSaved(user);
    this.form.patchValue(
      {
        username: user.username,
        name: user.name ?? '',
        emailAddress: user.emailAddress ?? '',
        phoneNumber: user.phoneNumber ?? '',
        organizationName: user.organizationName ?? '',
        password: '',
        repassword: '',
        mustChangePassword: user.mustChangePassword === true,
        userRoleNames: [...user.roles],
      },
      { emitEvent: false }
    );
    // Seed per-role permissions from the server's permissionsByRole map
    for (const roleName of user.roles) {
      this.permissionsControl(roleName).setValue([...(user.permissionsByRole?.[roleName] ?? [])], {
        emitEvent: false,
      });
    }
  }
}
