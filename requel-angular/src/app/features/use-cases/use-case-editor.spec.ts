import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { Location } from '@angular/common';
import { BehaviorSubject, EMPTY, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { UseCaseEditorComponent } from './use-case-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { UseCaseService } from '../../core/use-case.service';
import { ActorService } from '../../core/actor.service';
import { ScenarioService } from '../../core/scenario.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { TermsUsedComponent } from '../../shared/terms-used';
import { UseCaseDiagramsComponent } from './use-case-diagrams';

const MOCK_ACTORS = [
  { id: 1, version: 0, name: 'Customer', text: null, goals: null, referencedByUseCases: null, referencedByStories: null }
];

const MOCK_USE_CASE = {
  id: 30, version: 0, name: 'Place Order', text: 'User places an order.',
  primaryActorName: 'Customer', scenarioId: null,
  goals: [{ id: 1, name: 'Buy product', entityType: 'Goal' }],
  stories: [{ id: 5, name: 'Happy path', entityType: 'Story' }],
  actors: [],
  additionalScenarios: []
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('UseCaseEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let useCaseServiceMock: { getUseCase: ReturnType<typeof vi.fn> };
  let actorServiceMock: { listActors: ReturnType<typeof vi.fn> };
  let scenarioServiceMock: { getScenario: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  let eventStreamServiceMock: { events$: typeof EMPTY; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: UseCaseEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', useCaseId: 'new' }));

    useCaseServiceMock = { getUseCase: vi.fn().mockResolvedValue(MOCK_USE_CASE) };
    actorServiceMock = { listActors: vi.fn().mockResolvedValue(MOCK_ACTORS) };
    scenarioServiceMock = { getScenario: vi.fn().mockResolvedValue(null) };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_USE_CASE })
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
      imports: [UseCaseEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: Location, useValue: { back: vi.fn() } },
        { provide: UseCaseService, useValue: useCaseServiceMock },
        { provide: ActorService, useValue: actorServiceMock },
        { provide: ScenarioService, useValue: scenarioServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(UseCaseEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="use-case-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true when useCaseId param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
  });

  it('loads use case: useCaseName(), goals(), stories() populated', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    expect(useCaseServiceMock.getUseCase).toHaveBeenCalledWith('proj1', 30);
    expect(comp.useCaseName()).toBe('Place Order');
    expect(comp.goals().length).toBe(1);
    expect(comp.stories().length).toBe(1);
  });

  it('#468: its scenario\'s steps read with this use case\'s primary actor', async () => {
    useCaseServiceMock.getUseCase.mockResolvedValue({ ...MOCK_USE_CASE, scenarioId: 40, scenarioName: 'Customer places an order' });
    scenarioServiceMock.getScenario.mockResolvedValue({
      id: 40, version: 0, name: 'places an order', text: null, scenarioType: 'Primary', createdBy: null,
      referencedBy: null, actorRole: 'PRIMARY_ACTOR',
      steps: [
        { id: 1, version: 0, name: 'picks a product', text: null, scenarioType: 'Primary', isScenario: false, scenarioId: null, actorRole: 'PRIMARY_ACTOR' },
        { id: 2, version: 0, name: 'reserves stock', text: null, scenarioType: 'Primary', isScenario: false, scenarioId: null, actorRole: 'SYSTEM' },
        { id: 3, version: 0, name: 'Clerk confirms', text: null, scenarioType: 'Primary', isScenario: false, scenarioId: null },
      ],
    });
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const names = Array.from((fixture.nativeElement as HTMLElement)
      .querySelectorAll('[data-testid="use-case-step-name"]')).map(td => td.textContent?.trim());
    expect(names).toEqual(['Customer picks a product', 'The system reserves stock', 'Clerk confirms']);
  });

  it('actorOptions populated from actorService.listActors', async () => {
    fixture.detectChanges();
    await flush();
    expect(actorServiceMock.listActors).toHaveBeenCalledWith('proj1');
    expect(comp.actorOptions().length).toBe(1);
    expect(comp.actorOptions()[0].label).toBe('Customer');
  });

  it('onSave calls commandService.execute("EditUseCase") with fields', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.patchValue({ name: 'New Use Case', primaryActorName: 'Customer', text: 'Description' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUseCase', expect.objectContaining({
      projectName: 'proj1',
      name: 'New Use Case',
      primaryActorName: 'Customer',
      text: 'Description'
    }));
  });

  // #325: a use case must have a primary actor (the column is NOT NULL), so the form requires one
  // rather than sending a clear the server would refuse.
  it('onSave refuses to save without a primary actor', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.patchValue({ name: 'New Use Case', primaryActorName: '', text: 'Description' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(comp.detailsForm.controls.primaryActorName.hasError('required')).toBe(true);
    expect(commandServiceMock.execute).not.toHaveBeenCalledWith('EditUseCase', expect.anything());
  });

  // #316: the server reads null as "leave it as it is", so a blank description goes as ''.
  it('onSave sends an empty text to clear it', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.patchValue({ name: 'New Use Case', primaryActorName: 'Customer', text: '' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditUseCase', expect.objectContaining({
      name: 'New Use Case',
      text: ''
    }));
  });

  it('onSave sets errorMessage when command fails', async () => {
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Conflict' });
    comp.detailsForm.controls.name.setValue('Test');
    comp.detailsForm.controls.primaryActorName.setValue('Customer');
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(comp.errorMessage()).toBe('Conflict');
    expect(comp.saving()).toBe(false);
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
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('UseCase');
    expect(permissionServiceMock.canDelete).toHaveBeenCalledWith('UseCase');
  });

  it('additionalScenarios() and actors() populated on load', async () => {
    const fullUseCase = {
      ...MOCK_USE_CASE,
      actors: [{ id: 1, version: 0, name: 'Customer', text: null, createdBy: null,
        goals: null, referencedByUseCases: null, referencedByStories: null }],
      additionalScenarios: [{ id: 99, version: 0, name: 'Exception flow', text: null,
        scenarioType: 'Exception', createdBy: null, steps: null, referencedBy: null }]
    };
    useCaseServiceMock.getUseCase.mockResolvedValue(fullUseCase);
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    expect(comp.actors().length).toBe(1);
    expect(comp.additionalScenarios().length).toBe(1);
    expect(comp.additionalScenarios()[0].name).toBe('Exception flow');
  });

  it('#583: lists the relationships that realize it, read-only, and hides the section without any', async () => {
    useCaseServiceMock.getUseCase.mockResolvedValue({
      ...MOCK_USE_CASE,
      relationships: [
        { id: 7, entityKey: 'RL-7Q2K9M', technology: 'HTTPS',
          from: { entityType: 'Actor', id: 1, name: 'Customer' },
          to: { entityType: 'SolutionElement', id: 4, name: 'Web App' } },
        { id: 8, from: { entityType: 'SolutionElement', id: 4, name: 'Web App' },
          to: { entityType: 'SolutionElement', id: 5, name: 'API' } }
      ]
    });
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('[data-testid="use-case-realized-by-row"]');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent.replace(/\s+/g, ' ').trim()).toBe('Customer → Web App · HTTPS');
    expect(rows[0].querySelector('a').getAttribute('href')).toBe('/projects/proj1/model/relationships/RL-7Q2K9M');
    expect(rows[1].textContent.replace(/\s+/g, ' ').trim()).toBe('Web App → API');
    expect(rows[1].querySelector('a').getAttribute('href')).toBe('/projects/proj1/model/relationships/8');
  });

  it('#583: shows no Realized by section when nothing cites the use case', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="use-case-realized-by"]')).toBeNull();
  });

  // #173: trackChanges()/hasChanges() are gone; the form owns dirtiness.
  it('hasUnsavedChanges() follows form.dirty', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.detailsForm.controls.name.setValue('Different Name');
    comp.detailsForm.controls.name.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
  });

  // #173 required test (§10.3). refreshCollections() refetched every collection but never the
  // version, so an association left it stale and the next save 409'd. All eight association
  // commands on this editor bump the use case, so this is the editor where it mattered most.
  // #185. This editor had no guard at all, and the widest window of any of them: ngOnInit awaits
  // loadForProject() and listActors() before the detail GET is even issued.
  it('does not clobber a value typed while the initial load is still in flight', async () => {
    let resolveGet: (useCase: unknown) => void = () => {};
    useCaseServiceMock.getUseCase.mockImplementation(
      () => new Promise(resolve => { resolveGet = resolve; })
    );

    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();

    // The user is faster than the network.
    comp.detailsForm.controls.name.setValue('Typed while loading');
    comp.detailsForm.controls.name.markAsDirty();

    resolveGet({ ...MOCK_USE_CASE, version: 4 });
    await flush();

    expect(comp.detailsForm.controls.name.value).toBe('Typed while loading');
    expect(comp.detailsForm.dirty).toBe(true);
    // Server state still landed, so Save has a usable version to send.
    expect(comp.useCase()?.id).toBe(30);
    expect(comp.goals().length).toBe(1);
  });

  // The SSE subscription called loadUseCase() directly, so a remote change reset the form under
  // the user. The guard now covers that caller too - but the collections must still refresh, or
  // the tables sit stale behind an unsaved rename (the trap #184 found in actor-editor).
  it('refetches on a remote change but does not clobber in-progress edits', async () => {
    const events$ = new Subject<{ targetType: string; targetId: number }>();
    eventStreamServiceMock.events$ = events$.asObservable() as typeof EMPTY;

    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();

    comp.detailsForm.controls.name.setValue('My unsaved rename');
    comp.detailsForm.controls.name.markAsDirty();
    useCaseServiceMock.getUseCase.mockResolvedValue({
      ...MOCK_USE_CASE,
      version: 9,
      goals: [
        { id: 1, name: 'Buy product', entityType: 'Goal' },
        { id: 2, name: 'Added elsewhere', entityType: 'Goal' }
      ]
    });

    events$.next({ targetType: 'UseCase', targetId: 30 });
    await flush();

    // Form untouched...
    expect(comp.detailsForm.controls.name.value).toBe('My unsaved rename');
    expect(comp.detailsForm.dirty).toBe(true);
    // ...while the goals table and the held version both moved on.
    expect(comp.goals().length).toBe(2);
    expect(comp.useCase()?.version).toBe(9);
  });

  describe('wizard version contract (#173)', () => {
    it('takes version from the association response, so a later save does not 409', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
      fixture.detectChanges();
      await flush();
      useCaseServiceMock.getUseCase.mockClear();

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_USE_CASE, version: 5 } });
      await comp.addGoal({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      expect(useCaseServiceMock.getUseCase).not.toHaveBeenCalled();

      commandServiceMock.execute.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_USE_CASE, version: 6 }
      });
      comp.detailsForm.controls.name.setValue('Renamed');
      comp.detailsForm.markAsDirty();
      await comp.onSave();

      const edit = commandServiceMock.execute.mock.calls.find(c => c[0] === 'EditUseCase');
      expect(edit![1].version).toBe(5);
    });

    it('a non-details step just advances - it issues no command of its own', async () => {
      fixture.detectChanges();
      await flush();
      commandServiceMock.execute.mockClear();

      for (const key of ['scenarios', 'goals-stories', 'actors']) {
        const request = { step: { key }, complete: vi.fn(), fail: vi.fn() };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await comp.onStepCommit(request as any);
        expect(request.complete).toHaveBeenCalled();
      }
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });

    it('step 1 captures the use case without navigating away', async () => {
      fixture.detectChanges();
      await flush();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      navigate.mockClear();

      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_USE_CASE, id: 30, version: 1 }
      });
      comp.detailsForm.controls.name.setValue('New Use Case');

      const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      expect(request.complete).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(comp.useCaseId).toBe(30);
    });
  });

  it('addGoal calls AddGoalToGoalContainer and applies the returned use case (no refetch)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    useCaseServiceMock.getUseCase.mockClear();
    commandServiceMock.execute.mockResolvedValue({
      success: true, entity: { ...MOCK_USE_CASE, version: 1, goals: [
        { id: 1, name: 'Buy product', entityType: 'Goal' },
        { id: 10, name: 'New Goal', entityType: 'Goal' }
      ] }
    });
    await comp.addGoal({ id: 10, name: 'New Goal', entityType: 'Goal' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('AddGoalToGoalContainer', expect.objectContaining({
      projectName: 'proj1',
      goalContainerId: 30,
      goalId: 10,
      containerType: 'UseCase'
    }));
    expect(comp.goals().some(g => g.id === 10)).toBe(true);
    // Applied from result.entity; no follow-up use-case GET (and no primary-scenario GET either).
    expect(useCaseServiceMock.getUseCase).not.toHaveBeenCalled();
  });

  it('removeGoal calls RemoveGoalFromGoalContainer', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    const goal = { id: 1, version: 0, name: 'Buy product', text: 'text', createdBy: null,
      relationsFromThisGoal: null, relationsToThisGoal: null, referencedBy: null };
    await comp.removeGoal(goal);
    expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveGoalFromGoalContainer', expect.objectContaining({
      goalContainerId: 30,
      goalId: 1,
      containerType: 'UseCase'
    }));
  });

  it('addStory calls AddStoryToStoryContainer', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    await comp.addStory({ id: 5, name: 'Happy path', entityType: 'Story' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('AddStoryToStoryContainer', expect.objectContaining({
      projectName: 'proj1',
      storyContainerId: 30,
      storyId: 5,
      containerType: 'UseCase'
    }));
  });

  it('removeStory calls RemoveStoryFromStoryContainer', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    const story = { id: 5, version: 0, name: 'Happy path', text: 'text',
      storyType: 'Success' as const, createdBy: null, primaryActorName: null, goals: null, actors: null, referencedBy: null };
    await comp.removeStory(story);
    expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveStoryFromStoryContainer', expect.objectContaining({
      storyContainerId: 30,
      storyId: 5,
      containerType: 'UseCase'
    }));
  });

  it('onCopy calls CopyUseCase and navigates to copy', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    const copy = { ...MOCK_USE_CASE, id: 88 };
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: copy });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onCopy();
    await flush();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('CopyUseCase',
      expect.objectContaining({ useCaseId: 30 }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'use-cases', 88]);
  });

  it('onDelete calls DeleteUseCase and navigates to list', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onDelete();
    await flush();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteUseCase',
      expect.objectContaining({ useCaseId: 30 }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'use-cases']);
  });

  it('navigateTo routes to correct entity path', () => {
    comp.projectName = 'proj1';
    comp.navigateTo('goals', 42);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 42]);
  });
  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadUseCase() is then belt-and-braces for the background callers.
  // Finishes the #131 / #168 migration for this editor.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (entity: unknown) => void = () => {};
      useCaseServiceMock.getUseCase.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="use-case-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('[data-testid="use-case-name"]')).toBeNull();

      resolveGet(MOCK_USE_CASE);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="use-case-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="use-case-name"]')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved there explicitly - otherwise
    // the wizard sits behind the skeleton forever and create becomes unreachable.
    it('renders the create wizard, with no skeleton', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: 'new' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="use-case-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="use-case-wizard"]')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      useCaseServiceMock.getUseCase.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="use-case-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('[data-testid="use-case-name"]')).toBeNull();

      useCaseServiceMock.getUseCase.mockResolvedValue(MOCK_USE_CASE);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="use-case-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="use-case-name"]')).not.toBeNull();
    });

    it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
      useCaseServiceMock.getUseCase.mockResolvedValue({ ...MOCK_USE_CASE, entityKey: 'UC-7Q2K9M' });
      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: 'UC-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(useCaseServiceMock.getUseCase).toHaveBeenLastCalledWith('proj1', 'UC-7Q2K9M');
      expect(comp.useCaseId).toBe(30);

      await comp.reloadFromExternalChange();
      expect(useCaseServiceMock.getUseCase).toHaveBeenLastCalledWith('proj1', 30);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'use-cases', 'UC-7Q2K9M']);
    });

    it('shows the not-found state, with no actions or sections, when the use case read answers 404 (#525)', async () => {
      useCaseServiceMock.getUseCase.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="use-case-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Use case not found');
      expect(el().querySelector('[data-testid="use-case-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="use-case-delete"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
    });

    // Background callers pass skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the entity would be its own bug.
    it('does not blank the form for a background reload', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (entity: unknown) => void = () => {};
      useCaseServiceMock.getUseCase.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reload = (comp as any).loadUseCase(false);
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="use-case-name"]')).not.toBeNull();

      resolveGet(MOCK_USE_CASE);
      await reload;
    });
  });

  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('UseCase');
    expect(button.entityId()).toBe(30);
    expect(button.dirty()).toBe(false);
    comp.detailsForm.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });

  // #576: the Diagrams section sits after the scenarios in the edit view, never in the wizard.
  it('shows the Diagrams section in the edit view, fed the use case and its scenarios', async () => {
    useCaseServiceMock.getUseCase.mockResolvedValue({ ...MOCK_USE_CASE, entityKey: 'UC-30', scenarioId: null });
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: '30' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(UseCaseDiagramsComponent));
    expect(de).not.toBeNull();
    const diagrams = de.componentInstance as UseCaseDiagramsComponent;
    expect(diagrams.projectName()).toBe('proj1');
    expect(diagrams.useCaseId()).toBe(30);
    expect(diagrams.fileStem()).toBe('UC-30');
    expect(diagrams.primaryScenarioName()).toBeNull();
    expect(diagrams.open()).toBe(false);
  });

  it('has no Diagrams section in the create wizard', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', useCaseId: 'new' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(UseCaseDiagramsComponent))).toBeNull();
  });
});
