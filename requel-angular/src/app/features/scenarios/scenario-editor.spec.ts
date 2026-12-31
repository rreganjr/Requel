import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { By } from '@angular/platform-browser';
import { provideRouter, ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ActorService } from '../../core/actor.service';
import { CommandService } from '../../core/command.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { ScenarioService } from '../../core/scenario.service';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ScenarioEditorComponent } from './scenario-editor';
import { SequenceRow, insertAt, moveRow, newRow, replaceRow } from './step-sequence';

const MOCK_STEPS = [
  { id: 1, name: 'User opens login page', text: null, scenarioType: 'Primary', isScenario: false, entityKey: 'SP-STEP01' },
  { id: 2, name: 'User submits credentials', text: null, scenarioType: 'Primary', isScenario: false, entityKey: 'SP-STEP02' },
];

const MOCK_SCENARIO = {
  id: 15, version: 0, name: 'Login Flow', text: 'The login scenario.', entityKey: 'SC-LOGIN1',
  scenarioType: 'Primary', steps: MOCK_STEPS, createdBy: null, referencedBy: [],
};

const USAGE = MOCK_STEPS.map(s => ({ ...s, usedIn: 1, openIssues: 0 }));
const flush = () => new Promise(r => setTimeout(r, 0));

describe('ScenarioEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let events$: Subject<{ targetType: string; targetId: number; eventType?: string }>;
  let scenarioService: Record<'getScenario' | 'listSteps' | 'listScenarios' | 'getStep' | 'nameTakenBy', ReturnType<typeof vi.fn>>;
  let execute: ReturnType<typeof vi.fn>;
  let permissions: Record<'loadForProject' | 'canEdit' | 'canDelete', ReturnType<typeof vi.fn>>;
  let stream: Record<string, unknown>;
  let fixture: ComponentFixture<ScenarioEditorComponent>;
  let comp: ScenarioEditorComponent;
  let router: Router;

  const el = () => fixture.nativeElement as HTMLElement;
  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const all = (id: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  const texts = (id: string) => all(id).map(e => e.textContent!.replace(/\s+/g, ' ').trim());
  const edit = (i: number, change: Partial<SequenceRow['content']>) => {
    const row = comp.rows()[i];
    comp.rows.set(replaceRow(comp.rows(), row.uid, { ...row, content: { ...row.content, ...change } }));
  };
  const addNew = (name: string, at = comp.rows().length) => {
    comp.rows.set(insertAt(comp.rows(), at, newRow({ who: '', name, type: 'Primary', text: '' })));
    fixture.detectChanges();
  };
  const sent = (n = -1) => execute.mock.calls.filter(c => c[0] === 'EditScenario').at(n)![1];

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', scenarioId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    events$ = new Subject();
    scenarioService = {
      getScenario: vi.fn().mockResolvedValue(MOCK_SCENARIO), listSteps: vi.fn().mockResolvedValue(USAGE),
      listScenarios: vi.fn().mockResolvedValue([]), getStep: vi.fn().mockResolvedValue({ usedIn: [] }),
      nameTakenBy: vi.fn().mockResolvedValue(null),
    };
    execute = vi.fn().mockResolvedValue({ success: true, entity: MOCK_SCENARIO });
    permissions = { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: vi.fn().mockReturnValue(true), canDelete: vi.fn().mockReturnValue(true) };
    stream = { events$: events$.asObservable(), addSubscription: vi.fn().mockResolvedValue(undefined), removeSubscription: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      imports: [ScenarioEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: Location, useValue: { back: vi.fn() } },
        { provide: ScenarioService, useValue: scenarioService },
        { provide: CommandService, useValue: { execute } },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissions },
        { provide: EventStreamService, useValue: stream },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ActorService, useValue: { listActors: vi.fn().mockResolvedValue([{ id: 1, name: 'User' }, { id: 2, name: 'Clerk' }]) } },
      ],
    });
    fixture = TestBed.createComponent(ScenarioEditorComponent);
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

  async function open(query: Record<string, string> = {}, scenario: object = MOCK_SCENARIO, id = '15'): Promise<void> {
    scenarioService.getScenario.mockResolvedValue(scenario);
    execute.mockResolvedValue({ success: true, entity: { ...scenario, version: 1 } });
    queryParamMap$.next(convertToParamMap(query));
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: id }));
    await settle();
  }

  function confirmAll(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockImplementation((c: any) => c.accept());
  }

  describe('the page (#628)', () => {
    it('opens on Steps, with Details, Used in and Notes & issues beside it', async () => {
      await open();
      expect(texts('scenario-step-name')).toEqual(['User opens login page', 'User submits credentials']);
      expect([...el().querySelectorAll('.rq-tabs a')].map(a => a.textContent!.trim())).toEqual(['Steps', 'Details', 'Used in', 'Notes & issues']);
      expect(el().querySelector('.rq-tabs [aria-current]')!.textContent).toContain('Steps');
      expect(q('scenario-name')).toBeNull();
      expect(q('scenario-editor-key-value')!.textContent!.trim()).toBe('SC-LOGIN1');
      expect(q('scenario-header-type')!.textContent!.trim()).toBe('Primary');
    });

    it('Details has the fields, and feeds the Terms used row what is typed (#506)', async () => {
      await open({ tab: 'details' });
      comp.detailsForm.controls.name.setValue('Speed up the Host');
      const text = q('scenario-text') as HTMLTextAreaElement;
      expect(text.value).toBe('The login scenario.');
      text.value = 'The Host ends the video room';
      text.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
      expect(row.projectName()).toBe('proj1');
      expect(row.name()).toBe('Speed up the Host');
      expect(row.text()).toBe('The Host ends the video room');
    });

    // #387: Review with AI is bound to the entity and told about unsaved changes, on either tab.
    it('puts Review with AI on Details, off while there are unsaved changes', async () => {
      await open({ tab: 'details' });
      const button = fixture.debugElement.query(By.directive(AiReviewButtonComponent)).componentInstance as AiReviewButtonComponent;
      expect(button.entityType()).toBe('Scenario');
      expect(button.entityId()).toBe(15);
      expect(button.dirty()).toBe(false);
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      fixture.detectChanges();
      expect(button.dirty()).toBe(true);
    });

    it('someone who cannot edit reads the steps and the description, with nothing to save', async () => {
      permissions.canEdit.mockReturnValue(false);
      permissions.canDelete.mockReturnValue(false);
      await open();
      expect(texts('scenario-step-name')).toHaveLength(2);
      for (const id of ['scenario-save', 'scenario-copy', 'scenario-delete', 'scenario-add-step', 'scenario-add-sub', 'scenario-step-menu',
        'scenario-step-drag-handle']) {
        expect(q(id), id).toBeNull();
      }
      queryParamMap$.next(convertToParamMap({ tab: 'details' }));
      await settle();
      expect(q('scenario-reader')!.textContent).toContain('The login scenario.');
      expect(q('scenario-name')).toBeNull();
    });

    it('goes back to the Scenarios list as it was', async () => {
      vi.spyOn(history, 'state', 'get').mockReturnValue({ listUrl: '/projects/proj1/scenarios?q=log', navigationId: 2 });
      await open();
      vi.restoreAllMocks();
      expect(q('scenario-back')!.getAttribute('href')).toBe('/projects/proj1/scenarios?q=log');
    });

    it('says what it is a scenario for: the use case, or how many', async () => {
      await open({}, { ...MOCK_SCENARIO, primaryOf: [{ entityType: 'UseCase', id: 5, name: 'Sign in' }] });
      expect(q('scenario-header-use-case')!.textContent).toContain('Sign in');
      await open({}, { ...MOCK_SCENARIO, primaryOf: [{ entityType: 'UseCase', id: 5, name: 'Sign in' }],
        referencedBy: [{ entityType: 'UseCase', id: 6, name: 'Sign out' }, { entityType: 'Story', id: 7, name: 'A story' }] }, '16');
      expect(q('scenario-header-use-case')!.textContent).toContain('2 use cases');
    });
  });

  describe('loading', () => {
    it('is a new scenario with no steps for "new"', async () => {
      await settle();
      expect(comp.isNew()).toBe(true);
      expect(comp.rows()).toEqual([]);
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(q('scenario-wizard')).not.toBeNull();
    });

    it('shows a retryable error when the read fails, and recovers', async () => {
      scenarioService.getScenario.mockRejectedValueOnce(new Error('Network error'));
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      await settle();
      expect(comp.loadError()).toBe('Failed to load scenario.');
      comp.retryLoad();
      await settle();
      expect(comp.loadError()).toBeNull();
      expect(comp.scenarioName()).toBe('Login Flow');
    });

    it('shows the not-found state, with no actions or sections, when the read answers 404 (#525)', async () => {
      scenarioService.getScenario.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '999999' }));
      await settle();
      expect(q('scenario-editor-not-found')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Scenario not found');
      for (const id of ['scenario-save', 'scenario-delete', 'scenario-back', 'scenario-step-list']) expect(q(id), id).toBeNull();
      expect(q('scenario-editor-not-found-list')!.getAttribute('href')).toBe('/projects/proj1/scenarios');
    });

    it('#648: opens by key, and reads by the id after that', async () => {
      await open({}, MOCK_SCENARIO, 'SC-LOGIN1');
      expect(scenarioService.getScenario).toHaveBeenLastCalledWith('proj1', 'SC-LOGIN1');
      await comp.onIssueResolved();
      expect(scenarioService.getScenario).toHaveBeenLastCalledWith('proj1', 15);
    });

    it('keeps nothing of one scenario when another opens in the same page', async () => {
      await open();
      addNew('Never saved');
      comp.detailsForm.controls.name.setValue('Never saved');
      comp.detailsForm.markAsDirty();
      await open({}, { ...MOCK_SCENARIO, id: 16, name: 'Logout', steps: [] }, '16');
      expect(comp.detailsForm.controls.name.value).toBe('Logout');
      expect(comp.rows()).toEqual([]);
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(stream['removeSubscription']).toHaveBeenCalledWith('Scenario', 15);
      expect(stream['addSubscription']).toHaveBeenLastCalledWith('Scenario', 16);
    });
  });

  describe('saving', () => {
    it('is off until something changes, and off again once it is changed back', async () => {
      await open();
      expect(comp.canSave()).toBe(false);
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      expect(comp.canSave()).toBe(true);
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      expect(comp.canSave()).toBe(false);
    });

    it('sends a new order as references, with the version', async () => {
      await open();
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      expect(await comp.onSave()).toBe(true);
      expect(sent()).toEqual({ projectName: 'proj1', scenarioId: 15, version: 0, name: 'Login Flow', text: 'The login scenario.',
        scenarioTypeName: 'Primary', actorRole: 'NONE', steps: [{ stepId: 2, isScenario: false }, { stepId: 1, isScenario: false }] });
    });

    it('leaves the steps out when only the details changed, and clears a description with an empty text (#316)', async () => {
      await open();
      comp.detailsForm.controls.text.setValue('');
      comp.detailsForm.markAsDirty();
      await comp.onSave();
      expect(sent().text).toBe('');
      expect('steps' in sent()).toBe(false);
    });

    it('takes the ids of new steps from the answer, so they are not sent as new again', async () => {
      await open();
      addNew('User logs out');
      execute.mockResolvedValue({ success: true, entity: { ...MOCK_SCENARIO, version: 4,
        steps: [...MOCK_STEPS, { id: 77, name: 'User logs out', text: null, scenarioType: 'Primary', isScenario: false, entityKey: 'SP-STEP77' }] } });
      await comp.onSave();
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2, 77]);
      expect(comp.hasUnsavedChanges()).toBe(false);
      comp.rows.set(moveRow(comp.rows(), 2, 0));
      await comp.onSave();
      expect(sent().version).toBe(4);
      expect(sent().steps[0]).toEqual({ stepId: 77, isScenario: false });
    });

    it('keeps what is changed while a save is on its way', async () => {
      await open();
      addNew('User logs out');
      let answer!: (r: object) => void;
      execute.mockReturnValue(new Promise(r => answer = r));
      const saving = comp.onSave();
      comp.detailsForm.controls.name.setValue('Typed meanwhile');
      comp.detailsForm.markAsDirty();
      addNew('User closes the tab');
      answer({ success: true, entity: { ...MOCK_SCENARIO, version: 1,
        steps: [...MOCK_STEPS, { id: 77, name: 'User logs out', text: null, scenarioType: 'Primary', isScenario: false }] } });
      await saving;
      expect(comp.detailsForm.controls.name.value).toBe('Typed meanwhile');
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2, 77, null]);
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('a read that comes while a save is on its way waits for the answer, and is made again', async () => {
      await open();
      addNew('User logs out');
      let answer!: (r: object) => void;
      execute.mockReturnValue(new Promise(r => answer = r));
      const saved = { ...MOCK_SCENARIO, version: 1, steps: [...MOCK_STEPS, { ...MOCK_STEPS[0], id: 77, name: 'User logs out' }] };
      const saving = comp.onSave();
      scenarioService.getScenario.mockResolvedValue({ ...saved, version: 2, text: 'Someone else, after this' });
      events$.next({ targetType: 'Scenario', targetId: 15 });
      await settle();
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2, null]);
      answer({ success: true, entity: saved });
      await saving;
      await settle();
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2, 77]);
      expect(comp.detailsForm.controls.text.value).toBe('Someone else, after this');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('goes to Details when the name there is what is wrong', async () => {
      await open();
      comp.detailsForm.controls.name.setValue('');
      comp.detailsForm.markAsDirty();
      expect(comp.canSave()).toBe(true);
      expect(await comp.onSave()).toBe(false);
      expect(execute).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: 'details' } }));
    });

    it('checks where the steps are used again after a save', async () => {
      await open();
      const before = scenarioService.listSteps.mock.calls.length;
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      await comp.onSave();
      expect(scenarioService.listSteps.mock.calls.length).toBe(before + 1);
    });
  });

  describe('a refused save', () => {
    const refuse = (more: object) => execute.mockResolvedValue({ success: false, violations: null, ...more });

    it('for a stale version keeps the draft, takes the new version and offers to reload (#185)', async () => {
      await open();
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      comp.detailsForm.controls.name.setValue('My rename');
      comp.detailsForm.markAsDirty();
      refuse({ status: 409, code: 'STALE_VERSION', error: 'Conflict' });
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 9, name: 'Renamed elsewhere' });
      expect(await comp.onSave()).toBe(false);
      expect(comp.errorMessage()).toContain('changed elsewhere, so nothing was saved');
      expect(comp.updateAvailable()).toBe(true);
      expect(comp.detailsForm.controls.name.value).toBe('My rename');
      expect(comp.rows().map(r => r.stepId)).toEqual([2, 1]);

      execute.mockResolvedValue({ success: true, entity: { ...MOCK_SCENARIO, version: 10 } });
      await comp.onSave();
      expect(sent().version).toBe(9);
    });

    it('saved again puts back nothing of the half that wasn\'t touched', async () => {
      await open();
      comp.detailsForm.controls.text.setValue('My description');
      comp.detailsForm.markAsDirty();
      refuse({ status: 409, code: 'STALE_VERSION', error: 'Conflict' });
      const added = { ...MOCK_STEPS[0], id: 30, name: 'Someone else\'s step', entityKey: 'SP-ELSE30' };
      const now = { ...MOCK_SCENARIO, version: 9, name: 'Renamed elsewhere', steps: [...MOCK_STEPS, added] };
      scenarioService.getScenario.mockResolvedValue(now);
      await comp.onSave();
      fixture.detectChanges();
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2, 30]);
      expect(q('scenario-steps-unsaved')).toBeNull();
      expect(comp.updateAvailable()).toBe(false);

      execute.mockResolvedValue({ success: true, entity: { ...now, version: 10, text: 'My description' } });
      await comp.onSave();
      expect(sent()).toMatchObject({ version: 9, name: 'Renamed elsewhere', text: 'My description' });
      expect('steps' in sent()).toBe(false);
    });

    it('saved again has the other changes to the steps with it, and the new name', async () => {
      await open();
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      addNew('Mine');
      const added = { ...MOCK_STEPS[0], id: 30, name: 'Someone else\'s step', entityKey: 'SP-ELSE30' };
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 9, name: 'Renamed elsewhere', steps: [MOCK_STEPS[0], added] });
      events$.next({ targetType: 'Scenario', targetId: 15 });
      await settle();
      expect(comp.updateAvailable()).toBe(true);
      await comp.onSave();
      expect(sent()).toMatchObject({ version: 9, name: 'Renamed elsewhere' });
      expect(sent().steps).toEqual([{ stepId: 1, isScenario: false }, { stepId: 30, isScenario: false }, expect.objectContaining({ name: 'Mine' })]);
    });

    it('for a step deleted elsewhere says which one to remove', async () => {
      await open();
      comp.rows.set(moveRow(comp.rows(), 0, 1));
      scenarioService.listSteps.mockResolvedValue([USAGE[0]]);
      refuse({ status: 404, code: 'NOT_FOUND', error: 'Step not found: 2' });
      await comp.onSave();
      expect(comp.errorMessage()).toBe('User submits credentials is no longer in the project. Remove it from the steps, then save again.');
    });

    it('for a step name that is taken uses the page\'s words, not the ones for callers of the API (#483)', async () => {
      await open();
      addNew('Download the receipt');
      scenarioService.listSteps.mockResolvedValue([...USAGE, { id: 40, name: 'download the receipt', usedIn: 1, openIssues: 0 }]);
      refuse({ status: 409, code: 'CONFLICT', error: 'The name conflicts with an existing Step: ... send its id as stepId' });
      await comp.onSave();
      expect(comp.errorMessage()).toBe("Another step in this project is already named 'download the receipt'. Reuse it, or choose a different name.");
    });

    it('for the scenario\'s own name says so on Details', async () => {
      await open();
      comp.detailsForm.controls.name.setValue('Pay the fine');
      comp.detailsForm.markAsDirty();
      scenarioService.nameTakenBy.mockResolvedValue('scenario');
      refuse({ status: 409, code: 'CONFLICT', error: 'The name conflicts with an existing Scenario: ...' });
      await comp.onSave();
      expect(scenarioService.nameTakenBy).toHaveBeenCalledWith('proj1', 'Pay the fine', 15);
      expect(comp.errorMessage()).toBe("Another scenario in this project is already named 'Pay the fine'. Choose a different name.");
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: 'details' } }));
    });

    it('for anything else shows the server\'s message and reads nothing again (#482)', async () => {
      await open();
      addNew('A brand new step');
      scenarioService.getScenario.mockClear();
      refuse({ status: 409, code: 'CONFLICT', error: 'Something else conflicted.' });
      await comp.onSave();
      expect(comp.errorMessage()).toBe('Something else conflicted.');
      expect(scenarioService.getScenario).not.toHaveBeenCalled();
      expect(comp.saving()).toBe(false);
      refuse({ status: 0, error: 'Network error' });
      await comp.onSave();
      expect(comp.retryable()).toBe(true);
    });

    it('for a copy whose shared step changed says so, and shows what can be done about it', async () => {
      const shared = [USAGE[0], { ...USAGE[1], usedIn: 2 }];
      scenarioService.listSteps.mockResolvedValue(shared);
      await open();
      const row = comp.rows()[1];
      const copy = { ...newRow({ ...row.content, name: 'User sends a code' }), copyOf: { id: 2, name: row.content.name, row } };
      comp.rows.set(replaceRow(comp.rows(), row.uid, copy));
      scenarioService.listSteps.mockResolvedValue(USAGE);
      refuse({ status: 409, code: 'SHARED_STEP_CHANGED', error: 'No other scenario uses the step any more. Nothing was saved.' });
      await comp.onSave();
      fixture.detectChanges();
      expect(sent().steps[1]).toMatchObject({ stepId: null, name: 'User sends a code', copyOfStepId: 2 });
      expect(comp.errorMessage()).toContain('Nothing was saved.');
      expect(q('scenario-copy-problem')!.textContent).toContain('would delete it');
      q('scenario-copy-cancel')!.querySelector('button')!.click();
      fixture.detectChanges();
      expect(comp.rows().map(r => r.stepId)).toEqual([1, 2]);
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(q('scenario-copy-problem')).toBeNull();
    });
  });

  describe('changes from elsewhere', () => {
    it('are taken while there is nothing unsaved', async () => {
      await open();
      const uids = comp.rows().map(r => r.uid);
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 2, steps: [MOCK_STEPS[1], MOCK_STEPS[0]] });
      events$.next({ targetType: 'Scenario', targetId: 15 });
      await settle();
      expect(comp.rows().map(r => r.stepId)).toEqual([2, 1]);
      expect(comp.rows().map(r => r.uid)).toEqual([uids[1], uids[0]]);
      expect(comp.updateAvailable()).toBe(false);
    });

    it('leave unsaved changes there, on top of them, and offer to reload; reloading drops them', async () => {
      await open();
      addNew('Mine');
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 2, steps: [MOCK_STEPS[1]] });
      events$.next({ targetType: 'Scenario', targetId: 15 });
      await settle();
      expect(comp.rows().map(r => r.content.name)).toEqual(['User submits credentials', 'Mine']);
      expect(q('scenario-update-banner')).not.toBeNull();
      await comp.reloadFromExternalChange();
      expect(comp.rows().map(r => r.stepId)).toEqual([2]);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('that touch nothing a save would overwrite give no warning', async () => {
      await open();
      addNew('Mine');
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 2, referencedBy: [{ entityType: 'UseCase', id: 5, name: 'Buy' }] });
      events$.next({ targetType: 'Scenario', targetId: 15 });
      await settle();
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.referrers()).toHaveLength(1);
      events$.next({ targetType: 'Scenario', targetId: 99 });
      events$.next({ targetType: 'Goal', targetId: 15 });
      expect(scenarioService.getScenario).toHaveBeenCalledTimes(2);
    });

    it('reads the scenario again after an issue on it is resolved, e.g. a merge dropped a step (#486)', async () => {
      await open();
      scenarioService.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, version: 3, steps: [MOCK_STEPS[0]] });
      await comp.onIssueResolved();
      expect(comp.rows().map(r => r.stepId)).toEqual([1]);
    });
  });

  it('Copy goes to the copy, and Delete to the list', async () => {
    await open();
    confirmAll();
    execute.mockResolvedValue({ success: true, entity: { id: 99 } });
    comp.onCopy();
    await flush();
    expect(execute).toHaveBeenCalledWith('CopyScenario', { projectName: 'proj1', scenarioId: 15 });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios', 99]);
    addNew('Never saved');
    comp.onDelete();
    await flush();
    expect(execute).toHaveBeenCalledWith('DeleteScenario', expect.objectContaining({ scenarioId: 15 }));
    expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'scenarios']);
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('a refused delete shows the server\'s reason, not "Validation failed" (#486)', async () => {
    await open();
    confirmAll();
    execute.mockResolvedValue({ success: false, status: 422, error: 'Validation failed',
      violations: [{ field: null, message: 'validation failed: It is the primary scenario of Buy.' }] });
    comp.onDelete();
    await flush();
    expect(comp.errorMessage()).toBe('It is the primary scenario of Buy.');
  });

  describe('used in (#578)', () => {
    const withReferrers = {
      ...MOCK_SCENARIO,
      primaryOf: [{ entityType: 'UseCase', id: 5, name: 'Buy' }],
      referencedBy: [{ entityType: 'UseCase', id: 6, name: 'Return' }, { entityType: 'Story', id: 5, name: 'Check out' }],
    };

    it('lists the use cases it is the primary scenario of, with no remove', async () => {
      await open({ tab: 'used' }, withReferrers);
      const rows = all('scenario-referrer-row');
      expect(rows.map(r => r.querySelector('.rq-rel-row-meta')?.textContent?.trim())).toEqual(['Use case (primary scenario)', 'Use case', 'Story']);
      expect(rows.map(r => !!r.querySelector('[data-testid="scenario-remove-referrer"]'))).toEqual([false, true, true]);
      expect(rows[2].querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/stories/5');
      expect(comp.existingReferrerIds()).toEqual([5, 6]);
    });

    it('removes a story with RemoveScenarioFromStory and a use case with RemoveScenarioFromUseCase', async () => {
      await open({ tab: 'used' }, withReferrers);
      await comp.onRemoveReferrer({ entityType: 'Story', id: 5, name: 'Check out' });
      expect(execute).toHaveBeenCalledWith('RemoveScenarioFromStory', { projectName: 'proj1', storyId: 5, scenarioId: 15 });
      await comp.onRemoveReferrer({ entityType: 'UseCase', id: 6, name: 'Return' });
      expect(execute).toHaveBeenCalledWith('RemoveScenarioFromUseCase', { projectName: 'proj1', useCaseId: 6, scenarioId: 15 });
      await comp.onReferrerSelected({ entityType: 'UseCase', id: 8, name: 'Pay' });
      expect(execute).toHaveBeenCalledWith('AddScenarioToUseCase', { projectName: 'proj1', useCaseId: 8, scenarioId: 15 });
    });
  });

  describe('the wizard (#173)', () => {
    const commit = async (key: string) => {
      const request = { step: { key }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      return request;
    };

    // Every accepted save bumps the version. Holding the one captured at step 1 would make coming back
    // to Details and continuing again a 409.
    it('reads the version from every answer, and the details from the form', async () => {
      await settle();
      let version = 1;
      execute.mockImplementation(async (_: string, input: { steps?: { name?: string }[] }) => ({ success: true,
        entity: { ...MOCK_SCENARIO, name: 'Created', version: version++,
          steps: version > 2 || input.steps ? [{ id: 7, name: 'Step one', text: null, scenarioType: 'Primary', isScenario: false }] : [] } }));
      comp.detailsForm.controls.name.setValue('Created');
      expect((await commit('details')).complete).toHaveBeenCalled();
      addNew('Step one');
      expect((await commit('steps')).complete).toHaveBeenCalled();
      comp.detailsForm.controls.name.setValue('Renamed');
      expect((await commit('details')).fail).not.toHaveBeenCalled();
      expect(execute.mock.calls.map(c => c[1].version)).toEqual([undefined, 1, 2]);
      expect(sent(1).steps).toEqual([expect.objectContaining({ stepId: null, name: 'Step one' })]);
      expect(sent().name).toBe('Renamed');
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios', 'SC-LOGIN1']);
    });

    it('says why a step was refused, and stays on it', async () => {
      await settle();
      comp.detailsForm.controls.name.setValue('');
      expect((await commit('details')).fail).toHaveBeenCalledWith('Please fix the highlighted fields.');
      comp.detailsForm.controls.name.setValue('Login Flow');
      scenarioService.nameTakenBy.mockResolvedValue('scenario');
      execute.mockResolvedValue({ success: false, status: 409, code: 'CONFLICT', error: 'The name conflicts ...', violations: null });
      const request = await commit('details');
      expect(request.complete).not.toHaveBeenCalled();
      expect(request.fail).toHaveBeenCalledWith("Another scenario in this project is already named 'Login Flow'. Choose a different name.");
      comp.scenarioId = 15;
      execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'Conflict' });
      expect((await commit('details')).fail).toHaveBeenCalledWith(expect.stringContaining('changed elsewhere'));
    });

    it('a scenario started from a story is named for it and realizes it once created (#578)', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (TestBed.inject(ActivatedRoute) as any).snapshot = {
        queryParamMap: convertToParamMap({ story: '20', scenarioName: 'User logs in' }) };
      await settle();
      expect(comp.detailsForm.controls.name.value).toBe('User logs in');
      expect((await commit('details')).complete).toHaveBeenCalled();
      expect(execute).toHaveBeenCalledWith('AddScenarioToStory', { projectName: 'proj1', storyId: 20, scenarioId: 15 });
      await commit('details');
      expect(execute.mock.calls.filter(c => c[0] === 'AddScenarioToStory')).toHaveLength(1);
    });
  });

  describe('actor roles (#468)', () => {
    const ROLE_SCENARIO = {
      ...MOCK_SCENARIO, name: 'ends a room', actorRole: 'PRIMARY_ACTOR',
      displayName: 'Operator ends a room', primaryActorName: 'Operator',
      readsIn: [{ useCaseId: 5, useCaseName: 'Run a session', primaryActorName: 'Operator', readsAs: 'Operator ends a room' }],
      steps: [
        { id: 1, name: 'ends the room', text: null, scenarioType: 'Primary', isScenario: false, actorRole: 'PRIMARY_ACTOR' },
        { id: 2, name: 'logs the end', text: null, scenarioType: 'Primary', isScenario: false, actorRole: 'SYSTEM' },
        { id: 4, name: 'Clerk tidies up', text: null, scenarioType: 'Primary', isScenario: false },
        { id: 9, name: 'closes the session', text: null, scenarioType: 'Primary', isScenario: true, actorRole: 'PRIMARY_ACTOR' },
      ],
    };

    it('shows who does each step over what they do, in this scenario\'s use cases', async () => {
      await open({}, ROLE_SCENARIO);
      expect(comp.scenarioName()).toBe('Operator ends a room');
      expect(comp.roleChoices().map(c => c.label)).toEqual(['In the wording', 'Primary actor (Operator)', 'The system', 'Clerk', 'User']);
      expect(texts('scenario-step-actor')).toEqual(['Operator', 'The system', 'Operator']);
      expect(texts('scenario-step-name')).toEqual(['Ends the room', 'Logs the end', 'Clerk tidies up']);
      expect(texts('scenario-step-link')).toEqual(['Closes the session']);
    });

    it('sends a role that was changed, and leaves the others alone', async () => {
      await open({}, ROLE_SCENARIO);
      edit(2, { who: 'NAMED:Clerk', name: 'tidies up' });
      comp.detailsForm.controls.who.setValue('');
      comp.detailsForm.markAsDirty();
      await comp.onSave();
      expect(sent().actorRole).toBe('NONE');
      expect(sent().steps).toEqual([{ stepId: 1, isScenario: false }, { stepId: 2, isScenario: false },
        { stepId: 4, isScenario: false, name: 'tidies up', actorRole: 'NAMED', actorName: 'Clerk' }, { stepId: 9, isScenario: true }]);
    });

    it('the name helper says how the scenario reads in each use case', async () => {
      await open({}, ROLE_SCENARIO);
      comp.detailsForm.controls.name.setValue('closes a room');
      expect(comp.scenarioReadsAs()).toBe('Reads "Operator closes a room" in Run a session.');
      comp.detailsForm.controls.who.setValue('SYSTEM');
      expect(comp.scenarioReadsAs()).toBe('Reads "The system closes a room" in Run a session.');
    });
  });

  describe('opened from a use case (#625)', () => {
    const SHARED = {
      ...MOCK_SCENARIO, scenarioType: 'Exception',
      primaryOf: [{ id: 30, name: 'Sign in', entityType: 'UseCase', entityKey: 'UC-SIGNIN' }],
      referencedBy: [{ id: 31, name: 'Sign out', entityType: 'UseCase', entityKey: 'UC-SIGNOU' }],
    };
    const from = (query: Record<string, string>) => open(query, SHARED, 'SC-LOGIN1');

    it('names the use case it goes back to, on the same scenario and view', async () => {
      await from({ useCase: 'UC-SIGNOU', view: 'diagram' });
      expect(q('scenario-back-to-use-case')!.textContent!.trim()).toBe('Back to Sign out');
      expect(q('scenario-back-to-use-case')!.getAttribute('href')).toBe('/projects/proj1/use-cases/UC-SIGNOU?scenario=SC-LOGIN1&view=diagram');
      expect(q('scenario-header-use-case')!.textContent).toContain('Sign out');
      expect(q('scenario-back')).toBeNull();
      expect(q('scenario-save-return')).not.toBeNull();
    });

    it.each([{}, { useCase: 'UC-OTHER1' }, { useCase: 'nonsense' }])(
      'is the page as it is from the list, for a use case the scenario is not in: %o', async query => {
        await from(query as Record<string, string>);
        expect(q('scenario-back-to-use-case')).toBeNull();
        expect(q('scenario-save-return')).toBeNull();
        expect(q('scenario-back')).not.toBeNull();
        expect(q('scenario-save')).not.toBeNull();
      });

    it('starts on the step it was opened at, also from the step\'s own page', async () => {
      await from({ step: 'SP-STEP02' });
      await settle();
      const rows = all('scenario-step-row');
      expect(rows.map(r => r.classList.contains('row-open'))).toEqual([false, true]);
      expect(rows[1].contains(document.activeElement)).toBe(true);
      expect(document.activeElement!.textContent!.trim()).toBe('User submits credentials');
    });

    it('starts on the title when that step is gone', async () => {
      await from({ useCase: 'UC-SIGNIN', step: 'SP-GONE99' });
      expect(document.activeElement?.tagName).toBe('H1');
    });

    it('Save & return saves, then goes back and says what was saved', async () => {
      await from({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      edit(1, { name: 'User sends credentials' });
      await comp.onSaveAndReturn();
      expect(sent().steps[1]).toEqual({ stepId: 2, isScenario: false, name: 'User sends credentials' });
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'proj1', 'use-cases', 'UC-SIGNIN'], {
        queryParams: { scenario: 'SC-LOGIN1', view: null }, state: { scenarioSaved: { step: 'SP-STEP02' } },
      });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('says which step was changed, when it is not the one that was opened', async () => {
      await from({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      edit(0, { text: 'More about it' });
      await comp.onSaveAndReturn();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(expect.anything(),
        expect.objectContaining({ state: { scenarioSaved: { step: 'SP-STEP01' } } }));
    });

    it('goes back to the copy, by the key it was given in the save', async () => {
      await from({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      const row = comp.rows()[1];
      comp.rows.set(replaceRow(comp.rows(), row.uid, { ...newRow({ ...row.content, name: 'User sends a code' }), copyOf: { id: 2, name: row.content.name, row } }));
      execute.mockResolvedValue({ success: true, entity: { ...SHARED, version: 1,
        steps: [MOCK_STEPS[0], { ...MOCK_STEPS[1], id: 50, name: 'User sends a code', entityKey: 'SP-COPY50' }] } });
      await comp.onSaveAndReturn();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(expect.anything(),
        expect.objectContaining({ state: { scenarioSaved: { step: 'SP-COPY50' } } }));
    });

    it('goes back to the use case when the scenario is deleted', async () => {
      await from({ useCase: 'UC-SIGNOU', view: 'diagram' });
      confirmAll();
      comp.onDelete();
      await flush();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'proj1', 'use-cases', 'UC-SIGNOU'],
        { queryParams: { view: 'diagram' }, state: undefined });
    });

    it('stays, with what was changed, when the save is refused', async () => {
      await from({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      execute.mockResolvedValue({ success: false, error: 'This item is being updated. Try again in a moment.' });
      edit(1, { name: 'User sends credentials' });
      await comp.onSaveAndReturn();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(comp.rows()[1].content.name).toBe('User sends credentials');
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.errorMessage()).toBe('This item is being updated. Try again in a moment.');
    });

    it('Save scenario stays on the page, still able to go back', async () => {
      await from({ useCase: 'UC-SIGNIN' });
      edit(0, { name: 'User opens the page' });
      expect(await comp.onSave()).toBe(true);
      fixture.detectChanges();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(q('scenario-back-to-use-case')).not.toBeNull();
    });

    it('offers the way back, and no save, to someone who cannot edit', async () => {
      permissions.canEdit.mockReturnValue(false);
      await from({ useCase: 'UC-SIGNIN' });
      expect(q('scenario-back-to-use-case')).not.toBeNull();
      expect(q('scenario-save-return')).toBeNull();
      expect(q('scenario-save')).toBeNull();
    });
  });
});
