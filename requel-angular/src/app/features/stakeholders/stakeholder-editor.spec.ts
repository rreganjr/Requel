import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { StakeholderEditorComponent } from './stakeholder-editor';
import { AnnouncerService } from '../../core/announcer.service';
import { CommandService } from '../../core/command.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { ProvenanceService } from '../../core/provenance.service';
import { StakeholderService } from '../../core/stakeholder.service';
import { StakeholderDto, userLabel } from '../../models/stakeholder';

const key = (entity: string, type: string) => `com.rreganjr.requel.project.${entity}[${type}]`;
const CATALOG = ['Goal', 'Story', 'UseCase', 'Scenario', 'Stakeholder'].flatMap(entityType =>
  ['Edit', 'Delete', 'Grant'].map(permissionType => ({ entityType, permissionType, permissionKey: key(entityType, permissionType) })));
const RULES = {
  implied: [{ granted: key('UseCase', 'Edit'), implied: key('Scenario', 'Edit'), reason: 'It edits its primary scenario.' }],
  ownedDeletes: [],
  grantKeys: Object.fromEntries(CATALOG.map(p => [p.permissionKey, key(p.entityType, 'Grant')])),
};

const MAYA: StakeholderDto = {
  id: 50, version: 4, name: 'Maya Chen [maya.chen]', type: 'user', createdBy: 'admin', entityKey: 'SH-7Q2K9M',
  goals: [{ id: 10, name: 'Keep fares accessible', entityType: 'Goal', entityKey: 'GO-7Q2K9M' }],
  userDetails: { username: 'maya.chen', teamName: 'Operations', emailAddress: 'maya.chen@example.com', phoneNumber: '617-555-0147',
    permissionKeys: [key('Goal', 'Edit'), key('Stakeholder', 'Edit')] },
  nonUserDetails: null,
};
const TRANSIT: StakeholderDto = {
  id: 51, version: 2, name: 'Transit operations', type: 'non-user', createdBy: 'admin', entityKey: 'SH-8Q2K9M',
  goals: [], userDetails: null, nonUserDetails: { text: 'Station attendants.\n\nAnd drivers.' },
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('StakeholderEditorComponent', () => {
  let paramMap$: BehaviorSubject<ParamMap>;
  let queryParamMap$: BehaviorSubject<ParamMap>;
  let events$: Subject<{ targetType: string; targetId: number; eventType?: string }>;
  /** What the person using the page can do, as "Goal Edit"; a signal, as the service's is. */
  const held = signal<ReadonlySet<string>>(new Set());
  const all = new Set([...CATALOG.map(p => `${p.entityType} ${p.permissionType}`), 'Project Grant']);
  const without = (...lacks: string[]) => new Set([...all].filter(p => !lacks.includes(p)));
  let service: Record<'getStakeholder' | 'getAvailablePermissions' | 'getPermissionRules' | 'listCandidates', ReturnType<typeof vi.fn>>;
  let execute: ReturnType<typeof vi.fn>;
  let permissions: Record<'loadForProject' | 'refresh', ReturnType<typeof vi.fn>>;
  let stream: Record<'addSubscription' | 'removeSubscription', ReturnType<typeof vi.fn>>;
  let announcer: Record<'announce' | 'announceThrottled', ReturnType<typeof vi.fn>>;
  let notifyTreeChanged: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<StakeholderEditorComponent>;
  let comp: StakeholderEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', stakeholderId: 'new-user' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    events$ = new Subject();
    held.set(all);
    service = {
      getStakeholder: vi.fn().mockResolvedValue(MAYA),
      getAvailablePermissions: vi.fn().mockResolvedValue(CATALOG),
      getPermissionRules: vi.fn().mockResolvedValue(RULES),
      listCandidates: vi.fn().mockResolvedValue([{ username: 'alice', name: 'Alice' }, { username: 'bob', name: null }]),
    };
    execute = vi.fn();
    permissions = { loadForProject: vi.fn().mockResolvedValue(undefined), refresh: vi.fn().mockResolvedValue(undefined) };
    stream = { addSubscription: vi.fn().mockResolvedValue(true), removeSubscription: vi.fn().mockResolvedValue(true) };
    announcer = { announce: vi.fn(), announceThrottled: vi.fn() };
    notifyTreeChanged = vi.fn();
    const can = (entity: string, type: string) => held().has(`${entity} ${type}`);

    TestBed.configureTestingModule({
      imports: [StakeholderEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$, queryParamMap: queryParamMap$, snapshot: { queryParams: {} } } },
        { provide: StakeholderService, useValue: service },
        { provide: CommandService, useValue: { execute } },
        { provide: ProjectService, useValue: { notifyTreeChanged } },
        { provide: ProvenanceService, useValue: { getEntitySources: vi.fn().mockResolvedValue([]) } },
        { provide: PermissionService, useValue: { ...permissions, hasPermission: can,
          canEdit: (e: string) => can(e, 'Edit'), canDelete: (e: string) => can(e, 'Delete') } },
        { provide: EventStreamService, useValue: { events$, ...stream } },
        { provide: AnnouncerService, useValue: announcer },
        { provide: MessageService, useValue: { add: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(StakeholderEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await flush();
    }
    fixture.detectChanges();
  }
  async function open(s: StakeholderDto, tab?: string): Promise<void> {
    service.getStakeholder.mockResolvedValue(s);
    queryParamMap$.next(convertToParamMap(tab ? { tab } : {}));
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: String(s.id) }));
    await settle();
  }
  async function openNew(kind: 'new-user' | 'new-nonuser'): Promise<void> {
    paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: kind }));
    await settle();
  }
  const el = () => fixture.nativeElement as HTMLElement;
  const byId = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const text = (id: string) => byId(id)?.textContent?.replace(/\s+/g, ' ').trim();
  const tabs = () => [...byId('stakeholder-editor-tabs')!.querySelectorAll('a')].map(a => a.textContent?.replace(/\s+/g, ' ').trim());
  const type = (control: 'teamName' | 'name' | 'text', value: string) => {
    comp.detailsForm.controls[control].setValue(value);
    comp.detailsForm.controls[control].markAsDirty();
  };
  const tick = (k: string, value = true) => comp.matrix.control(k).setValue(value);
  const inputs = (command: string) => execute.mock.calls.filter(c => c[0] === command).map(c => c[1]);
  /** Answers each save as the server does: with the change made and the next version, without the goals. */
  function serverSaves(start: StakeholderDto): void {
    let now = start;
    execute.mockImplementation(async (_command: string, input: Record<string, unknown>) => {
      now = { ...now, version: now.version + 1, goals: undefined, name: (input['name'] as string) ?? now.name,
        userDetails: now.userDetails && { ...now.userDetails, teamName: input['teamName'] as string | null,
          permissionKeys: (input['permissionKeys'] as string[]) ?? now.userDetails.permissionKeys },
        nonUserDetails: now.nonUserDetails && { text: input['text'] as string } };
      return { success: true, entity: now };
    });
  }
  const refused409 = { success: false, error: 'Stale', status: 409, code: 'STALE_VERSION', entity: null, violations: null };

  it('userLabel drops the username that follows a person\'s name (#392)', () => {
    expect(userLabel('Maya Chen [maya.chen]', 'maya.chen')).toBe('Maya Chen');
    expect(userLabel('Maya Chen', 'maya.chen')).toBe('Maya Chen');
  });

  describe('a project user\'s page', () => {
    it('opens on Details, with the account, the team in a form, and Project access and Goals beside it', async () => {
      await open(MAYA);
      expect(el().querySelector('h1')?.textContent?.trim()).toBe('Maya Chen');
      expect(text('stakeholder-type')).toBe('Project user');
      expect(text('stakeholder-header-team')).toBe('Operations');
      expect(tabs()).toEqual(['Details', 'Project access', 'Goals 1']);
      expect(text('stakeholder-username')).toBe('maya.chen');
      expect(text('stakeholder-email')).toBe('maya.chen@example.com');
      expect(text('stakeholder-phone')).toBe('617-555-0147');
      expect((byId('stakeholder-team') as HTMLInputElement).value).toBe('Operations');
      expect(byId('stakeholder-user')).toBeNull();
      expect(service.listCandidates).not.toHaveBeenCalled();
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('shows the team as text, no actions and a locked table to someone who cannot edit', async () => {
      held.set(new Set());
      await open(MAYA);
      expect(byId('stakeholder-edit-form')).toBeNull();
      expect(text('stakeholder-team-name')).toBe('Operations');
      expect(byId('stakeholder-delete')).toBeNull();
      await open(MAYA, 'access');
      expect(byId('stakeholder-save-access')).toBeNull();
      expect(comp.matrix.control(key('Goal', 'Edit')).disabled).toBe(true);
      await open(MAYA, 'goals');
      expect(byId('stakeholder-add-goal')).toBeNull();
      expect(byId('stakeholder-remove-goal')).toBeNull();
      expect(el().querySelector('[data-testid="stakeholder-goal-link"]')?.getAttribute('href')).toBe('/projects/proj1/goals/GO-7Q2K9M');
    });

    it('keeps the choice of item types in the address, and reads it from there', async () => {
      queryParamMap$.next(convertToParamMap({ tab: 'access', permissions: 'project' }));
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      await settle();
      expect(byId('stakeholder-permission-row-Stakeholder')).not.toBeNull();
      expect(byId('stakeholder-permission-row-Goal')).toBeNull();
      queryParamMap$.next(convertToParamMap({ tab: 'access', permissions: 'nonsense' }));
      await settle();
      expect(byId('stakeholder-permission-row-Goal')).not.toBeNull();
      vi.mocked(router.navigate).mockClear();
      comp.showGroup('all');
      await flush();
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: expect.objectContaining({ permissions: 'all' }) }));
    });
  });

  describe('two drafts and two saves', () => {
    beforeEach(() => serverSaves(MAYA));

    it('saves the team without the permissions, and keeps the unsaved ones', async () => {
      await open(MAYA);
      tick(key('Goal', 'Delete'));
      type('teamName', 'Customer experience');
      await comp.onSave();

      expect(inputs('EditUserStakeholder')).toEqual([
        { projectName: 'proj1', version: 4, username: 'maya.chen', teamName: 'Customer experience' }]);
      expect(comp.detailsForm.dirty).toBe(false);
      expect(comp.savedTeam()).toBe('Customer experience');
      expect(comp.matrix.changed()).toBe(true);
      expect(comp.matrix.selectedKeys()).toContain(key('Goal', 'Delete'));
      // The save's answer has no goals in it.
      expect(comp.goals()).toHaveLength(1);
      expect(comp.updateAvailable()).toBe(false);
      expect(permissions.refresh).not.toHaveBeenCalled();
    });

    it('saves every permission with the team as it was saved, and keeps the unsaved team', async () => {
      await open(MAYA);
      type('teamName', 'Not saved yet');
      tick(key('Goal', 'Delete'));
      await comp.onSaveAccess();

      const [sent] = inputs('EditUserStakeholder');
      expect(sent).toMatchObject({ version: 4, username: 'maya.chen', teamName: 'Operations' });
      expect((sent.permissionKeys as string[]).sort()).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit'), key('Stakeholder', 'Edit')]);
      expect(comp.matrix.changed()).toBe(false);
      expect(comp.detailsForm.dirty).toBe(true);
      expect(comp.detailsForm.controls.teamName.value).toBe('Not saved yet');
      expect(comp.savedTeam()).toBe('Operations');
      expect(permissions.refresh).toHaveBeenCalled();
    });

    it('sends the version the save before it answered with', async () => {
      await open(MAYA);
      type('teamName', 'Design');
      tick(key('Goal', 'Delete'));
      await comp.onSaveAccess();
      await comp.onSave();
      expect(inputs('EditUserStakeholder').map(i => i.version)).toEqual([4, 5]);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('sends the permissions that the table does not show', async () => {
      await open(MAYA, 'access');
      expect(byId('stakeholder-permission-row-Stakeholder')).toBeNull();
      tick(key('Story', 'Edit'));
      await comp.onSaveAccess();
      expect((inputs('EditUserStakeholder')[0].permissionKeys as string[]).sort())
        .toEqual([key('Goal', 'Edit'), key('Stakeholder', 'Edit'), key('Story', 'Edit')]);
    });

    it('clears the team', async () => {
      await open(MAYA);
      type('teamName', '  ');
      await comp.onSave();
      expect(inputs('EditUserStakeholder')[0]).toMatchObject({ teamName: null });
      expect(comp.savedTeam()).toBeNull();
      expect(comp.detailsForm.controls.teamName.value).toBe('');
    });

    it('lets only one save go at a time', async () => {
      let answer: (r: unknown) => void = () => undefined;
      execute.mockImplementation(() => new Promise(r => { answer = r; }));
      await open(MAYA);
      type('teamName', 'Design');
      tick(key('Goal', 'Delete'));
      const saving = comp.onSave();
      expect(comp.canSaveAccess()).toBe(false);
      await comp.onSaveAccess();
      expect(execute).toHaveBeenCalledTimes(1);

      // Typed while the save was on its way: that isn't saved yet.
      type('teamName', 'Design and research');
      answer({ success: true, entity: { ...MAYA, version: 5, goals: undefined, userDetails: { ...MAYA.userDetails!, teamName: 'Design' } } });
      await saving;
      expect(comp.detailsForm.controls.teamName.value).toBe('Design and research');
      expect(comp.canSave()).toBe(true);
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.canSaveAccess()).toBe(true);
    });

    it('has nothing to save after a box is ticked and unticked', async () => {
      await open(MAYA);
      tick(key('Goal', 'Delete'));
      expect(comp.canSaveAccess()).toBe(true);
      tick(key('Goal', 'Delete'), false);
      expect(comp.canSaveAccess()).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('a save that fails', () => {
    it('keeps the ticked boxes, and Retry repeats the save that failed', async () => {
      await open(MAYA, 'access');
      tick(key('Goal', 'Delete'));
      execute.mockResolvedValue({ success: false, error: 'Network error', status: 0, entity: null, violations: null });
      await comp.onSaveAccess();
      expect(comp.errorMessage()).toBe('Network error');
      expect(comp.retryable()).toBe(true);
      expect(comp.matrix.changed()).toBe(true);

      serverSaves(MAYA);
      comp.retrySave();
      await settle();
      expect(inputs('EditUserStakeholder').at(-1)!.permissionKeys).toContain(key('Goal', 'Delete'));
      expect(comp.errorMessage()).toBeNull();
      expect(comp.matrix.changed()).toBe(false);
    });

    it('shows why the server refused a permission', async () => {
      await open(MAYA);
      tick(key('Goal', 'Delete'));
      execute.mockResolvedValue({ success: false, error: 'You can\'t grant or remove: Goal[Delete]', status: 403, entity: null, violations: null });
      await comp.onSaveAccess();
      expect(comp.errorMessage()).toContain('You can\'t grant or remove');
      expect(comp.retryable()).toBe(false);
      expect(comp.matrix.changed()).toBe(true);
    });

    it('puts a refused name beside the field', async () => {
      await open(TRANSIT);
      type('name', 'Riders');
      execute.mockResolvedValue({ success: false, error: 'Validation failed', status: 400, entity: null,
        violations: [{ field: 'name', message: 'That name is taken.' }] });
      await comp.onSave();
      expect(comp.detailsForm.controls.name.errors).not.toBeNull();
      expect(comp.detailsForm.controls.name.value).toBe('Riders');
    });

    it('does not send a stakeholder without a name', async () => {
      await open(TRANSIT);
      type('name', '');
      await comp.onSave();
      expect(execute).not.toHaveBeenCalled();
      expect(comp.submitted()).toBe(true);
    });

    // A save sends every permission. With someone else's version and one's own old copy, it would undo theirs.
    it('after a conflict, saves its own change on top of what someone else granted and removed', async () => {
      await open(MAYA, 'access');
      tick(key('Goal', 'Delete'));
      execute.mockResolvedValueOnce(refused409);
      service.getStakeholder.mockResolvedValue({ ...MAYA, version: 7, userDetails: { ...MAYA.userDetails!, teamName: 'Design',
        permissionKeys: [key('Goal', 'Edit'), key('Story', 'Edit')] } });
      await comp.onSaveAccess();

      expect(comp.errorMessage()).toContain('nothing was saved. Your changes are still here');
      expect(comp.updateAvailable()).toBe(true);
      expect(permissions.refresh).toHaveBeenCalled();
      serverSaves({ ...MAYA, version: 7 });
      await comp.onSaveAccess();
      const sent = inputs('EditUserStakeholder').at(-1)!;
      expect(sent).toMatchObject({ version: 7, teamName: 'Design' });
      expect((sent.permissionKeys as string[]).sort()).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit'), key('Story', 'Edit')]);
      expect(comp.updateAvailable()).toBe(false);
    });

    it('says so when the latest version could not be read either', async () => {
      await open(MAYA);
      type('teamName', 'Design');
      execute.mockResolvedValue(refused409);
      service.getStakeholder.mockRejectedValue(new Error('down'));
      await comp.onSave();
      expect(comp.errorMessage()).toContain('could not be loaded');
      expect(comp.detailsForm.controls.teamName.value).toBe('Design');
    });
  });

  // #660, #631
  describe('a change made in another session', () => {
    async function changedElsewhere(s: StakeholderDto): Promise<void> {
      service.getStakeholder.mockResolvedValue(s);
      events$.next({ targetType: 'Stakeholder', targetId: s.id });
      await settle();
    }
    const elsewhere = (change: Partial<NonNullable<StakeholderDto['userDetails']>>): StakeholderDto =>
      ({ ...MAYA, version: 9, userDetails: { ...MAYA.userDetails!, ...change } });

    it('shows at once when nothing is unsaved', async () => {
      await open(MAYA);
      await changedElsewhere(elsewhere({ teamName: 'Design', permissionKeys: [key('Story', 'Edit')] }));
      expect(comp.detailsForm.controls.teamName.value).toBe('Design');
      expect(comp.matrix.selectedKeys()).toEqual([key('Story', 'Edit')]);
      expect(byId('stakeholder-update-banner')).toBeNull();
      expect(announcer.announceThrottled).toHaveBeenCalledWith('Stakeholder:50', 'This stakeholder was updated.');
    });

    it('keeps an unsaved team and says so; Reload takes the new one and keeps the unsaved permissions', async () => {
      await open(MAYA);
      type('teamName', 'My draft');
      tick(key('Goal', 'Delete'));
      await changedElsewhere(elsewhere({ teamName: 'Design' }));
      expect(comp.detailsForm.controls.teamName.value).toBe('My draft');
      expect(text('stakeholder-update-banner')).toContain('This stakeholder was changed elsewhere');

      await comp.reloadFromExternalChange();
      await settle();
      expect(comp.detailsForm.controls.teamName.value).toBe('Design');
      expect(comp.matrix.selectedKeys()).toContain(key('Goal', 'Delete'));
      expect(byId('stakeholder-update-banner')).toBeNull();
    });

    it('Reload drops unsaved permissions when those are what changed', async () => {
      await open(MAYA);
      tick(key('Goal', 'Delete'));
      type('teamName', 'My draft');
      await changedElsewhere(elsewhere({ permissionKeys: [key('Goal', 'Edit')] }));
      expect(comp.updateAvailable()).toBe(true);
      await comp.reloadFromExternalChange();
      expect(comp.matrix.selectedKeys()).toEqual([key('Goal', 'Edit')]);
      expect(comp.matrix.changed()).toBe(false);
      expect(comp.detailsForm.controls.teamName.value).toBe('My draft');
    });

    it('says nothing about a change that no unsaved change is affected by', async () => {
      await open(MAYA);
      type('teamName', 'My draft');
      await changedElsewhere({ ...elsewhere({ permissionKeys: [key('Story', 'Edit')] }), goals: [] });
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.goals()).toEqual([]);
      expect(comp.matrix.selectedKeys()).toEqual([key('Story', 'Edit')]);
    });

    it('stays quiet about the same change once it is dismissed, and speaks up about the next', async () => {
      await open(MAYA);
      type('teamName', 'My draft');
      await changedElsewhere(elsewhere({ teamName: 'Design' }));
      comp.keepDrafts();
      await changedElsewhere({ ...elsewhere({ teamName: 'Design' }), version: 10 });
      expect(comp.updateAvailable()).toBe(false);
      await changedElsewhere({ ...elsewhere({ teamName: 'Sales' }), version: 11 });
      expect(comp.updateAvailable()).toBe(true);
    });

    it('locks the boxes the user can no longer change, and leaves what they ticked', async () => {
      await open(MAYA);
      tick(key('Goal', 'Delete'));
      held.set(without('Goal Grant'));
      await settle();
      expect(comp.matrix.control(key('Goal', 'Delete')).disabled).toBe(true);
      expect(comp.matrix.control(key('Story', 'Edit')).enabled).toBe(true);
      expect(comp.matrix.selectedKeys()).toContain(key('Goal', 'Delete'));
    });

    it('turns into the page to read when the user has taken their own Stakeholder Edit away', async () => {
      serverSaves(MAYA);
      permissions.refresh.mockImplementation(async () => held.set(without('Stakeholder Edit')));
      await open(MAYA, 'access');
      tick(key('Stakeholder', 'Edit'), false);
      await comp.onSaveAccess();
      await settle();
      expect(byId('stakeholder-save-access')).toBeNull();
      expect(Object.values(comp.matrix.form.controls).every(c => c.disabled)).toBe(true);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('ignores another item\'s change, and says when this one is deleted', async () => {
      await open(MAYA);
      service.getStakeholder.mockClear();
      events$.next({ targetType: 'Goal', targetId: 50 });
      events$.next({ targetType: 'Stakeholder', targetId: 99 });
      events$.next({ targetType: 'Stakeholder', targetId: 50, eventType: 'TargetDeleted' });
      expect(service.getStakeholder).not.toHaveBeenCalled();
      expect(announcer.announce).toHaveBeenCalledWith('This stakeholder was deleted in another session.');
    });

    it('does not take a read that is older than the last save', async () => {
      serverSaves(MAYA);
      await open(MAYA);
      type('teamName', 'Design');
      await comp.onSave();
      await changedElsewhere(MAYA);
      expect(comp.savedTeam()).toBe('Design');
    });
  });

  describe('a stakeholder without a linked account', () => {
    it('lands on the form for someone who can edit, and has no Project access', async () => {
      await open(TRANSIT);
      expect(text('stakeholder-type')).toBe('No linked account');
      expect(tabs()).toEqual(['Details', 'Goals']);
      expect((byId('stakeholder-name') as HTMLInputElement).value).toBe('Transit operations');
      expect((byId('stakeholder-text') as HTMLTextAreaElement).value).toBe('Station attendants.\n\nAnd drivers.');
      expect(service.getAvailablePermissions).not.toHaveBeenCalled();

      // An address for a tab this one doesn't have.
      await open(TRANSIT, 'access');
      expect(byId('stakeholder-editor-panel-details')?.hidden).toBe(false);
    });

    it('lands on its description for anyone else, with the way to its goals', async () => {
      held.set(new Set());
      await open({ ...TRANSIT, goals: MAYA.goals });
      const reader = byId('stakeholder-reader')!;
      expect([...reader.querySelectorAll('.rq-prose p')].map(p => p.textContent)).toEqual(['Station attendants.', 'And drivers.']);
      expect(text('stakeholder-goals-summary')).toContain('1 linked goal');
      expect(byId('stakeholder-edit-form')).toBeNull();
      await open({ ...TRANSIT, nonUserDetails: { text: '' } });
      expect(text('stakeholder-reader-empty')).toBe('This stakeholder has no description yet.');
      expect(text('stakeholder-goals-summary')).toContain('0 linked goals');
    });

    it('saves the name and description', async () => {
      serverSaves(TRANSIT);
      await open(TRANSIT);
      type('name', 'Transit authority');
      await comp.onSave();
      expect(inputs('EditNonUserStakeholder')).toEqual([
        { projectName: 'proj1', version: 2, stakeholderId: 51, name: 'Transit authority', text: 'Station attendants.\n\nAnd drivers.' }]);
      await settle();
      expect(el().querySelector('h1')?.textContent?.trim()).toBe('Transit authority');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('goals', () => {
    const goal = { id: 11, name: 'Honor the daily fare cap', entityType: 'Goal' };

    it('adds one to either kind, updates the count, and keeps what is unsaved', async () => {
      for (const s of [MAYA, TRANSIT]) {
        await open(s, 'goals');
        const field = s.type === 'user' ? 'teamName' : 'name';
        type(field, 'My draft');
        execute.mockResolvedValue({ success: true, entity: { ...s, version: s.version + 1, goals: [...s.goals!, goal] } });
        service.getStakeholder.mockClear();
        await comp.onGoalSelected(goal);
        await settle();
        expect(execute).toHaveBeenLastCalledWith('AddGoalToGoalContainer',
          { projectName: 'proj1', goalContainerId: s.id, goalId: 11, containerType: 'Stakeholder' });
        expect(text('stakeholder-editor-count-goals')).toBe(String(s.goals!.length + 1));
        expect(comp.detailsForm.controls[field].value).toBe('My draft');
        expect(comp.updateAvailable()).toBe(false);
        // The answer has the goals and the version, so there is nothing to read again (#180).
        expect(service.getStakeholder).not.toHaveBeenCalled();
      }
    });

    it('removes one, and leaves out an answer older than what it has', async () => {
      await open(MAYA, 'goals');
      execute.mockResolvedValue({ success: true, entity: { ...MAYA, version: 6, goals: [] } });
      await comp.onRemoveGoal(MAYA.goals![0]);
      await settle();
      expect(byId('stakeholder-editor-count-goals')).toBeNull();
      expect(text('stakeholder-goals-empty')).toBe('No goals are linked to this stakeholder yet.');
      execute.mockResolvedValue({ success: true, entity: { ...MAYA, version: 5 } });
      await comp.onGoalSelected(goal);
      expect(comp.goals()).toEqual([]);
    });

    it('shows a failure, which the next success clears', async () => {
      await open(MAYA, 'goals');
      execute.mockResolvedValueOnce({ success: false, error: 'No such goal.' });
      await comp.onGoalSelected(goal);
      expect(comp.errorMessage()).toBe('No such goal.');
      execute.mockRejectedValueOnce(new Error('down'));
      await comp.onRemoveGoal(goal);
      expect(comp.errorMessage()).toBe('Failed to remove goal.');
      execute.mockResolvedValueOnce({ success: true, entity: { ...MAYA, version: 5 } });
      await comp.onGoalSelected(goal);
      expect(comp.errorMessage()).toBeNull();
    });
  });

  describe('loading', () => {
    it('shows the skeleton and no form until the stakeholder is here (#185)', async () => {
      let answer: (s: unknown) => void = () => undefined;
      service.getStakeholder.mockImplementation(() => new Promise(r => { answer = r; }));
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '51' }));
      await settle();
      expect(byId('stakeholder-editor-loading')).not.toBeNull();
      expect(byId('stakeholder-name')).toBeNull();
      answer(TRANSIT);
      await settle();
      expect(byId('stakeholder-editor-loading')).toBeNull();
      expect(byId('stakeholder-name')).not.toBeNull();
    });

    it('says when there is no such stakeholder, for a 404 and for an address that names none', async () => {
      service.getStakeholder.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '999' }));
      await settle();
      expect(byId('stakeholder-editor-not-found')).not.toBeNull();
      expect(byId('stakeholder-back')).toBeNull();
      service.getStakeholder.mockClear();
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: 'abc' }));
      await settle();
      expect(byId('stakeholder-editor-not-found')).not.toBeNull();
      expect(service.getStakeholder).not.toHaveBeenCalled();
    });

    it('offers to try again when it could not be read', async () => {
      service.getStakeholder.mockRejectedValue(new Error('down'));
      paramMap$.next(convertToParamMap({ name: 'proj1', stakeholderId: '50' }));
      await settle();
      expect(byId('stakeholder-editor-load-error')).not.toBeNull();
      service.getStakeholder.mockResolvedValue(MAYA);
      comp.retryLoad();
      await settle();
      expect(byId('stakeholder-edit-form')).not.toBeNull();
      permissions.loadForProject.mockRejectedValueOnce(new Error('down'));
      comp.retryLoad();
      await settle();
      expect(byId('stakeholder-editor-load-error')).not.toBeNull();
    });

    // Without the catalog there is no table, and a save from here would take every permission away.
    it('cannot save access when the permissions could not be read; the rest of the page works', async () => {
      service.getAvailablePermissions.mockRejectedValue(new Error('down'));
      await open(MAYA, 'access');
      expect(byId('stakeholder-permissions-unavailable')).not.toBeNull();
      expect(byId('stakeholder-save-access')).toBeNull();
      expect(comp.canSaveAccess()).toBe(false);
      service.getAvailablePermissions.mockResolvedValue(CATALOG);
      comp.retryPermissions();
      await settle();
      expect(byId('stakeholder-save-access')).not.toBeNull();
      expect(comp.matrix.selectedKeys().sort()).toEqual([key('Goal', 'Edit'), key('Stakeholder', 'Edit')]);
      expect(comp.matrix.changed()).toBe(false);
    });

    it('starts clean on the next stakeholder, follows that one, and drops a late answer for the last', async () => {
      await open(MAYA);
      expect(stream.addSubscription.mock.calls).toEqual([['Stakeholder', 50]]);
      let late: (r: unknown) => void = () => undefined;
      execute.mockImplementation(() => new Promise(r => { late = r; }));
      type('teamName', 'Design');
      tick(key('Goal', 'Delete'));
      void comp.onSave();

      await open(TRANSIT);
      late({ success: true, entity: { ...MAYA, version: 5 } });
      await settle();
      expect(comp.stakeholder()?.id).toBe(51);
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(comp.saving()).toBeNull();
      expect(stream.removeSubscription.mock.calls).toEqual([['Stakeholder', 50]]);
      expect(stream.addSubscription).toHaveBeenLastCalledWith('Stakeholder', 51);
      fixture.destroy();
      expect(stream.removeSubscription).toHaveBeenLastCalledWith('Stakeholder', 51);
    });
  });

  describe('the create wizard (#173)', () => {
    const step = (name = 'details') => ({ step: { key: name }, complete: vi.fn(), fail: vi.fn() });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const commit = async (s: ReturnType<typeof step>) => { await comp.onStepCommit(s as any); return s; };

    it('offers the people who can be added, a team and every permission (#390)', async () => {
      await openNew('new-user');
      expect(el().querySelector('h1')?.textContent?.trim()).toBe('Add a project user');
      expect(service.listCandidates).toHaveBeenCalledWith('proj1');
      expect(comp.userOptions()).toEqual([{ label: 'Alice', value: 'alice' }, { label: 'bob', value: 'bob' }]);
      expect(byId('stakeholder-permission-filter')).toBeNull();
      expect(el().querySelectorAll('[data-testid^="stakeholder-permission-row-"]')).toHaveLength(5);
      expect(byId('stakeholder-editor-tabs')).toBeNull();
    });

    it('creates a project user with the team and permissions together, then fixes who it is for', async () => {
      const alice = { ...MAYA, id: 60, version: 0, name: 'Alice [alice]', goals: undefined,
        userDetails: { ...MAYA.userDetails!, username: 'alice', teamName: 'Design', permissionKeys: [key('Goal', 'Edit')] } };
      execute.mockResolvedValue({ success: true, entity: alice });
      service.getStakeholder.mockResolvedValue({ ...alice, goals: [] });
      await openNew('new-user');
      comp.detailsForm.patchValue({ username: 'alice', teamName: 'Design' });
      tick(key('Goal', 'Edit'));
      expect((await commit(step())).complete).toHaveBeenCalled();
      expect(inputs('EditUserStakeholder')[0]).toEqual(
        { projectName: 'proj1', username: 'alice', teamName: 'Design', permissionKeys: [key('Goal', 'Edit')] });
      expect(notifyTreeChanged).toHaveBeenCalledTimes(1);
      expect(comp.detailsForm.controls.username.disabled).toBe(true);
      expect(comp.hasUnsavedChanges()).toBe(false);

      // Back to Details and on again is an edit, with the version it has now.
      type('teamName', 'Research');
      await commit(step());
      expect(inputs('EditUserStakeholder')[1]).toMatchObject({ username: 'alice', teamName: 'Research', version: 0,
        permissionKeys: [key('Goal', 'Edit')] });
      expect(notifyTreeChanged).toHaveBeenCalledTimes(1);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'stakeholders', 'SH-7Q2K9M']);
    });

    it('survives create, add a goal, back to Details, rename and Continue', async () => {
      let now = { ...TRANSIT, version: 0 };
      execute.mockImplementation(async (command: string, input: Record<string, unknown>) => {
        now = { ...now, version: now.version + 1, name: (input['name'] as string) ?? now.name,
          goals: command.startsWith('Add') ? MAYA.goals! : now.goals };
        return { success: true, entity: now };
      });
      service.getStakeholder.mockImplementation(async () => now);
      await openNew('new-nonuser');
      expect(el().querySelector('h1')?.textContent?.trim()).toBe('Add a stakeholder without a linked account');
      type('name', 'FASB');
      await commit(step());
      await comp.onGoalSelected(MAYA.goals![0]);
      type('name', 'FASB Renamed');
      const last = await commit(step());
      expect(last.fail).not.toHaveBeenCalled();
      expect(inputs('EditNonUserStakeholder')).toMatchObject([{ name: 'FASB' }, { name: 'FASB Renamed', version: 2, stakeholderId: 51 }]);
      expect((await commit(step('goals'))).complete).toHaveBeenCalled();
    });

    it('stays on the step with the reason when the save is refused', async () => {
      await openNew('new-nonuser');
      type('name', 'FASB');
      execute.mockResolvedValueOnce({ success: false, error: 'That name is taken.', status: 400, entity: null, violations: null });
      expect((await commit(step())).fail).toHaveBeenCalledWith('That name is taken.');
      execute.mockRejectedValueOnce(new Error('down'));
      expect((await commit(step())).fail).toHaveBeenCalledWith('Save failed.');
      expect(comp.isNew()).toBe(true);
    });

    it('says when the people or the permissions could not be loaded', async () => {
      service.listCandidates.mockRejectedValue(new Error('down'));
      await openNew('new-user');
      expect(comp.errorMessage()).toBe('Failed to load users.');
      service.listCandidates.mockResolvedValue([]);
      service.getAvailablePermissions.mockRejectedValue(new Error('down'));
      await openNew('new-user');
      expect(comp.errorMessage()).toBe('Failed to load permissions.');
    });

    it('goes back to the list when it is cancelled', async () => {
      await openNew('new-user');
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'stakeholders']);
    });
  });

  describe('Delete', () => {
    beforeEach(() => {
      const confirmation = fixture.debugElement.injector.get(ConfirmationService);
      vi.spyOn(confirmation, 'confirm').mockImplementation(c => { c.accept?.(); return confirmation; });
    });

    it('asks, deletes that version, and leaves without asking about unsaved changes', async () => {
      await open(MAYA);
      type('teamName', 'Design');
      tick(key('Goal', 'Delete'));
      execute.mockResolvedValue({ success: true });
      comp.onDelete();
      await flush();
      expect(execute).toHaveBeenCalledWith('DeleteStakeholder', { projectName: 'proj1', stakeholderId: 50, version: 4 });
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'stakeholders']);
    });

    it('stays, with the reason, when it is refused', async () => {
      await open(MAYA);
      execute.mockResolvedValueOnce({ success: false, error: 'It is the last owner.' });
      comp.onDelete();
      await flush();
      expect(comp.errorMessage()).toBe('It is the last owner.');
      execute.mockRejectedValueOnce(new Error('down'));
      comp.onDelete();
      await flush();
      expect(comp.errorMessage()).toBe('An unexpected error occurred.');
    });
  });
});
