import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActorService } from '../../core/actor.service';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { Location } from '@angular/common';
import { BehaviorSubject, EMPTY, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ScenarioEditorComponent } from './scenario-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { ScenarioService } from '../../core/scenario.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_STEPS = [
  { id: 1, name: 'User opens login page', text: null, scenarioType: 'Primary', isScenario: false },
  { id: 2, name: 'User submits credentials', text: null, scenarioType: 'Primary', isScenario: false }
];

const MOCK_SCENARIO = {
  id: 15, version: 0, name: 'Login Flow', text: 'The login scenario.',
  scenarioType: 'Primary', steps: MOCK_STEPS, createdBy: null, referencedBy: []
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ScenarioEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let scenarioServiceMock: { getScenario: ReturnType<typeof vi.fn>; listSteps: ReturnType<typeof vi.fn>;
    listScenarios: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  let eventStreamServiceMock: { events$: typeof EMPTY; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ScenarioEditorComponent;
  let router: Router;

  // #143: steps are a reactive FormArray. Read raw values via stepValues(); pass a control
  // (StepGroup) to handlers via stepAt(); set a step's name via setStepName().
  const stepValues = () => comp.stepsForm.getRawValue();
  const stepAt = (i: number) => comp.stepsForm.at(i);
  const setStepName = (i: number, name: string) => comp.stepsForm.at(i).controls.name.setValue(name);

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', scenarioId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    scenarioServiceMock = { getScenario: vi.fn().mockResolvedValue(MOCK_SCENARIO),
      listSteps: vi.fn().mockResolvedValue([]), listScenarios: vi.fn().mockResolvedValue([]) };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_SCENARIO })
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true)
    };
    eventStreamServiceMock = {
      events$: EMPTY,
      addSubscription: vi.fn().mockResolvedValue(undefined),
      removeSubscription: vi.fn().mockResolvedValue(undefined)
    };

    TestBed.configureTestingModule({
      imports: [ScenarioEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: Location, useValue: { back: vi.fn() } },
        { provide: ScenarioService, useValue: scenarioServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ActorService, useValue: { listActors: vi.fn().mockResolvedValue([{ id: 1, name: 'User' }, { id: 2, name: 'Clerk' }]) } }
      ]
    });
    fixture = TestBed.createComponent(ScenarioEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="scenario-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true and stepsForm empty when scenarioId param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
    expect(comp.stepsForm.length).toBe(0);
  });

  it('loads scenario: scenarioName() and stepsForm populated', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    expect(scenarioServiceMock.getScenario).toHaveBeenCalledWith('proj1', 15);
    expect(comp.scenarioName()).toBe('Login Flow');
    expect(comp.stepsForm.length).toBe(2);
    expect(stepValues()[0].name).toBe('User opens login page');
  });

  it('shows the scenario\'s key in the header and each saved step\'s key in its row (#542)', async () => {
    scenarioServiceMock.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, entityKey: 'SC-4HX0TA',
      steps: [{ ...MOCK_STEPS[0], entityKey: 'SP-2M8RXQ' }, MOCK_STEPS[1]] });
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="scenario-editor-key-value"]')!.textContent!.trim()).toBe('SC-4HX0TA');
    const keys = Array.from(el.querySelectorAll('[data-testid="scenario-step-key"]')).map(k => k.textContent!.trim());
    expect(keys).toEqual(['SP-2M8RXQ']);
  });

  it('renders the add-step controls as real buttons that add a step', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const top = fixture.nativeElement.querySelector('[data-testid="scenario-add-step-top"]');
    const bottom = fixture.nativeElement.querySelector('[data-testid="scenario-add-step-bottom"]');
    expect(top.tagName).toBe('BUTTON');
    expect(bottom.tagName).toBe('BUTTON');
    const before = comp.stepsForm.length;
    bottom.click();
    expect(comp.stepsForm.length).toBe(before + 1);
  });

  it('addStep() appends a new step group and marks stepsForm dirty', () => {
    fixture.detectChanges();
    expect(comp.stepsForm.length).toBe(0);
    comp.addStep();
    expect(comp.stepsForm.length).toBe(1);
    expect(stepValues()[0].name).toBe('');
    expect(stepValues()[0].isNew).toBe(true);
    expect(comp.stepsForm.dirty).toBe(true);
  });

  it('removeStep() removes the given step group', () => {
    comp.addStep();
    comp.addStep();
    expect(comp.stepsForm.length).toBe(2);
    const toRemove = stepAt(0);
    comp.removeStep(toRemove);
    expect(comp.stepsForm.length).toBe(1);
    expect(stepAt(0)).not.toBe(toRemove);
  });

  it('onSave calls commandService.execute("EditScenario") with steps', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.controls.name.setValue('My Scenario');
    comp.detailsForm.controls.scenarioType.setValue('Alternative');
    comp.addStep();
    setStepName(0, 'Step one');
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditScenario', expect.objectContaining({
      projectName: 'proj1',
      name: 'My Scenario',
      scenarioTypeName: 'Alternative',
      steps: expect.arrayContaining([expect.objectContaining({ name: 'Step one' })])
    }));
  });

  // #316: the server reads null as "leave it as it is", so blank text goes as '' - for the
  // scenario and for each step.
  it('onSave sends an empty text for the scenario and its steps to clear them', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.controls.name.setValue('My Scenario');
    comp.detailsForm.controls.text.setValue('');
    comp.addStep();
    setStepName(0, 'Step one');
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditScenario', expect.objectContaining({
      text: '',
      steps: [expect.objectContaining({ name: 'Step one', text: '' })]
    }));
  });

  /**
   * #276: these are derived from the service signal now, not snapshotted during init, so nothing
   * consults the service until something reads the control. Asserting a call happened "on init"
   * would pin the very mechanism this replaced. The reads come first, and the entity type is
   * checked after — the part that was actually worth asserting.
   */
  it('canEdit() and canDelete() derive from permissionService', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.canEdit()).toBe(true);
    expect(comp.canDelete()).toBe(true);
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('Scenario');
    expect(permissionServiceMock.canDelete).toHaveBeenCalledWith('Scenario');
  });

  // #173: trackChanges()/hasChanges() are gone. Dirtiness is the form's own state OR a
  // pending step edit, since steps live outside the form and ship with EditScenario.
  it('hasUnsavedChanges() follows form.dirty once the scenario is loaded', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.detailsForm.controls.name.setValue('Different Name');
    comp.detailsForm.controls.name.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
  });

  it('hasUnsavedChanges() is true for a step change with a pristine form', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.addStep();
    expect(comp.detailsForm.dirty).toBe(false);
    expect(comp.hasUnsavedChanges()).toBe(true);
  });

  it('openStepEdit() sets editingStep; applyStepEdit() applies changes and clears', () => {
    fixture.detectChanges();
    comp.addStep();
    const group = stepAt(0);
    comp.openStepEdit(group);
    expect(comp.editingStep()).toBe(group);
    comp.editForm.setValue({ who: '', name: 'Edited Name', scenarioType: 'Alternative', text: 'Some notes' });
    comp.applyStepEdit();
    expect(comp.editingStep()).toBeNull();
    expect(group.controls.name.value).toBe('Edited Name');
    expect(group.controls.scenarioType.value).toBe('Alternative');
    expect(comp.stepsForm.dirty).toBe(true);
  });

  it('closeStepEdit() clears editingStep without applying changes', () => {
    fixture.detectChanges();
    comp.addStep();
    comp.openStepEdit(stepAt(0));
    expect(comp.editingStep()).not.toBeNull();
    comp.closeStepEdit();
    expect(comp.editingStep()).toBeNull();
  });

  it('onSubScenarioSelected() appends a scenario-type step group', () => {
    fixture.detectChanges();
    comp.onSubScenarioSelected({ id: 99, name: 'Sub Flow', scenarioType: 'Alternative' });
    expect(comp.stepsForm.length).toBe(1);
    expect(stepValues()[0].isScenario).toBe(true);
    expect(stepValues()[0].name).toBe('Sub Flow');
    expect(comp.stepsForm.dirty).toBe(true);
  });

  it('onCopy calls CopyScenario and navigates to the copy', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    const copy = { ...MOCK_SCENARIO, id: 99 };
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: copy });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onCopy();
    await flush();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('CopyScenario',
      expect.objectContaining({ scenarioId: 15 }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios', 99]);
  });

  it('onDelete calls DeleteScenario and navigates to list', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onDelete();
    await flush();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteScenario',
      expect.objectContaining({ scenarioId: 15 }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios']);
  });

  it('a refused delete shows the server\'s reason, not "Validation failed" (#486)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, status: 422, error: 'Validation failed',
      violations: [{ field: 'scenarioId', message: 'validation failed: "Main" is the primary scenario of'
        + ' use case "Borrow". Make another scenario its primary scenario, or delete the use case, first.' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onDelete();
    await flush();
    expect(comp.errorMessage()).toBe('"Main" is the primary scenario of use case "Borrow". Make another'
      + ' scenario its primary scenario, or delete the use case, first.');
    expect(router.navigate).not.toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios']);
  });

  it('reloads the scenario after an issue on it is resolved, e.g. a merge dropped a step (#486)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    scenarioServiceMock.getScenario.mockClear();
    scenarioServiceMock.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, steps: [MOCK_STEPS[0]] });
    comp.onIssueResolved();
    await flush();
    expect(scenarioServiceMock.getScenario).toHaveBeenCalledTimes(1);
    expect(comp.stepsForm.length).toBe(1);
  });

  it('loadError set (driving the retryable error state) when the initial load fails', async () => {
    scenarioServiceMock.getScenario.mockRejectedValue(new Error('Network error'));
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    // Initial (non-SSE) load failures surface the retryable error state, not the
    // inline errorMessage banner (issue #131).
    expect(comp.loadError()).toBe('Failed to load scenario.');
    expect(comp.errorMessage()).toBeNull();
    expect(comp.loading()).toBe(false);
  });

  it('retryLoad recovers from a failed initial load', async () => {
    scenarioServiceMock.getScenario.mockRejectedValueOnce(new Error('Network error'));
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    expect(comp.loadError()).toBe('Failed to load scenario.');

    // A subsequent successful fetch clears the error and populates the form.
    comp.retryLoad();
    await flush();
    expect(comp.loadError()).toBeNull();
    expect(comp.detailsForm.controls.name.value).toBe('Login Flow');
  });

  it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
    scenarioServiceMock.getScenario.mockResolvedValue({ ...MOCK_SCENARIO, entityKey: 'SC-7Q2K9M' });
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: 'SC-7Q2K9M' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(scenarioServiceMock.getScenario).toHaveBeenLastCalledWith('proj1', 'SC-7Q2K9M');
    expect(comp.scenarioId).toBe(15);

    await comp.reloadFromExternalChange();
    expect(scenarioServiceMock.getScenario).toHaveBeenLastCalledWith('proj1', 15);
    comp.onWizardFinished();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios', 'SC-7Q2K9M']);
  });

  it('shows the not-found state, with no actions or sections, when the scenario read answers 404 (#525)', async () => {
    scenarioServiceMock.getScenario.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '999' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(comp.loadError()).toBeNull();
    expect(el.querySelector('[data-testid="scenario-editor-not-found"]')).not.toBeNull();
    expect(el.querySelector('h1')!.textContent).toContain('Scenario not found');
    for (const id of ['scenario-editor-load-error', 'scenario-back', 'scenario-copy', 'scenario-delete', 'scenario-save']) {
      expect(el.querySelector(`[data-testid="${id}"]`)).toBeNull();
    }
    expect(el.querySelector('app-annotations-section')).toBeNull();
    expect(el.querySelector('app-sources-section')).toBeNull();
  });

  // #173 required test. EditScenarioCommandImpl calls checkExpectedVersion and then merges
  // the scenario twice, so every accepted save bumps @Version. If the wizard held the version
  // captured at step 1, coming back to Details and continuing again would 409. This asserts
  // the held version is re-read from each result instead.
  describe('stories and primary use cases (#578)', () => {
    const withReferrers = {
      ...MOCK_SCENARIO,
      primaryOf: [{ entityType: 'UseCase', id: 5, name: 'Buy' }],
      referencedBy: [{ entityType: 'UseCase', id: 6, name: 'Return' },
        { entityType: 'Story', id: 5, name: 'Check out' }],
    };

    async function renderExisting(): Promise<void> {
      scenarioServiceMock.getScenario.mockResolvedValue(withReferrers);
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    }

    it('lists the use cases it is the primary scenario of, with no remove', async () => {
      await renderExisting();
      const rows = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="scenario-referrer-row"]')) as HTMLElement[];
      expect(rows.map(r => r.querySelector('[data-testid="scenario-referrer-type"]')?.textContent?.trim()))
        .toEqual(['Use Case (primary scenario)', 'Use Case', 'Story']);
      expect(rows.map(r => !!r.querySelector('[data-testid="scenario-remove-referrer"]')))
        .toEqual([false, true, true]);
      expect(rows[2].querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/stories/5');
    });

    it('leaves only use cases out of the Add to Use Case picker, not a story with the same id', async () => {
      await renderExisting();
      expect(comp.existingReferrerIds()).toEqual([5, 6]);
      expect(comp.referrers().filter(r => r.entityType === 'UseCase').map(r => r.id)).toEqual([5, 6]);
    });

    it('removes a story with RemoveScenarioFromStory and a use case with RemoveScenarioFromUseCase', async () => {
      await renderExisting();
      await comp.onRemoveReferrer({ entityType: 'Story', id: 5, name: 'Check out' });
      expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveScenarioFromStory',
        { projectName: 'proj1', storyId: 5, scenarioId: 15 });
      await comp.onRemoveReferrer({ entityType: 'UseCase', id: 6, name: 'Return' });
      expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveScenarioFromUseCase',
        { projectName: 'proj1', useCaseId: 6, scenarioId: 15 });
    });

    it('a scenario started from a story is named for it and realizes it once created', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (TestBed.inject(ActivatedRoute) as any).snapshot = {
        queryParamMap: convertToParamMap({ story: '20', scenarioName: 'User logs in' }) };
      fixture.detectChanges();
      await flush();
      expect(comp.detailsForm.controls.name.value).toBe('User logs in');

      const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(request.complete).toHaveBeenCalled();
      expect(commandServiceMock.execute).toHaveBeenCalledWith('AddScenarioToStory',
        { projectName: 'proj1', storyId: 20, scenarioId: 15 });

      // a second save of the same new scenario does not link it again
      await comp.onStepCommit(request as any);
      expect(commandServiceMock.execute.mock.calls.filter(c => c[0] === 'AddScenarioToStory'))
        .toHaveLength(1);
    });
  });

  describe('wizard version contract (#173)', () => {
    const created = { ...MOCK_SCENARIO, id: 15, version: 1, name: 'Created' };

    it('re-reads version from every step result, so a back-navigation edit does not 409', async () => {
      fixture.detectChanges();
      await flush();

      // Each accepted save returns the next version, as the server would.
      let nextVersion = 1;
      commandServiceMock.execute.mockImplementation(async () => ({
        success: true,
        entity: { ...created, version: nextVersion++ }
      }));
      scenarioServiceMock.getScenario.mockImplementation(async () => ({
        ...created, version: nextVersion - 1, steps: [], referencedBy: []
      }));

      comp.detailsForm.controls.name.setValue('Created');

      // Step 1: Details.
      const step1 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step1 as any);
      expect(step1.complete).toHaveBeenCalled();

      // Step 2: mutate an association, then commit.
      comp.addStep();
      setStepName(0, 'Step one');
      const step2 = { step: { key: 'steps' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step2 as any);
      expect(step2.complete).toHaveBeenCalled();

      // Back to step 1, edit the name, continue again.
      comp.detailsForm.controls.name.setValue('Renamed');
      const step3 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step3 as any);
      expect(step3.complete).toHaveBeenCalled();
      expect(step3.fail).not.toHaveBeenCalled();

      // Each accepted save advances the version, so the third call must carry what the
      // SECOND save returned. The value that matters is the one it must NOT be: 1 is the
      // version captured at step 1, and sending that again is the 409 this test exists for.
      const calls = commandServiceMock.execute.mock.calls.filter(c => c[0] === 'EditScenario');
      const versions = calls.map(c => c[1].version);
      expect(versions).toEqual([undefined, 1, 2]);
      const last = calls[calls.length - 1][1];
      expect(last.version).not.toBe(1);
      // ...and the renamed value, proving step 2 did not pin the details to a snapshot.
      expect(last.name).toBe('Renamed');
    });

    it('a 409 keeps the step and reports the stale-version message', async () => {
      fixture.detectChanges();
      await flush();
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'Conflict' });
      comp.scenarioId = 15;
      comp.detailsForm.controls.name.setValue('Whatever');

      const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      expect(request.complete).not.toHaveBeenCalled();
      expect(request.fail).toHaveBeenCalledWith(expect.stringContaining('changed elsewhere'));
    });

    it('a 409 that is not a stale version shows the server message, with no refetch (#482)',
      async () => {
        paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
        fixture.detectChanges();
        await flush();
        scenarioServiceMock.getScenario.mockClear();
        const conflict = 'The name conflicts with an existing Step: step 5 in this project already'
          + " uses the name 'Download the receipt'.";
        commandServiceMock.execute.mockResolvedValue({ success: false, status: 409,
          code: 'CONFLICT', error: conflict });
        comp.detailsForm.controls.name.setValue('My rename');
        comp.detailsForm.controls.name.markAsDirty();

        await comp.onSave();

        expect(comp.errorMessage()).toBe(conflict);
        expect(scenarioServiceMock.getScenario).not.toHaveBeenCalled();
        expect(comp.detailsForm.controls.name.value).toBe('My rename');
      });
  });

  // #185. Unlike the other editors in this issue, scenario-editor is render-gated - the form sits
  // behind @if (loading()), so the "typed before the detail GET returned" race cannot happen here.
  // Its unguarded callers were the post-save refetch and the 409 recovery, both of which passed
  // fromSSE = false and so reset unconditionally.
  describe('unsaved work survives a load (#185)', () => {
    it('a 409 recovery keeps the edit being retried and adopts the new version', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();

      comp.detailsForm.controls.name.setValue('My retried rename');
      comp.detailsForm.controls.name.markAsDirty();

      // The save conflicts; the recovery refetch returns a scenario that moved on.
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'Conflict' });
      scenarioServiceMock.getScenario.mockResolvedValue({
        ...MOCK_SCENARIO, version: 9, name: 'Renamed elsewhere'
      });

      await comp.onSave();

      // The whole point of a retry: the user's edit is still there to resend...
      expect(comp.detailsForm.controls.name.value).toBe('My retried rename');
      expect(comp.detailsForm.dirty).toBe(true);
      // ...against a version that will not 409 again.
      expect(comp.scenario()?.version).toBe(9);
    });

    it('the post-save refetch gives new steps their server ids without replacing the list',
      async () => {
        fixture.detectChanges();
        await flush();

        comp.detailsForm.controls.name.setValue('Created');
        comp.addStep();
        setStepName(0, 'Step one');
        expect(stepValues()[0].stepId).toBeNull();
        expect(stepValues()[0].isNew).toBe(true);

        // The save succeeds and the refetch reports the step the server just created. That
        // refetch runs while saving() is still true, so it takes the merge path.
        //
        // The server's copy is deliberately given a DIFFERENT name here. In production the two
        // agree, but that makes the merge path and the old wholesale `stepNodes.set(...)`
        // indistinguishable - both end up with stepId 77 and the test passes either way. Making
        // them differ is what pins which path actually ran: the merge keeps the user's node and
        // only fills in the id, a wholesale replace adopts the server's name.
        commandServiceMock.execute.mockResolvedValue({
          success: true, entity: { ...MOCK_SCENARIO, id: 15, version: 1 }
        });
        scenarioServiceMock.getScenario.mockResolvedValue({
          ...MOCK_SCENARIO, id: 15, version: 1,
          steps: [{ id: 77, name: 'Server copy', text: null, scenarioType: 'Primary', isScenario: false }]
        });

        const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await comp.onStepCommit(request as any);
        await flush();

        // Without the merge the group keeps stepId null and the next EditScenario recreates it.
        expect(comp.stepsForm.length).toBe(1);
        expect(stepValues()[0].stepId).toBe(77);
        expect(stepValues()[0].isNew).toBe(false);
        expect(stepValues()[0].name).toBe('Step one');
      });

    // Pins the known gap in the position-based merge rather than claiming it is handled: a node
    // that already has an id is never re-keyed, so a reorder cannot corrupt saved steps - but an
    // id-less node sitting at a position now held by a different server step takes that step's id.
    it('only fills in id-less step nodes, leaving already-identified ones alone', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();

      // Two loaded steps (ids 1 and 2) plus one the user just added.
      comp.addStep();
      setStepName(2, 'Third');
      comp.detailsForm.controls.name.setValue('Dirty');
      comp.detailsForm.controls.name.markAsDirty();

      scenarioServiceMock.getScenario.mockResolvedValue({
        ...MOCK_SCENARIO,
        steps: [
          { id: 1, name: 'User opens login page', text: null, scenarioType: 'Primary', isScenario: false },
          { id: 2, name: 'User submits credentials', text: null, scenarioType: 'Primary', isScenario: false },
          { id: 3, name: 'Third', text: null, scenarioType: 'Primary', isScenario: false }
        ]
      });

      const events$ = new Subject<{ targetType: string; targetId: number }>();
      eventStreamServiceMock.events$ = events$.asObservable() as typeof EMPTY;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (comp as any).loadScenario(false);

      expect(stepValues().map(n => n.stepId)).toEqual([1, 2, 3]);
      expect(stepValues()[2].isNew).toBe(false);
      // The form itself is untouched - this ran with the guard closed.
      expect(comp.detailsForm.controls.name.value).toBe('Dirty');
      expect(comp.detailsForm.dirty).toBe(true);
    });

    it('an SSE refresh while the step popup is open does not orphan the edited node', async () => {
      const events$ = new Subject<{ targetType: string; targetId: number }>();
      eventStreamServiceMock.events$ = events$.asObservable() as typeof EMPTY;

      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();

      comp.openStepEdit(stepAt(0));
      const editing = comp.editingStep();

      events$.next({ targetType: 'Scenario', targetId: 15 });
      await flush();

      // Same control identity - a wholesale rebuild (setStepsFromServer) would have replaced it.
      expect(comp.editingStep()).toBe(editing);
      expect(stepAt(0)).toBe(editing);
    });
  });

  it('onSave sets errorMessage when command fails', async () => {
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Conflict' });
    comp.detailsForm.controls.name.setValue('Test');
    await comp.onSave();
    expect(comp.errorMessage()).toBe('Conflict');
    expect(comp.saving()).toBe(false);
  });

  // ── #143: step list is a reactive FormArray (Option A) ─────────────────────
  // Dirty/valid come from stepsForm; add / edit / remove / reorder go through the controls.
  describe('step-list (FormArray, #143)', () => {
    it('onDrop reorders the step list and marks stepsForm dirty', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      expect(stepValues().map(n => n.name))
        .toEqual(['User opens login page', 'User submits credentials']);

      // Move the second step to the top.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      comp.onDrop({ previousIndex: 1, currentIndex: 0 } as any);

      expect(stepValues().map(n => n.name))
        .toEqual(['User submits credentials', 'User opens login page']);
      expect(comp.stepsForm.dirty).toBe(true);
    });

    it('addStepBelow inserts a new blank step immediately after the given one', () => {
      fixture.detectChanges();
      comp.addStep();
      comp.addStep();
      setStepName(0, 'first');
      setStepName(1, 'second');
      comp.addStepBelow(stepAt(0));
      expect(stepValues().map(n => n.name)).toEqual(['first', '', 'second']);
      expect(stepValues()[1].isNew).toBe(true);
      expect(comp.stepsForm.dirty).toBe(true);
    });

    it('addStepAt inserts at the requested index', () => {
      fixture.detectChanges();
      comp.addStep();
      setStepName(0, 'tail');
      comp.addStepAt(0);
      expect(comp.stepsForm.length).toBe(2);
      expect(stepValues()[0].isNew).toBe(true);
      expect(stepValues()[1].name).toBe('tail');
      expect(comp.stepsForm.dirty).toBe(true);
    });

    it('onStepNameChange (inline blur) marks stepsForm dirty on a pristine form', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      expect(comp.stepsForm.dirty).toBe(false);
      setStepName(0, 'renamed inline');
      comp.onStepNameChange();
      expect(comp.stepsForm.dirty).toBe(true);
      expect(comp.detailsForm.dirty).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    // AC-3: a blank step name is now blocked by the form instead of being submitted (it used to
    // ship an empty name straight to the server).
    it('blocks Save when a step name is blank, and clears once it is filled (AC-3)', async () => {
      fixture.detectChanges();
      await flush();
      comp.detailsForm.controls.name.setValue('Has name');
      comp.addStep();                       // new step keeps its default empty name
      expect(comp.stepsForm.invalid).toBe(true);
      expect(comp.canSave()).toBe(false);

      await comp.onSave();
      expect(commandServiceMock.execute)
        .not.toHaveBeenCalledWith('EditScenario', expect.anything());

      setStepName(0, 'Now named');
      expect(comp.stepsForm.valid).toBe(true);
      expect(comp.canSave()).toBe(true);
    });

    it('a sub-scenario reference row cannot make stepsForm invalid (name disabled)', () => {
      fixture.detectChanges();
      comp.onSubScenarioSelected({ id: 42, name: 'Ref Flow', scenarioType: 'Primary' });
      expect(stepAt(0).controls.name.disabled).toBe(true);
      expect(comp.stepsForm.valid).toBe(true);
      // ...and the disabled name still ships in the payload.
      expect(stepValues()[0].name).toBe('Ref Flow');
    });

    it('shows the inline required message once a blank step name is touched (pre-submit)', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      comp.addStep();                                   // blank name appended
      stepAt(comp.stepsForm.length - 1).controls.name.markAsTouched();
      fixture.detectChanges();
      const err = fixture.nativeElement.querySelector('[data-testid="scenario-step-name-error"]');
      expect(err?.textContent).toContain('A step needs a name.');
    });
  });

  describe('step-detail dialog (#202)', () => {
    it('openStepEdit populates editForm from the group', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      const group = stepAt(0);
      group.controls.text.setValue('some notes');
      comp.openStepEdit(group);
      expect(comp.editForm.getRawValue()).toEqual({
        who: '', name: 'User opens login page', scenarioType: 'Primary', text: 'some notes',
      });
      expect(comp.editSubmitted()).toBe(false);
    });

    it('Apply writes editForm back to the target group and marks steps dirty', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      const group = stepAt(0);
      comp.openStepEdit(group);
      comp.editForm.setValue({ who: '', name: 'Renamed step', scenarioType: 'Alternative', text: 'note' });
      comp.applyStepEdit();
      expect(comp.editingStep()).toBeNull();
      expect(group.controls.name.value).toBe('Renamed step');
      expect(group.controls.scenarioType.value).toBe('Alternative');
      expect(group.controls.text.value).toBe('note');
      expect(comp.stepsForm.dirty).toBe(true);
    });

    it('Apply is blocked when the dialog name is blank; the group is untouched', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      const group = stepAt(0);
      comp.stepsForm.markAsPristine();
      comp.openStepEdit(group);
      comp.editForm.controls.name.setValue('');
      comp.applyStepEdit();
      expect(comp.editingStep()).toBe(group);          // dialog stays open
      expect(comp.editSubmitted()).toBe(true);
      expect(comp.editForm.invalid).toBe(true);
      expect(group.controls.name.value).toBe('User opens login page'); // unchanged
      expect(comp.stepsForm.dirty).toBe(false);
    });

    it('Cancel (closeStepEdit) discards without touching the group', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      const group = stepAt(0);
      comp.stepsForm.markAsPristine();
      comp.openStepEdit(group);
      comp.editForm.controls.name.setValue('Typed but cancelled');
      comp.closeStepEdit();
      expect(comp.editingStep()).toBeNull();
      expect(group.controls.name.value).toBe('User opens login page');
      expect(comp.stepsForm.dirty).toBe(false);
    });
  });
  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('Scenario');
    expect(button.entityId()).toBe(15);
    expect(button.dirty()).toBe(false);
    comp.detailsForm.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });

  describe('#483: reusing an existing step', () => {
    const STEPS = [
      { id: 1, name: MOCK_STEPS[0].name, text: null, scenarioType: 'Primary', usedIn: 1, openIssues: 0 },
      { id: 40, name: 'Download the receipt', text: 'As a PDF', scenarioType: 'Alternative', usedIn: 2, openIssues: 0 },
      { id: 41, name: 'Downscale the image', text: null, scenarioType: 'Primary', usedIn: 1, openIssues: 0 },
    ];

    async function loadExisting(): Promise<void> {
      scenarioServiceMock.listSteps.mockResolvedValue(STEPS);
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    }

    it('suggests matching steps, case aside, without the steps already in the scenario', async () => {
      await loadExisting();
      await comp.filterStepSuggestions('DOWN');
      expect(comp.stepSuggestions().map(step => step.id)).toEqual([40, 41]);
      expect(scenarioServiceMock.listSteps).toHaveBeenCalledTimes(1);

      await comp.filterStepSuggestions(MOCK_STEPS[0].name.slice(0, 5));
      expect(comp.stepSuggestions().map(step => step.id)).not.toContain(1);

      await comp.filterStepSuggestions('down');
      expect(scenarioServiceMock.listSteps).toHaveBeenCalledTimes(1);
    });

    it('a new step\'s name field is an autocomplete whose input keeps the step-name test id',
      async () => {
        await loadExisting();
        comp.addStep();
        fixture.detectChanges();
        const rows = (fixture.nativeElement as HTMLElement)
          .querySelectorAll('[data-testid="scenario-step-row"]');
        const last = rows[rows.length - 1];
        expect(last.querySelector('[data-testid="scenario-step-name-suggest"]')).not.toBeNull();
        expect(last.querySelector('input[data-testid="scenario-step-name"]')).not.toBeNull();
        expect(rows[0].querySelector('[data-testid="scenario-step-name-suggest"]')).toBeNull();
      });

    it('picking a suggestion links that step, and Save sends it by id with its notes', async () => {
      await loadExisting();
      comp.addStep();
      const group = stepAt(comp.stepsForm.length - 1);

      comp.onStepSuggestionSelected(group, STEPS[1]);

      expect(group.getRawValue()).toMatchObject({ stepId: 40, name: 'Download the receipt',
        text: 'As a PDF', scenarioType: 'Alternative', isNew: false });
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: MOCK_SCENARIO });
      await comp.onSave();
      const [, input] = commandServiceMock.execute.mock.calls.at(-1)!;
      expect(input.steps.at(-1)).toMatchObject({ stepId: 40, name: 'Download the receipt',
        text: 'As a PDF', scenarioTypeName: 'Alternative' });
    });

    it('a refused save whose new step is named like an existing one gets the editor\'s message',
      async () => {
        await loadExisting();
        comp.addStep();
        stepAt(comp.stepsForm.length - 1).controls.name.setValue('download the receipt');
        commandServiceMock.execute.mockResolvedValue({ success: false, status: 409,
          code: 'CONFLICT', error: 'The name conflicts with an existing Step: ... send its id as stepId' });

        await comp.onSave();

        expect(comp.errorMessage()).toBe("Another step in this project is already named"
          + " 'download the receipt'. Pick it from the suggestions to reuse it, or choose a"
          + ' different name.');
      });

    it('a new step named like a scenario points to Add Sub-scenario', async () => {
      await loadExisting();
      scenarioServiceMock.listScenarios.mockResolvedValue([{ id: 30, name: 'Pay the fine' }]);
      comp.addStep();
      stepAt(comp.stepsForm.length - 1).controls.name.setValue('Pay the fine');
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409,
        code: 'CONFLICT', error: 'The name conflicts with an existing Scenario: ...' });

      await comp.onSave();

      expect(comp.errorMessage()).toBe("A scenario in this project is already named 'Pay the"
        + " fine'. Use Add Sub-scenario to include it as a step, or choose a different name.");
    });

    it('any other conflict shows the server\'s message', async () => {
      await loadExisting();
      comp.addStep();
      stepAt(comp.stepsForm.length - 1).controls.name.setValue('A brand new step');
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409,
        code: 'CONFLICT', error: 'Something else conflicted.' });

      await comp.onSave();

      expect(comp.errorMessage()).toBe('Something else conflicted.');
    });
  });

  describe('#468: actor roles', () => {
    const ROLE_SCENARIO = {
      ...MOCK_SCENARIO, name: 'ends a room', actorRole: 'PRIMARY_ACTOR',
      displayName: 'Operator ends a room', primaryActorName: 'Operator',
      readsIn: [{ useCaseId: 5, useCaseName: 'Run a session', primaryActorName: 'Operator', readsAs: 'Operator ends a room' }],
      steps: [
        { id: 1, name: 'ends the room', text: null, scenarioType: 'Primary', isScenario: false, actorRole: 'PRIMARY_ACTOR' },
        { id: 2, name: 'logs the end', text: null, scenarioType: 'Primary', isScenario: false, actorRole: 'SYSTEM' },
        { id: 3, name: 'approves it', text: null, scenarioType: 'Primary', isScenario: false, actorRole: 'NAMED', actorName: 'Clerk' },
        { id: 4, name: 'Clerk tidies up', text: null, scenarioType: 'Primary', isScenario: false },
        { id: 9, name: 'closes the session', text: null, scenarioType: 'Primary', isScenario: true, actorRole: 'PRIMARY_ACTOR' },
      ],
    };

    async function loadRoleScenario(): Promise<HTMLElement> {
      scenarioServiceMock.getScenario.mockResolvedValue(ROLE_SCENARIO);
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('loads each role into its row, and the scenario name reads as its display name', async () => {
      const el = await loadRoleScenario();
      expect(stepValues().map(step => step.who))
        .toEqual(['PRIMARY_ACTOR', 'SYSTEM', 'NAMED:Clerk', '', 'PRIMARY_ACTOR']);
      expect(comp.detailsForm.controls.who.value).toBe('PRIMARY_ACTOR');
      expect(comp.scenarioName()).toBe('Operator ends a room');
      expect(comp.roleChoices().map(c => c.label))
        .toEqual(['In the wording', 'Primary actor (Operator)', 'The system', 'Clerk', 'User']);
      // a nested scenario reads with the shared primary actor; its role is edited on its page
      expect(el.querySelector('[data-testid="scenario-step-link"]')?.textContent?.trim())
        .toBe('Operator closes the session');
      expect(stepAt(4).controls.who.disabled).toBe(true);
      expect(el.querySelectorAll('[data-testid="scenario-step-who"]').length).toBe(4);
    });

    it('Save sends each plain step\'s role, NONE for none, and leaves a nested scenario\'s alone', async () => {
      await loadRoleScenario();
      stepAt(3).controls.who.setValue('NAMED:Clerk');
      stepAt(3).controls.name.setValue('tidies up');
      stepAt(3).markAsDirty();
      comp.detailsForm.controls.who.setValue('');
      comp.detailsForm.markAsDirty();
      await comp.onSave();
      const input = commandServiceMock.execute.mock.calls.at(-1)![1];
      expect(input.actorRole).toBe('NONE');
      expect(input.steps.map((step: { actorRole?: string; actorName?: string }) =>
        [step.actorRole, step.actorName])).toEqual([
        ['PRIMARY_ACTOR', undefined], ['SYSTEM', undefined], ['NAMED', 'Clerk'],
        ['NAMED', 'Clerk'], [undefined, undefined],
      ]);
    });

    it('the name helper says how the scenario reads in each use case', async () => {
      await loadRoleScenario();
      comp.detailsForm.controls.name.setValue('closes a room');
      expect(comp.scenarioReadsAs()).toBe('Reads "Operator closes a room" in Run a session.');
      comp.detailsForm.controls.who.setValue('SYSTEM');
      expect(comp.scenarioReadsAs()).toBe('Reads "The system closes a room" in Run a session.');
    });
  });

  describe('#476: step pages and the open-issues icon', () => {
    const WITH_ISSUES = {
      ...MOCK_SCENARIO,
      steps: [
        { ...MOCK_STEPS[0], openIssues: 2, highestOpenSeverity: 'MEDIUM' },
        { ...MOCK_STEPS[1], openIssues: 0 },
        { id: 30, name: 'Pay the fine', text: null, scenarioType: 'Primary', isScenario: true, scenarioId: 30,
          openIssues: 1, highestOpenSeverity: 'HIGH' },
      ],
    };

    async function loadWithIssues(): Promise<HTMLElement> {
      scenarioServiceMock.getScenario.mockResolvedValue(WITH_ISSUES);
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: '15' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the triangle in place of the pencil on a row with open issues (#478)', async () => {
      const el = await loadWithIssues();
      const rows = el.querySelectorAll('[data-testid="scenario-step-row"]');
      const first = rows[0].querySelector('[data-testid="scenario-step-issues"]');
      expect(first?.getAttribute('data-severity')).toBe('MEDIUM');
      expect(first?.querySelector('button')?.getAttribute('aria-label')).toBe('2 open issues, highest MEDIUM');
      expect(rows[0].querySelector('[data-testid="scenario-step-edit"]')).toBeNull();
      expect(comp.issueButtonSeverity('MEDIUM')).toBe('warn');
      expect(comp.issueButtonSeverity('HIGH')).toBe('danger');
      expect(comp.issueButtonSeverity('LOW')).toBe('info');
    });

    it('shows the pencil and no triangle on a clean row', async () => {
      const el = await loadWithIssues();
      const row = el.querySelectorAll('[data-testid="scenario-step-row"]')[1];
      expect(row.querySelector('[data-testid="scenario-step-issues"]')).toBeNull();
      expect(row.querySelector('[data-testid="scenario-step-edit"]')).not.toBeNull();
    });

    it('keeps the linked triangle beside the name on a sub-scenario row', async () => {
      const el = await loadWithIssues();
      const sub = el.querySelectorAll('[data-testid="scenario-step-row"]')[2]
        .querySelector('[data-testid="scenario-step-issues"]');
      expect(sub?.tagName).toBe('A');
      expect(sub?.getAttribute('aria-label')).toBe('1 open issue, highest HIGH');
      expect(sub?.classList.contains('tone-danger')).toBe(true);
    });

    it('the triangle opens the step page, and is disabled while the scenario is dirty', async () => {
      const el = await loadWithIssues();
      const button = () => el.querySelectorAll('[data-testid="scenario-step-row"]')[0]
        .querySelector('[data-testid="scenario-step-issues"] button') as HTMLButtonElement;
      button().click();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'steps', 1]);

      comp.detailsForm.controls.name.setValue('Renamed');
      comp.detailsForm.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(button().disabled).toBe(true);
    });

    it('shows the triangle without edit permission, with no pencil', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      const el = await loadWithIssues();
      const rows = el.querySelectorAll('[data-testid="scenario-step-row"]');
      expect(rows[0].querySelector('[data-testid="scenario-step-issues"]')).not.toBeNull();
      expect(rows[1].querySelector('[data-testid="scenario-step-edit"]')).toBeNull();
    });

    it('links the icon to the step page, or to the sub-scenario page', async () => {
      await loadWithIssues();
      expect(comp.stepPageLink(stepAt(0))).toEqual(['/projects', 'proj1', 'steps', 1]);
      expect(comp.stepPageLink(stepAt(2))).toEqual(['/projects', 'proj1', 'scenarios', 30]);
    });

    it('the pencil on a saved step opens its page; a new step opens the popup', async () => {
      await loadWithIssues();
      comp.onStepPencil(stepAt(0));
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'steps', 1]);
      expect(comp.editingStep()).toBeNull();

      comp.addStep();
      const added = stepAt(comp.stepsForm.length - 1);
      comp.onStepPencil(added);
      expect(comp.editingStep()).toBe(added);
    });

    it('the pencil on a saved step is disabled while the scenario has unsaved changes', async () => {
      await loadWithIssues();
      expect(comp.stepPencilDisabled(stepAt(0))).toBe(false);
      comp.detailsForm.controls.name.setValue('Renamed');
      comp.detailsForm.controls.name.markAsDirty();
      expect(comp.stepPencilDisabled(stepAt(0))).toBe(true);
    });
  });

  describe('opened from a use case (#625)', () => {
    const SHARED = {
      ...MOCK_SCENARIO, entityKey: 'SC-LOGIN1', scenarioType: 'Exception',
      steps: [{ ...MOCK_STEPS[0], entityKey: 'SP-STEP01' }, { ...MOCK_STEPS[1], entityKey: 'SP-STEP02' }],
      primaryOf: [{ id: 30, name: 'Sign in', entityType: 'UseCase', entityKey: 'UC-SIGNIN' }],
      referencedBy: [{ id: 31, name: 'Sign out', entityType: 'UseCase', entityKey: 'UC-SIGNOU' }],
    };
    const q = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

    async function open(query: Record<string, string>) {
      scenarioServiceMock.getScenario.mockResolvedValue(SHARED);
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...SHARED, version: 1 } });
      queryParamMap$.next(convertToParamMap(query));
      paramMap$.next(convertToParamMap({ name: 'proj1', scenarioId: 'SC-LOGIN1' }));
      for (let i = 0; i < 3; i++) {
        fixture.detectChanges();
        await flush();
      }
      fixture.detectChanges();
    }

    it('names the use case it goes back to, on the same scenario and view', async () => {
      await open({ useCase: 'UC-SIGNOU', view: 'diagram' });
      expect(q('scenario-back-to-use-case')!.textContent!.trim()).toBe('Back to Sign out');
      expect(q('scenario-back-to-use-case')!.getAttribute('href'))
        .toBe('/projects/proj1/use-cases/UC-SIGNOU?scenario=SC-LOGIN1&view=diagram');
      expect(q('scenario-back')).toBeNull();
      expect(q('scenario-save-return')).not.toBeNull();
    });

    it.each([{}, { useCase: 'UC-OTHER1' }, { useCase: 'nonsense' }])(
      'is the editor as it was from the list, and for a use case the scenario is not in: %o', async query => {
        await open(query as Record<string, string>);
        expect(q('scenario-back-to-use-case')).toBeNull();
        expect(q('scenario-save-return')).toBeNull();
        expect(q('scenario-back')).not.toBeNull();
        expect(q('scenario-save')).not.toBeNull();
      });

    it('starts on the step it was opened at', async () => {
      await open({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="scenario-step-row"]')];
      expect(rows.map(r => r.classList.contains('step-opened'))).toEqual([false, true]);
      expect(rows[1].contains(document.activeElement)).toBe(true);
      expect((document.activeElement as HTMLInputElement).value).toBe('User submits credentials');
    });

    it('starts on the scenario when that step is gone', async () => {
      await open({ useCase: 'UC-SIGNIN', step: 'SP-GONE99' });
      expect(document.activeElement?.tagName).toBe('H1');
    });

    it('Save & return saves, then goes back and says what was saved', async () => {
      await open({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      setStepName(1, 'User sends credentials');
      stepAt(1).controls.name.markAsDirty();
      await comp.onSaveAndReturn();
      expect(commandServiceMock.execute).toHaveBeenCalledWith('EditScenario', expect.anything());
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'proj1', 'use-cases', 'UC-SIGNIN'], {
        queryParams: { scenario: 'SC-LOGIN1', view: null }, state: { scenarioSaved: { step: 'SP-STEP02' } },
      });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('says which step was changed, when it is not the one that was opened', async () => {
      await open({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      setStepName(0, 'User opens the page');
      stepAt(0).controls.name.markAsDirty();
      await comp.onSaveAndReturn();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(expect.anything(),
        expect.objectContaining({ state: { scenarioSaved: { step: 'SP-STEP01' } } }));
    });

    it('says which step was changed in its dialog', async () => {
      await open({ useCase: 'UC-SIGNIN' });
      comp.openStepEdit(stepAt(1));
      comp.editForm.controls.text.setValue('More about it');
      comp.applyStepEdit();
      await comp.onSaveAndReturn();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(expect.anything(),
        expect.objectContaining({ state: { scenarioSaved: { step: 'SP-STEP02' } } }));
    });

    it('goes back to the use case when the scenario is deleted', async () => {
      await open({ useCase: 'UC-SIGNOU', view: 'diagram' });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockImplementation((c: any) => c.accept());
      comp.onDelete();
      await flush();
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'proj1', 'use-cases', 'UC-SIGNOU'],
        { queryParams: { view: 'diagram' }, state: undefined });
    });

    it('stays, with what was typed, when the save is refused', async () => {
      await open({ useCase: 'UC-SIGNIN', step: 'SP-STEP02' });
      commandServiceMock.execute.mockResolvedValue({ success: false, error: 'This item is being updated. Try again in a moment.' });
      setStepName(1, 'User sends credentials');
      comp.stepsForm.markAsDirty();
      await comp.onSaveAndReturn();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(stepValues()[1].name).toBe('User sends credentials');
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.errorMessage()).toBe('This item is being updated. Try again in a moment.');
    });

    it('Save stays in the editor, still able to go back', async () => {
      await open({ useCase: 'UC-SIGNIN' });
      setStepName(0, 'User opens the page');
      comp.stepsForm.markAsDirty();
      expect(await comp.onSave()).toBe(true);
      fixture.detectChanges();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(q('scenario-back-to-use-case')).not.toBeNull();
    });

    it('offers the way back, and no save, to someone who cannot edit', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await open({ useCase: 'UC-SIGNIN' });
      expect(q('scenario-back-to-use-case')).not.toBeNull();
      expect(q('scenario-save-return')).toBeNull();
      expect(q('scenario-save')).toBeNull();
    });
  });
});
