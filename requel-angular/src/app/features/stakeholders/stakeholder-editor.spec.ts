import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { StakeholderEditorComponent, userLabel } from './stakeholder-editor';
import { StakeholderService } from '../../core/stakeholder.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { By } from '@angular/platform-browser';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_CANDIDATES = [{ username: 'alice', name: 'Alice' }];

const MOCK_AVAILABLE_PERMISSIONS = [
  { entityType: 'Goal', permissionKey: 'edit_goal', permissionType: 'Edit' },
  { entityType: 'Goal', permissionKey: 'delete_goal', permissionType: 'Delete' }
];

const MOCK_STAKEHOLDER_USER = {
  id: 50, version: 0, name: 'Alice [alice]', type: 'user',
  goals: [],
  userDetails: { username: 'alice', teamName: 'Dev', permissionKeys: ['edit_goal'], emailAddress: null, phoneNumber: null },
  nonUserDetails: null
};

const MOCK_STAKEHOLDER_NONUSER = {
  id: 51, version: 0, name: 'FASB', type: 'non-user',
  goals: [],
  userDetails: null,
  nonUserDetails: { text: 'Financial authority' }
};

const NO_RULES = { implied: [], ownedDeletes: [], grantKeys: {} };

// #75: real keys, so the rules can name them
const UC = 'com.rreganjr.requel.project.UseCase';
const SC = 'com.rreganjr.requel.project.Scenario';
const RULE_PERMISSIONS = [
  { entityType: 'Scenario', permissionKey: `${SC}[Edit]`, permissionType: 'Edit' },
  { entityType: 'Scenario', permissionKey: `${SC}[Delete]`, permissionType: 'Delete' },
  { entityType: 'UseCase', permissionKey: `${UC}[Edit]`, permissionType: 'Edit' },
  { entityType: 'UseCase', permissionKey: `${UC}[Delete]`, permissionType: 'Delete' },
];
const RULES = {
  implied: [{ granted: `${UC}[Edit]`, implied: `${SC}[Edit]`,
    reason: 'Editing a use case creates and edits its primary scenario.' }],
  ownedDeletes: [{ granted: `${UC}[Delete]`, flagged: `${SC}[Delete]`,
    note: 'Deleting a use case deletes the scenarios only it uses.' }],
  grantKeys: {
    [`${SC}[Edit]`]: `${SC}[Grant]`, [`${SC}[Delete]`]: `${SC}[Grant]`,
    [`${UC}[Edit]`]: `${UC}[Grant]`, [`${UC}[Delete]`]: `${UC}[Grant]`,
  },
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('StakeholderEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let stakeholderServiceMock: {
    getStakeholder: ReturnType<typeof vi.fn>;
    getAvailablePermissions: ReturnType<typeof vi.fn>;
    getPermissionRules: ReturnType<typeof vi.fn>;
    listCandidates: ReturnType<typeof vi.fn>;
  };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let permissionServiceMock: {
    loadForProject: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn>;
    canEdit: ReturnType<typeof vi.fn>; hasPermission: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn>;
  };
  let eventStreamServiceMock: { events$: typeof EMPTY; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: StakeholderEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', stakeholderId: 'new-user' }));

    stakeholderServiceMock = {
      getStakeholder: vi.fn().mockResolvedValue(MOCK_STAKEHOLDER_USER),
      getAvailablePermissions: vi.fn().mockResolvedValue(MOCK_AVAILABLE_PERMISSIONS),
      getPermissionRules: vi.fn().mockResolvedValue(NO_RULES),
      listCandidates: vi.fn().mockResolvedValue(MOCK_CANDIDATES)
    };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_STAKEHOLDER_USER })
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canDelete: vi.fn().mockReturnValue(true),
      canEdit: vi.fn().mockReturnValue(true),
      hasPermission: vi.fn().mockReturnValue(true),
      refresh: vi.fn().mockResolvedValue(undefined)
    };
    eventStreamServiceMock = {
      events$: EMPTY,
      addSubscription: vi.fn().mockResolvedValue(undefined),
      removeSubscription: vi.fn().mockResolvedValue(undefined)
    };

    TestBed.configureTestingModule({
      imports: [StakeholderEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: StakeholderService, useValue: stakeholderServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(StakeholderEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="stakeholder-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() and isUserType() are true for "new-user" param', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
    expect(comp.isUserType()).toBe(true);
  });

  it('isNew() true and isUserType() false for "new-nonuser" param', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
    expect(comp.isUserType()).toBe(false);
  });

  // #390: the picker comes from the project's stakeholder-candidates (Stakeholder Edit), not the
  // admin-only user list, so a non-admin who manages stakeholders can add one.
  it('fills the user picker from the project\'s stakeholder candidates for "new-user"', async () => {
    fixture.detectChanges();
    await flush();
    expect(stakeholderServiceMock.listCandidates).toHaveBeenCalledWith('proj1');
    expect(comp.userOptions().length).toBe(1);
    expect(comp.userOptions()[0].value).toBe('alice');
  });

  it('loads no user list when editing a user stakeholder, and shows its own user (#390)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
    fixture.detectChanges();
    await flush();
    expect(stakeholderServiceMock.listCandidates).not.toHaveBeenCalled();
    expect(comp.userOptions()).toEqual([{ label: 'Alice', value: 'alice' }]);
    expect(comp.errorMessage()).toBeNull();
  });

  it('onSave calls execute("EditUserStakeholder") for user-type stakeholder', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.patchValue({ username: 'alice', teamName: 'Engineering' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUserStakeholder', expect.objectContaining({
      projectName: 'proj1',
      username: 'alice',
      teamName: 'Engineering'
    }));
  });

  it('onSave calls execute("EditNonUserStakeholder") for non-user-type', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
    fixture.detectChanges();
    await flush();
    comp.detailsForm.patchValue({ name: 'FASB', text: 'Financial authority' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditNonUserStakeholder', expect.objectContaining({
      projectName: 'proj1',
      name: 'FASB',
      text: 'Financial authority'
    }));
  });

  // #173: permissions moved from mutating perm.checked into their own FormRecord, so dirtiness
  // is form state rather than a string-join comparison against originalPermissionKeys.
  describe('permissions form (#173)', () => {
    it('builds one control per permission key, pristine after load', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();

      expect(Object.keys(comp.permissionsForm.controls).sort()).toEqual(['delete_goal', 'edit_goal']);
      expect(comp.permissionControl('edit_goal').value).toBe(true);
      expect(comp.permissionControl('delete_goal').value).toBe(false);
      // Loading is not an edit - otherwise the unsaved-changes guard arms on open.
      expect(comp.permissionsForm.dirty).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('ticking a permission alone marks the editor dirty', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();

      comp.permissionControl('delete_goal').setValue(true);
      comp.permissionControl('delete_goal').markAsDirty();

      expect(comp.detailsForm.dirty).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.getSelectedPermissionKeys().sort()).toEqual(['delete_goal', 'edit_goal']);
    });
  });

  describe('permission rules (#75)', () => {
    async function openWith(keys: string[]) {
      stakeholderServiceMock.getAvailablePermissions.mockResolvedValue(RULE_PERMISSIONS);
      stakeholderServiceMock.getPermissionRules.mockResolvedValue(RULES);
      stakeholderServiceMock.getStakeholder.mockResolvedValue({
        ...MOCK_STAKEHOLDER_USER,
        userDetails: { ...MOCK_STAKEHOLDER_USER.userDetails, permissionKeys: keys },
      });
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('ticks and disables what a ticked permission implies, and says why', async () => {
      const el = await openWith([`${UC}[Edit]`]);

      const implied = comp.permissionControl(`${SC}[Edit]`);
      expect(implied.value).toBe(true);
      expect(implied.disabled).toBe(true);
      expect(comp.permissionTitle(`${SC}[Edit]`)).toBe('included with UseCase Edit');
      expect(el.querySelector('[data-testid="stakeholder-implied-notes"]')?.textContent)
        .toContain('creates and edits its primary scenario');
      // loading applied the rules; it is not a user edit
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('ticks the implied permission when the user ticks the one that implies it', async () => {
      await openWith([]);

      comp.permissionControl(`${UC}[Edit]`).setValue(true);

      expect(comp.permissionControl(`${SC}[Edit]`).value).toBe(true);
      expect(comp.permissionControl(`${SC}[Edit]`).disabled).toBe(true);
      expect(comp.getSelectedPermissionKeys().sort()).toEqual([`${SC}[Edit]`, `${UC}[Edit]`]);
    });

    it('leaves the implied permission ticked and editable when its implier is unticked', async () => {
      await openWith([`${UC}[Edit]`]);

      comp.permissionControl(`${UC}[Edit]`).setValue(false);

      const implied = comp.permissionControl(`${SC}[Edit]`);
      expect(implied.value).toBe(true);
      expect(implied.enabled).toBe(true);
    });

    it('asterisks an owned delete and explains it in the notes', async () => {
      const el = await openWith([`${UC}[Delete]`]);

      expect(comp.isOwnedFlagged(`${SC}[Delete]`)).toBe(true);
      expect(el.querySelector(`[data-testid="stakeholder-owned-${SC}[Delete]"]`)?.textContent)
        .toContain('*');
      expect(el.querySelector('[data-testid="stakeholder-owned-notes"]')?.textContent)
        .toContain('Scenario Delete: Deleting a use case deletes the scenarios only it uses.');
      // the asterisk flags, it doesn't grant
      expect(comp.permissionControl(`${SC}[Delete]`).value).toBe(false);
      expect(comp.permissionControl(`${SC}[Delete]`).enabled).toBe(true);
    });

    it('drops the asterisk once the flagged permission is ticked', async () => {
      await openWith([`${UC}[Delete]`, `${SC}[Delete]`]);

      expect(comp.isOwnedFlagged(`${SC}[Delete]`)).toBe(false);
      expect(comp.ownedNotes()).toEqual([]);
    });

    it('disables what the editor can\'t grant', async () => {
      permissionServiceMock.hasPermission.mockImplementation(
        (entity: string, type: string) => !(entity === 'UseCase' && type === 'Grant'));
      await openWith([]);

      expect(comp.permissionControl(`${UC}[Delete]`).disabled).toBe(true);
      expect(comp.permissionTitle(`${UC}[Delete]`))
        .toBe('you can\'t change this: it needs UseCase Delete and UseCase Grant');
      expect(comp.permissionControl(`${SC}[Delete]`).enabled).toBe(true);
    });

    it('explains the permissions under the grid', async () => {
      const el = await openWith([]);
      expect(el.querySelector('[data-testid="stakeholder-permissions-about"]')?.textContent?.trim())
        .toBe(comp.permissionsAbout);
    });

    it('still loads the grid when the rules can\'t be fetched', async () => {
      stakeholderServiceMock.getPermissionRules.mockRejectedValue(new Error('down'));
      stakeholderServiceMock.getAvailablePermissions.mockResolvedValue(RULE_PERMISSIONS);
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();

      expect(comp.permissionControl(`${SC}[Edit]`).enabled).toBe(true);
      expect(comp.impliedNotes()).toEqual([]);
    });
  });

  describe('Approve permission (#501)', () => {
    it('has an Approve column, with a box only where the type has the permission', async () => {
      stakeholderServiceMock.getAvailablePermissions.mockResolvedValue([
        ...MOCK_AVAILABLE_PERMISSIONS,
        { entityType: 'Goal', permissionKey: 'approve_goal', permissionType: 'Approve' },
        { entityType: 'Stakeholder', permissionKey: 'edit_stakeholder', permissionType: 'Edit' },
      ]);
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const headers = Array.from(el.querySelectorAll('.permission-header')).map(h => h.textContent?.trim());
      expect(headers).toEqual(['', 'Edit', 'Delete', 'Grant', 'Approve']);
      expect(el.querySelector('[data-testid="stakeholder-perm-approve_goal"]')).not.toBeNull();
      expect(el.querySelectorAll('[data-testid^="stakeholder-perm-approve"]').length).toBe(1);
      // the Stakeholder row's Approve cell is there, empty, so the grid stays aligned
      expect(el.querySelectorAll('.permission-check').length % 4).toBe(0);
    });
  });

  describe('AI definitions permission (#264)', () => {
    it('labels the AssistantDefinition row and says the risk under the grid', async () => {
      stakeholderServiceMock.getAvailablePermissions.mockResolvedValue([
        ...MOCK_AVAILABLE_PERMISSIONS,
        { entityType: 'AssistantDefinition', permissionKey: 'edit_definitions',
          permissionType: 'Edit' },
      ]);
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.hasDefinitionPermission()).toBe(true);
      expect(comp.entityLabel('AssistantDefinition')).toBe('AI definitions');
      expect(comp.entityLabel('Goal')).toBe('Goal');
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="stakeholder-definition-risk"]')?.textContent)
        .toContain('AI definitions');
    });

    it('says nothing when the grid has no AssistantDefinition row', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();
      expect(comp.hasDefinitionPermission()).toBe(false);
    });
  });

  // #185. Two forms to protect here rather than one, and an unusually wide window: loadUsers()
  // and loadPermissions() are awaited inside loadStakeholder(), so on the user path the form is
  // typeable across three round trips.
  describe('unsaved edits survive a load (#185)', () => {
    it('does not clobber a value typed while the initial load is still in flight', async () => {
      let resolveGet: (stakeholder: unknown) => void = () => {};
      stakeholderServiceMock.getStakeholder.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
      fixture.detectChanges();
      await flush();

      // The user is faster than the network.
      comp.detailsForm.controls.name.setValue('Typed while loading');
      comp.detailsForm.controls.name.markAsDirty();

      resolveGet({ ...MOCK_STAKEHOLDER_NONUSER, version: 4 });
      await flush();

      expect(comp.detailsForm.controls.name.value).toBe('Typed while loading');
      expect(comp.detailsForm.dirty).toBe(true);
      // Server state still landed, so Save has a usable version to send.
      expect(comp.isUserType()).toBe(false);
    });

    // The distinguishing case for this editor: loadPermissions() rebuilds the checkbox controls
    // from the server's key set, so running it over a half-ticked matrix silently reverts the
    // ticks. detailsForm is pristine throughout - only permissionsForm is dirty.
    it('does not revert permission ticks when an SSE refresh lands', async () => {
      const events$ = new Subject<{ targetType: string; targetId: number }>();
      eventStreamServiceMock.events$ = events$.asObservable() as typeof EMPTY;

      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();

      comp.permissionControl('delete_goal').setValue(true);
      comp.permissionControl('delete_goal').markAsDirty();
      expect(comp.detailsForm.dirty).toBe(false);

      // A refresh whose server state still has only edit_goal selected.
      stakeholderServiceMock.getStakeholder.mockResolvedValue({
        ...MOCK_STAKEHOLDER_USER,
        version: 7,
        goals: [{ id: 1, name: 'Added elsewhere', entityType: 'Goal' }]
      });

      events$.next({ targetType: 'Stakeholder', targetId: 50 });
      await flush();

      // The tick survives...
      expect(comp.permissionControl('delete_goal').value).toBe(true);
      expect(comp.permissionsForm.dirty).toBe(true);
      // ...while the goals table still refreshed, rather than sitting stale behind the edit.
      expect(comp.goals().length).toBe(1);
    });
  });

  // #660. The server refused this page's subscription, so none of this had ever run in the app.
  describe('a change made in another session (#660)', () => {
    let events$: Subject<{ targetType: string; targetId: number }>;

    async function open(id: string) {
      events$ = new Subject();
      eventStreamServiceMock.events$ = events$.asObservable() as typeof EMPTY;
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: id }));
      fixture.detectChanges();
      await flush();
    }

    async function changedElsewhere(change: object) {
      stakeholderServiceMock.getStakeholder.mockResolvedValue({ ...MOCK_STAKEHOLDER_NONUSER, version: 3, ...change });
      events$.next({ targetType: 'Stakeholder', targetId: 51 });
      await flush();
      fixture.detectChanges();
    }

    const banner = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="stakeholder-update-banner"]');

    beforeEach(() => stakeholderServiceMock.getStakeholder.mockResolvedValue(MOCK_STAKEHOLDER_NONUSER));

    it('shows in the form when nothing is unsaved', async () => {
      await open('51');
      await changedElsewhere({ name: 'FASB (US)', nonUserDetails: { text: 'Sets the standards' } });
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'FASB (US)', text: 'Sets the standards' });
      expect(comp.stakeholderName()).toBe('FASB (US)');
      expect(banner()).toBeNull();
    });

    it('keeps unsaved changes and says so; Reload takes the new values', async () => {
      await open('51');
      comp.detailsForm.controls.text.setValue('My draft');
      comp.detailsForm.controls.text.markAsDirty();
      await changedElsewhere({ name: 'FASB (US)' });
      expect(comp.detailsForm.controls.text.value).toBe('My draft');
      expect(banner()?.textContent).toContain('This stakeholder was changed elsewhere');

      await comp.reloadFromExternalChange();
      fixture.detectChanges();
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'FASB (US)', text: 'Financial authority' });
      expect(banner()).toBeNull();
    });

    it('Reload also drops permissions that were ticked but not saved', async () => {
      stakeholderServiceMock.getStakeholder.mockResolvedValue(MOCK_STAKEHOLDER_USER);
      await open('50');
      comp.permissionControl('delete_goal').setValue(true);
      comp.permissionControl('delete_goal').markAsDirty();

      await comp.reloadFromExternalChange();
      expect(comp.permissionControl('delete_goal').value).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('follows the stakeholder on the page, not the one before it', async () => {
      await open('51');
      expect(eventStreamServiceMock.addSubscription.mock.calls).toEqual([['Stakeholder', 51]]);

      stakeholderServiceMock.getStakeholder.mockResolvedValue({ ...MOCK_STAKEHOLDER_NONUSER, id: 52 });
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '52' }));
      await flush();
      expect(eventStreamServiceMock.removeSubscription.mock.calls).toEqual([['Stakeholder', 51]]);
      expect(eventStreamServiceMock.addSubscription).toHaveBeenLastCalledWith('Stakeholder', 52);

      stakeholderServiceMock.getStakeholder.mockClear();
      events$.next({ targetType: 'Stakeholder', targetId: 51 });
      events$.next({ targetType: 'Goal', targetId: 52 });
      expect(stakeholderServiceMock.getStakeholder).not.toHaveBeenCalled();
    });
  });

  // The mode's unused half is disabled, so its required validator cannot block Continue for a
  // mode that never shows the field.
  describe('mode switching (#173)', () => {
    it('user mode enables username/team and disables name/text', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.detailsForm.controls.username.enabled).toBe(true);
      expect(comp.detailsForm.controls.name.disabled).toBe(true);
    });

    it('non-user mode enables name/text and disables username/team', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
      fixture.detectChanges();
      await flush();
      expect(comp.detailsForm.controls.name.enabled).toBe(true);
      expect(comp.detailsForm.controls.username.disabled).toBe(true);
      // A blank username must not make the non-user form invalid.
      comp.detailsForm.controls.name.setValue('FASB');
      expect(comp.detailsForm.valid).toBe(true);
    });
  });

  // #173 required test (§10.3), updated for #180: goal associations bump the stakeholder's @Version
  // and now return the merged stakeholder, so the wizard reads the new version from the response
  // instead of refetching. Without that, returning to Details would 409.
  describe('wizard version contract (#173)', () => {
    it('survives create -> add goal -> back to Details -> edit -> Continue', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
      fixture.detectChanges();
      await flush();

      let version = 0;
      commandServiceMock.execute.mockImplementation(async () => {
        // Every command here merges the stakeholder and returns it with a bumped @Version (#180).
        version += 1;
        return { success: true, entity: { ...MOCK_STAKEHOLDER_NONUSER, id: 51, version } };
      });
      // saveDetails() still refetches once right after CREATE (loadStakeholder(false)) - that is a
      // separate load from the association refetch #180 removes, so this mock must stay or the
      // reload falls back to the default (a user stakeholder) and flips the editor's mode.
      stakeholderServiceMock.getStakeholder.mockImplementation(async () => ({
        ...MOCK_STAKEHOLDER_NONUSER, id: 51, version
      }));

      comp.detailsForm.controls.name.setValue('FASB');

      const step1 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step1 as any);
      expect(step1.complete).toHaveBeenCalled();

      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });

      comp.detailsForm.controls.name.setValue('FASB Renamed');
      const step3 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step3 as any);

      expect(step3.complete).toHaveBeenCalled();
      expect(step3.fail).not.toHaveBeenCalled();

      const edits = commandServiceMock.execute.mock.calls.filter(c => c[0] === 'EditNonUserStakeholder');
      const last = edits[edits.length - 1][1];
      expect(last.name).toBe('FASB Renamed');
      // Not the version captured at step 1 - that is the 409 this guards.
      expect(last.version).not.toBe(1);
    });

    it('takes version from the association response', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      fixture.detectChanges();
      await flush();
      stakeholderServiceMock.getStakeholder.mockClear();

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_STAKEHOLDER_USER, version: 6 } });

      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((comp as any).version).toBe(6);
      expect(stakeholderServiceMock.getStakeholder).not.toHaveBeenCalled();
    });
  });

  it('canDelete() set from permissionService on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(permissionServiceMock.canDelete).toHaveBeenCalledWith('Stakeholder');
    expect(comp.canDelete()).toBe(true);
  });

  it('canEditGoals() delegates to permissionService.canEdit("Goal")', async () => {
    fixture.detectChanges();
    await flush();
    permissionServiceMock.canEdit.mockClear();
    const result = comp.canEditGoals();
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('Goal');
    expect(result).toBe(true);
  });

  it('loads existing user stakeholder: goals() and loadedUserDetails() populated', async () => {
    const stakeholderWithGoals = {
      ...MOCK_STAKEHOLDER_USER,
      goals: [{ id: 10, name: 'Buy product', entityType: 'Goal' }]
    };
    stakeholderServiceMock.getStakeholder.mockResolvedValue(stakeholderWithGoals);
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
    fixture.detectChanges();
    await flush();
    expect(stakeholderServiceMock.getStakeholder).toHaveBeenCalledWith('proj1', 50);
    expect(comp.goals().length).toBe(1);
    expect(comp.loadedUserDetails()).not.toBeNull();
    expect(comp.loadedUserDetails()?.username).toBe('alice');
  });

  it('loads existing non-user stakeholder: isUserType() false and stakeholderName() set', async () => {
    stakeholderServiceMock.getStakeholder.mockResolvedValue(MOCK_STAKEHOLDER_NONUSER);
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
    fixture.detectChanges();
    await flush();
    expect(comp.isUserType()).toBe(false);
    expect(comp.stakeholderName()).toBe('FASB');
  });

  it('onGoalSelected calls AddGoalToGoalContainer and applies the returned stakeholder to goals()', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
    fixture.detectChanges();
    await flush();
    stakeholderServiceMock.getStakeholder.mockClear();
    commandServiceMock.execute.mockResolvedValue({
      success: true, entity: { ...MOCK_STAKEHOLDER_USER, version: 1, goals: [{ id: 10, name: 'Buy product', entityType: 'Goal' }] }
    });
    await comp.onGoalSelected({ id: 10, name: 'Buy product', entityType: 'Goal' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('AddGoalToGoalContainer', expect.objectContaining({
      projectName: 'proj1',
      goalContainerId: 50,
      goalId: 10,
      containerType: 'Stakeholder'
    }));
    expect(comp.goals().some(g => g.id === 10)).toBe(true);
    expect(stakeholderServiceMock.getStakeholder).not.toHaveBeenCalled();
  });

  it('onRemoveGoal calls RemoveGoalFromGoalContainer and removes from goals()', async () => {
    const stakeholderWithGoals = {
      ...MOCK_STAKEHOLDER_USER,
      goals: [{ id: 10, name: 'Buy product', entityType: 'Goal' }]
    };
    stakeholderServiceMock.getStakeholder.mockResolvedValue(stakeholderWithGoals);
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_STAKEHOLDER_USER, version: 1, goals: [] } });
    await comp.onRemoveGoal({ id: 10, name: 'Buy product', entityType: 'Goal' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveGoalFromGoalContainer', expect.objectContaining({
      goalId: 10,
      containerType: 'Stakeholder'
    }));
    expect(comp.goals().some(g => g.id === 10)).toBe(false);
  });

  it('onGoalClick navigates to goal editor', () => {
    comp.projectName = 'proj1';
    comp.onGoalClick({ id: 10, name: 'Buy product', entityType: 'Goal' });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 10]);
  });

  it('onDelete confirms and calls DeleteStakeholder then navigates', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onDelete();
    await flush();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteStakeholder',
      expect.objectContaining({ stakeholderId: 50 }));
    expect(router.navigate).toHaveBeenCalled();
  });
  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadStakeholder() is then belt-and-braces for the background callers.
  // Finishes the #131 / #168 migration for this editor.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (entity: unknown) => void = () => {};
      stakeholderServiceMock.getStakeholder.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="stakeholder-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('[data-testid="stakeholder-name"]')).toBeNull();

      resolveGet(MOCK_STAKEHOLDER_NONUSER);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="stakeholder-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-name"]')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved there explicitly - otherwise
    // the wizard sits behind the skeleton forever and create becomes unreachable.
    it('renders the create wizard, with no skeleton', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'new-nonuser' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="stakeholder-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-wizard"]')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      stakeholderServiceMock.getStakeholder.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="stakeholder-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-name"]')).toBeNull();

      stakeholderServiceMock.getStakeholder.mockResolvedValue(MOCK_STAKEHOLDER_NONUSER);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="stakeholder-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-name"]')).not.toBeNull();
    });

    it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
      stakeholderServiceMock.getStakeholder.mockResolvedValue({ ...MOCK_STAKEHOLDER_NONUSER, entityKey: 'SH-7Q2K9M' });
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'SH-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(stakeholderServiceMock.getStakeholder).toHaveBeenLastCalledWith('proj1', 'SH-7Q2K9M');
      expect(comp.stakeholderId).toBe(51);

      await comp.reloadFromExternalChange();
      expect(stakeholderServiceMock.getStakeholder).toHaveBeenLastCalledWith('proj1', 51);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['..', 'SH-7Q2K9M'], expect.anything());
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="stakeholder-editor-key-value"]')!.textContent)
        .toContain('SH-7Q2K9M');
    });

    it('shows the not-found state, with no actions or sections, when the stakeholder read answers 404 (#525)', async () => {
      stakeholderServiceMock.getStakeholder.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="stakeholder-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Stakeholder not found');
      expect(el().querySelector('p-button')).toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-editor-load-error"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
    });

    // Background callers pass skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the entity would be its own bug.
    it('does not blank the form for a background reload', async () => {
      // Explicitly a non-user stakeholder: the default mock is the user type, whose Details step
      // renders username/team instead of the name field this test asserts on.
      stakeholderServiceMock.getStakeholder.mockResolvedValue(MOCK_STAKEHOLDER_NONUSER);
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (entity: unknown) => void = () => {};
      stakeholderServiceMock.getStakeholder.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reload = (comp as any).loadStakeholder(false);
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="stakeholder-name"]')).not.toBeNull();

      resolveGet(MOCK_STAKEHOLDER_NONUSER);
      await reload;
    });
  });

});

describe('userLabel (#392)', () => {
  it('drops the " [username]" suffix from a user stakeholder name', () => {
    expect(userLabel('Builtin Project User [project]', 'project')).toBe('Builtin Project User');
  });
  it('leaves a name without that suffix alone', () => {
    expect(userLabel('Alice', 'alice')).toBe('Alice');
    expect(userLabel('Bob [robert]', 'bob')).toBe('Bob [robert]');
  });
});
