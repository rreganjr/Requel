import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { UserEditorComponent } from './user-editor';
import { UserService } from '../../core/user.service';
import { AuthService } from '../../core/auth.service';
import { signal } from '@angular/core';
import { CommandService } from '../../core/command.service';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';

/** #446: the signed-in admin; editing "bob" is someone else's account. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SIGNED_IN: any = { username: 'admin' };

const MOCK_ROLES = [
  { roleName: 'AssistantUserRole', displayName: 'Assistant', availablePermissions: [] },
  { roleName: 'AuditorUserRole', displayName: 'Auditor', availablePermissions: [] },
  { roleName: 'ProjectUserRole', displayName: 'Project',
    availablePermissions: [{ name: 'editGoals' }, { name: 'createProjects' }] },
  { roleName: 'SystemAdminUserRole', displayName: 'System Admin', availablePermissions: [] }
];

const MOCK_ORGS = [{ id: 1, name: 'Acme' }];

const MOCK_USER = {
  id: 1, version: 0, username: 'bob', name: 'Bob Smith',
  emailAddress: 'bob@example.com', phoneNumber: null, organizationName: 'Acme',
  roles: ['ProjectUserRole'], permissions: ['editGoals'],
  permissionsByRole: { ProjectUserRole: ['editGoals'] }
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('UserEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let accountSaved: ReturnType<typeof vi.fn>;
  let userServiceMock: {
    listRoles: ReturnType<typeof vi.fn>;
    listOrganizations: ReturnType<typeof vi.fn>;
    getUser: ReturnType<typeof vi.fn>;
  };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: UserEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ username: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    accountSaved = vi.fn();

    userServiceMock = {
      listRoles: vi.fn().mockResolvedValue(MOCK_ROLES),
      listOrganizations: vi.fn().mockResolvedValue(MOCK_ORGS),
      getUser: vi.fn().mockResolvedValue(MOCK_USER)
    };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true })
    };

    TestBed.configureTestingModule({
      imports: [UserEditorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal(SIGNED_IN), accountSaved } },
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$, queryParamMap: queryParamMap$ } },
        { provide: UserService, useValue: userServiceMock },
        { provide: CommandService, useValue: commandServiceMock }
      ]
    });
    fixture = TestBed.createComponent(UserEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  /** A complete, valid create-mode form. */
  function fillNewUser(overrides: Record<string, unknown> = {}): void {
    comp.form.patchValue({
      username: 'newuser',
      name: 'New User',
      emailAddress: 'new@example.com',
      organizationName: 'Requel',
      password: 'hunter2',
      repassword: 'hunter2',
      userRoleNames: ['ProjectUserRole'],
      ...overrides,
    });
    comp.form.markAsDirty();
  }

  it('isNew() is true when username param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
  });

  it('loads roles and organizations on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(userServiceMock.listRoles).toHaveBeenCalled();
    expect(userServiceMock.listOrganizations).toHaveBeenCalled();
    expect(comp.availableRoles().length).toBe(4);
    expect(comp.orgOptions().length).toBe(1);
  });

  it('shows an existing user\'s must-change-password flag (#381)', async () => {
    userServiceMock.getUser.mockResolvedValue({ ...MOCK_USER, mustChangePassword: true });
    paramMap$.next(convertToParamMap({ username: 'bob' }));
    fixture.detectChanges();
    await flush();
    expect(comp.form.controls.mustChangePassword.value).toBe(true);
  });

  describe('own account (#446)', () => {
    const passwordRow = () =>
      (fixture.nativeElement as HTMLElement).querySelector('#password');
    const ownLink = () => (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLAnchorElement>('[data-testid="user-change-own-password"]');

    it('shows the password rows when editing someone else', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(comp.isSelf()).toBe(false);
      expect(passwordRow()).not.toBeNull();
      expect(ownLink()).toBeNull();
    });

    it('swaps the password rows for a link when the admin edits their own account', async () => {
      userServiceMock.getUser.mockResolvedValue({ ...MOCK_USER, username: 'admin' });
      paramMap$.next(convertToParamMap({ username: 'admin' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(comp.isSelf()).toBe(true);
      expect(passwordRow()).toBeNull();
      expect(ownLink()?.getAttribute('href')).toBe('/change-password');
    });

    it('never sends a password for your own account', async () => {
      userServiceMock.getUser.mockResolvedValue({ ...MOCK_USER, username: 'admin' });
      paramMap$.next(convertToParamMap({ username: 'admin' }));
      fixture.detectChanges();
      await flush();
      comp.form.patchValue({ name: 'Renamed', password: 'hunter2', repassword: 'hunter2' });
      comp.form.markAsDirty();
      await comp.onSave();
      const input = commandServiceMock.execute.mock.calls[0][1] as Record<string, unknown>;
      expect('password' in input).toBe(false);
    });
  });

  it('loads existing user data when username is not "new"', async () => {
    paramMap$.next(convertToParamMap({ username: 'bob' }));
    fixture.detectChanges();
    await flush();
    expect(userServiceMock.getUser).toHaveBeenCalledWith('bob');
    expect(comp.form.getRawValue().username).toBe('bob');
    expect(comp.form.controls.name.value).toBe('Bob Smith');
    expect(comp.form.controls.userRoleNames.value).toContain('ProjectUserRole');
  });

  it('onSave calls commandService.execute("EditUser") with roles and permissions', async () => {
    fixture.detectChanges();
    await flush();
    fillNewUser();
    comp.permissionsControl('ProjectUserRole').setValue(['editGoals']);

    await comp.onSave();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUser', expect.objectContaining({
      username: 'newuser',
      name: 'New User',
      userRoleNames: ['ProjectUserRole'],
      userRolePermissionNames: { ProjectUserRole: ['editGoals'] }
    }));
  });

  it('sends mustChangePassword, unchecked by default on a new user (#381)', async () => {
    fixture.detectChanges();
    await flush();
    fillNewUser();
    expect(comp.form.controls.mustChangePassword.value).toBe(false);
    comp.form.controls.mustChangePassword.setValue(true);

    await comp.onSave();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUser', expect.objectContaining({
      username: 'newuser',
      mustChangePassword: true,
    }));
  });

  it('onSave sets successMessage when save succeeds', async () => {
    fixture.detectChanges();
    await flush();
    fillNewUser();
    await comp.onSave();
    expect(comp.successMessage()).toBe('User saved successfully.');
    expect(comp.saving()).toBe(false);
  });

  it('onSave navigates to /users/:username for new user after success', async () => {
    fixture.detectChanges();
    await flush();
    fillNewUser({ username: 'brandnewuser' });
    await comp.onSave();
    expect(router.navigate).toHaveBeenCalledWith(['/users', 'brandnewuser'], expect.objectContaining({ replaceUrl: true }));
  });

  describe('reactive form (issue #132)', () => {
    it('starts invalid and untouched on create, so Save is disabled', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.form.invalid).toBe(true);
      expect(comp.form.pristine).toBe(true);
    });

    it('is valid once every required field is filled', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser();
      expect(comp.form.valid).toBe(true);
    });

    it.each(['username', 'name', 'emailAddress', 'organizationName'] as const)('requires %s', async field => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ [field]: '' });
      expect(comp.form.controls[field].hasError('required')).toBe(true);
    });

    it('rejects a malformed email', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ emailAddress: 'nope' });
      expect(comp.form.controls.emailAddress.hasError('email')).toBe(true);
    });

    it('requires at least one role', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ userRoleNames: [] });
      expect(comp.form.controls.userRoleNames.hasError('atLeastOne')).toBe(true);
      expect(comp.form.invalid).toBe(true);
    });

    it('loads an existing user pristine, so Save starts disabled', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      expect(comp.form.pristine).toBe(true);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('hasUnsavedChanges() derives from form.dirty', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();

      comp.form.controls.phoneNumber.setValue('555-1111');
      comp.form.controls.phoneNumber.markAsDirty();
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('does not save an invalid form', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ name: '' });
      await comp.onSave();
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
      expect(comp.submitted()).toBe(true);
    });

    it('disables username on edit but still sends it', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      expect(comp.form.controls.username.disabled).toBe(true);

      comp.form.controls.name.setValue('Bob Renamed');
      comp.form.markAsDirty();
      await comp.onSave();

      expect(commandServiceMock.execute).toHaveBeenCalledWith(
        'EditUser',
        expect.objectContaining({ username: 'bob' })
      );
    });

    it('leaves username enabled on create', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.form.controls.username.enabled).toBe(true);
    });

    it('marks pristine after a successful save', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      comp.form.controls.name.setValue('Renamed');
      comp.form.markAsDirty();

      await comp.onSave();

      expect(comp.form.pristine).toBe(true);
    });
  });

  describe('password rules (issue #132)', () => {
    it('requires a password when creating', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ password: '', repassword: '' });
      expect(comp.form.controls.password.hasError('required')).toBe(true);
    });

    /**
     * Editing must not force a password change — blank means "keep the current one",
     * matching edit-account and the existing "only include password if set" payload.
     */
    it('does not require a password when editing', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      expect(comp.form.controls.password.hasError('required')).toBe(false);
      expect(comp.form.valid).toBe(true);
    });

    it('omits the password from the payload when blank on edit', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      comp.form.controls.name.setValue('Renamed');
      comp.form.markAsDirty();

      await comp.onSave();

      const input = commandServiceMock.execute.mock.calls[0][1] as Record<string, unknown>;
      expect('password' in input).toBe(false);
    });

    it('reports a mismatch on the confirm row', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser({ repassword: 'different' });
      expect(comp.form.controls.repassword.hasError('passwordMismatch')).toBe(true);
      expect(comp.form.invalid).toBe(true);
    });

    it('rejects a password over the server maximum', async () => {
      fixture.detectChanges();
      await flush();
      const pw = 'x'.repeat(129);
      fillNewUser({ password: pw, repassword: pw });
      expect(comp.form.controls.password.hasError('maxlength')).toBe(true);
    });
  });

  describe('roles and permissions (issue #132)', () => {
    it('creates a permission control per role once roles load', async () => {
      fixture.detectChanges();
      await flush();
      for (const role of MOCK_ROLES) {
        expect(comp.permissionsControl(role.roleName)).toBeDefined();
      }
    });

    it('seeds per-role permissions from the loaded user', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      expect(comp.permissionsControl('ProjectUserRole').value).toEqual(['editGoals']);
    });

    /**
     * The permission controls live INSIDE the form for exactly this reason: with the
     * checkboxes outside it, a permission-only change would not mark the form dirty and
     * Save would stay disabled with unsaved work on screen.
     */
    it('marks the form dirty when only a permission changes', async () => {
      paramMap$.next(convertToParamMap({ username: 'bob' }));
      fixture.detectChanges();
      await flush();
      expect(comp.form.dirty).toBe(false);

      const permissions = comp.permissionsControl('ProjectUserRole');
      permissions.setValue(['editGoals', 'createProjects']);
      permissions.markAsDirty();

      expect(comp.form.dirty).toBe(true);
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('isRoleSelected() reads the userRoleNames control', async () => {
      fixture.detectChanges();
      await flush();
      comp.form.controls.userRoleNames.setValue(['SystemAdminUserRole']);
      expect(comp.isRoleSelected('SystemAdminUserRole')).toBe(true);
      expect(comp.isRoleSelected('ProjectUserRole')).toBe(false);
    });

    it('sends permissions only for the selected roles', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser();
      comp.permissionsControl('ProjectUserRole').setValue(['editGoals']);
      // Left over from a role the user ticked and then unticked.
      comp.permissionsControl('SystemAdminUserRole').setValue(['somethingStale']);

      await comp.onSave();

      const input = commandServiceMock.execute.mock.calls[0][1] as Record<string, unknown>;
      expect(input['userRolePermissionNames']).toEqual({ ProjectUserRole: ['editGoals'] });
    });

    it('shows the roles error only after a submit attempt', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.showRolesError()).toBe(false);

      fillNewUser({ userRoleNames: [] });
      await comp.onSave();

      expect(comp.showRolesError()).toBe(true);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const error = el.querySelector('[data-testid="user-roles-error"]');
      expect(error).not.toBeNull();
      // Wording comes from the shared map, not from the component.
      expect(error?.textContent?.trim()).toBe('Select at least one.');
    });

    it('keeps a mapped server violation on the roles control across a render', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'userRoleNames', message: 'Role assignment was rejected.' }],
        error: 'Validation failed',
      });

      await comp.onSave();
      // The roles checkboxes bind via [formControl], so a render revalidates the control.
      // A setErrors-written server error was nulled here; a validator-backed one survives.
      fixture.detectChanges();

      expect(comp.form.controls.userRoleNames.errors).toEqual({
        server: 'Role assignment was rejected.',
      });
      expect(
        (fixture.nativeElement as HTMLElement)
          .querySelector('[data-testid="user-roles-error"]')?.textContent?.trim()
      ).toBe('Role assignment was rejected.');
    });

    it('drops that server violation once the roles selection changes', async () => {
      fixture.detectChanges();
      await flush();
      fillNewUser();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'userRoleNames', message: 'Role assignment was rejected.' }],
        error: 'Validation failed',
      });
      await comp.onSave();

      comp.form.controls.userRoleNames.setValue(['SystemAdminUserRole']);

      expect(comp.form.controls.userRoleNames.errors).toBeNull();
    });

    it('keeps the roles-section test hooks', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('[data-testid="user-roles-section"]')).not.toBeNull();
      expect(el.querySelectorAll('[data-testid="user-role-group"]').length).toBe(4);
      expect(el.querySelectorAll('[data-testid="user-role-label"]').length).toBe(4);
    });
  });

  describe('two-column layout (issue #172)', () => {
    it('lays the identity fields out in an app-field-group', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      const group = el.querySelector<HTMLElement>('.app-field-group');
      expect(group).not.toBeNull();
      expect(group?.style.getPropertyValue('--rq-field-group-columns')).toBe('2');
      expect(group?.querySelectorAll(':scope > app-field').length).toBe(5);
    });

    /** Five rows over two columns: the final row holds one cell and draws no divider. */
    it('suppresses the divider on the partial final row', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const rows = Array.from(
        (fixture.nativeElement as HTMLElement).querySelector('.app-field-group')!.querySelectorAll(':scope > app-field')
      );

      const lastRow = rows.map(r => r.classList.contains('rq-field-cell-last-row'));
      expect(lastRow).toEqual([false, false, false, false, true]);
    });
  });

  describe('command error handling (issue #132)', () => {
    it('puts a field violation on its control instead of the page message', async () => {
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'username', message: 'That username is taken.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fillNewUser();

      await comp.onSave();

      expect(comp.form.controls.username.errors).toEqual({ server: 'That username is taken.' });
      expect(comp.errorMessage()).toBeNull();
    });

    it('routes a userRoleNames violation onto the userRoleNames control (#176)', async () => {
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'userRoleNames', message: 'At least one role is required.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fillNewUser();

      await comp.onSave();

      expect(comp.form.controls.userRoleNames.errors).toEqual({
        server: 'At least one role is required.',
      });
    });

    it('shows an unmappable violation page-level rather than dropping it', async () => {
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'mystery', message: 'Unexpected.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fillNewUser();

      await comp.onSave();

      expect(comp.errorMessage()).toBe('Unexpected.');
    });

    it('lets a second save through after a server error', async () => {
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        violations: [{ field: 'username', message: 'Taken.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fillNewUser();
      await comp.onSave();
      expect(comp.form.controls.username.errors?.['server']).toBe('Taken.');

      commandServiceMock.execute.mockResolvedValue({ success: true });
      await comp.onSave();

      expect(comp.form.controls.username.errors).toBeNull();
      expect(commandServiceMock.execute).toHaveBeenCalledTimes(2);
    });

    it('still surfaces a load failure through the retryable error state', async () => {
      userServiceMock.listRoles.mockRejectedValue(new Error('Network down'));
      fixture.detectChanges();
      await flush();

      expect(comp.loadError()).toBe('Network down');
      fixture.detectChanges();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="user-editor-load-error"]')
      ).not.toBeNull();
    });
  });

  describe('three tabs over one form (#641)', () => {
    const el = () => fixture.nativeElement as HTMLElement;
    const shown = () => Array.from(el().querySelectorAll<HTMLElement>('form section')).filter(p => !p.hidden).map(p => p.dataset['testid']);
    const tabs = () => Array.from(el().querySelectorAll('[data-testid="user-tabs"] a')).map(a => a.textContent?.trim());

    async function open(username: string, tab?: string): Promise<void> {
      paramMap$.next(convertToParamMap({ username }));
      queryParamMap$.next(convertToParamMap(tab ? { tab } : {}));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    }

    it('shows the tab in the address, and Details without one or with one it does not know', async () => {
      await open('bob');
      expect(tabs()).toEqual(['Details', 'Roles and access', 'Password']);
      expect(shown()).toEqual(['user-panel-details']);
      queryParamMap$.next(convertToParamMap({ tab: 'roles' }));
      fixture.detectChanges();
      expect(shown()).toEqual(['user-roles-section']);
      expect(el().querySelector('[data-testid="user-tab-roles"]')?.getAttribute('aria-current')).toBe('page');
      queryParamMap$.next(convertToParamMap({ tab: 'nonsense' }));
      fixture.detectChanges();
      expect(shown()).toEqual(['user-panel-details']);
    });

    it('is named for the user, and keeps that while the name is being typed', async () => {
      await open('bob');
      comp.form.controls.name.setValue('Robert');
      fixture.detectChanges();
      expect(el().querySelector('h1')?.textContent).toBe('Bob Smith');
      expect(el().querySelector('[data-testid="user-subtitle"]')?.textContent).toBe('bob · Acme');
    });

    it('keeps what was typed on one tab while another is open, and saves both', async () => {
      await open('bob');
      comp.form.controls.name.setValue('Robert');
      comp.form.markAsDirty();
      queryParamMap$.next(convertToParamMap({ tab: 'roles' }));
      fixture.detectChanges();
      comp.permissionsControl('ProjectUserRole').setValue(['editGoals', 'createProjects']);
      await comp.onSave();
      expect(commandServiceMock.execute).toHaveBeenCalledTimes(1);
      expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUser', expect.objectContaining({
        name: 'Robert', userRolePermissionNames: { ProjectUserRole: ['editGoals', 'createProjects'] } }));
    });

    it('opens the first tab with an error and puts the focus on it', async () => {
      await open('new', 'password');
      document.body.appendChild(el());
      fillNewUser({ emailAddress: 'nope', userRoleNames: [], password: '', repassword: '' });
      await comp.onSave();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(shown()).toEqual(['user-panel-details']);
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: null } }));
      expect(document.activeElement?.id).toBe('email');

      comp.form.controls.emailAddress.setValue('new@example.com');
      await comp.onSave();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(shown()).toEqual(['user-roles-section']);
      expect(document.activeElement?.id).toBe('role-ProjectUserRole');

      comp.form.controls.userRoleNames.setValue(['ProjectUserRole']);
      await comp.onSave();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(shown()).toEqual(['user-panel-password']);
      expect(document.activeElement?.id).toBe('password');
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });

    it("goes to the tab of the server's field error as well", async () => {
      await open('bob', 'roles');
      comp.form.markAsDirty();
      commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Validation failed',
        violations: [{ field: 'emailAddress', message: 'Taken.' }] });
      await comp.onSave();
      fixture.detectChanges();
      expect(shown()).toEqual(['user-panel-details']);
    });

    it('can save an invalid form, which is how the error is found', async () => {
      await open('bob');
      const save = () => el().querySelector<HTMLButtonElement>('[data-testid="user-save"] button')!;
      expect(save().disabled).toBe(true);
      comp.form.controls.name.setValue('');
      comp.form.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(save().disabled).toBe(false);
    });

    it('names the roles and permissions, people first, and one it does not know by the server', async () => {
      await open('bob', 'roles');
      const labels = Array.from(el().querySelectorAll('[data-testid="user-role-label"]')).map(l => l.textContent?.trim());
      expect(labels).toEqual(['Project user', 'System administrator', 'Auditor', 'Assistant']);
      expect(el().querySelector('[data-testid="user-permission-createProjects"]')?.textContent).toBe('Create projects');
      expect(el().querySelector('[data-testid="user-permission-editGoals"]')?.textContent).toBe('Edit goals');
      expect(el().querySelector('[data-testid="user-roles-section"]')?.textContent).toContain('managed under Stakeholders');
    });

    it('sends the version each save gives it, and clears the password', async () => {
      await open('bob');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_USER, version: 1, name: 'Robert' } });
      comp.form.patchValue({ name: 'Robert', password: 'hunter2', repassword: 'hunter2' });
      comp.form.markAsDirty();
      await comp.onSave();
      expect(comp.title()).toBe('Robert');
      expect(comp.form.controls.password.value).toBe('');
      expect(comp.form.pristine).toBe(true);
      expect(accountSaved).toHaveBeenCalledWith(expect.objectContaining({ version: 1 }));

      comp.form.controls.phoneNumber.setValue('555');
      comp.form.markAsDirty();
      await comp.onSave();
      const input = commandServiceMock.execute.mock.calls[1][1] as Record<string, unknown>;
      expect(input['version']).toBe(1);
      expect('password' in input).toBe(false);
    });

    it('keeps what was typed while a save was on its way, as not saved yet', async () => {
      await open('bob');
      let answer!: (result: unknown) => void;
      commandServiceMock.execute.mockReturnValue(new Promise(resolve => { answer = resolve; }));
      comp.form.patchValue({ name: 'Robert', password: 'hunter2', repassword: 'hunter2' });
      comp.form.markAsDirty();
      const saving = comp.onSave();
      comp.form.controls.phoneNumber.setValue('617-555-0641');
      answer({ success: true, entity: { ...MOCK_USER, version: 1, name: 'Robert' } });
      await saving;
      expect(comp.title()).toBe('Robert');
      expect(comp.form.controls.phoneNumber.value).toBe('617-555-0641');
      expect(comp.form.controls.password.value).toBe('');
      expect(comp.hasUnsavedChanges()).toBe(true);
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_USER, version: 2 } });
      await comp.onSave();
      expect(commandServiceMock.execute.mock.calls[1][1]).toEqual(expect.objectContaining({ version: 1, phoneNumber: '617-555-0641' }));
    });

    it('drops the message of the last save when the next one cannot be sent', async () => {
      await open('bob');
      comp.form.markAsDirty();
      await comp.onSave();
      expect(comp.successMessage()).not.toBeNull();
      comp.form.controls.name.setValue('');
      await comp.onSave();
      expect(comp.successMessage()).toBeNull();
      expect(commandServiceMock.execute).toHaveBeenCalledTimes(1);
    });

    it('says that a username is taken, on its field, whichever tab is open', async () => {
      await open('new', 'password');
      fillNewUser({ username: 'bob' });
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'The User is out of date.' });
      await comp.onSave();
      fixture.detectChanges();
      expect(comp.form.controls.username.errors).toEqual({ server: 'There is already a user with that username.' });
      expect(comp.errorMessage()).toBeNull();
      expect(shown()).toEqual(['user-panel-details']);
      expect(comp.form.controls.name.value).toBe('New User');
    });

    it('says what to do when the user was changed elsewhere', async () => {
      await open('bob');
      comp.form.markAsDirty();
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'The User is out of date.' });
      await comp.onSave();
      expect(comp.errorMessage()).toContain('changed elsewhere');
      expect(comp.form.dirty).toBe(true);
    });
  });

  // #171: users.name and users.username share the same varchar(255) column, and UserImpl now
  // carries @Size on both. Mirrored client-side so neither can be typed past what will save.
  describe('name and username max length (#171)', () => {
    it('bounds both identity fields at the shared limit', () => {
      fixture.detectChanges();

      for (const field of ['name', 'username'] as const) {
        const control = comp.form.controls[field];

        control.setValue('a'.repeat(ARTIFACT_NAME_MAX_LENGTH));
        expect(control.hasError('maxlength')).toBe(false);

        control.setValue('a'.repeat(ARTIFACT_NAME_MAX_LENGTH + 1));
        expect(control.hasError('maxlength')).toBe(true);
      }
    });

    it('exposes the limit for the maxlength attribute', () => {
      // Bound as [attr.maxlength], not [maxlength] -- the latter would register a second
      // MaxLengthValidator on top of the one in the form definition.
      expect(comp.nameMaxLength).toBe(ARTIFACT_NAME_MAX_LENGTH);
    });
  });
});
