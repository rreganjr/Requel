import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { StoryEditorComponent } from './story-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef, signal } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { StoryService } from '../../core/story.service';
import { ActorService } from '../../core/actor.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { StreamEventEnvelope } from '../../models/stream';
import { AppWizardStepComponent, WizardCommitRequest } from '../../shared/app-form-wizard';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_ACTORS = [
  { id: 1, version: 0, name: 'Customer', text: null, goals: null, referencedByUseCases: null, referencedByStories: null },
  { id: 2, version: 0, name: 'Admin', text: null, goals: null, referencedByUseCases: null, referencedByStories: null }
];

const MOCK_STORY = {
  id: 20, version: 4, name: 'User logs in', text: 'A user logs in with credentials.',
  storyType: 'Success', primaryActorName: 'Customer', goals: [], actors: [], referencedBy: []
};

const flush = () => new Promise(r => setTimeout(r, 0));

/** A stand-in for the wizard's commit handshake, so the host can be driven directly. */
function commitRequest(key: string): WizardCommitRequest & {
  completed: () => boolean;
  failure: () => string | null;
} {
  let completed = false;
  let failure: string | null = null;
  return {
    step: { key } as AppWizardStepComponent,
    complete: () => {
      completed = true;
    },
    fail: (message: string) => {
      failure = message;
    },
    completed: () => completed,
    failure: () => failure,
  };
}

describe('StoryEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let storyServiceMock: { getStory: ReturnType<typeof vi.fn> };
  let actorServiceMock: { listActors: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  let events$: Subject<StreamEventEnvelope>;
  let eventStreamServiceMock: { events$: Subject<StreamEventEnvelope>; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: StoryEditorComponent;
  let router: Router;

  /** Payload of the nth (0-based) EditStory call. */
  const editStoryCall = (n: number) =>
    commandServiceMock.execute.mock.calls.filter(c => c[0] === 'EditStory')[n]?.[1];

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', storyId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    events$ = new Subject();

    storyServiceMock = { getStory: vi.fn().mockResolvedValue(MOCK_STORY) };
    actorServiceMock = { listActors: vi.fn().mockResolvedValue(MOCK_ACTORS) };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_STORY })
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true)
    };
    eventStreamServiceMock = {
      events$,
      addSubscription: vi.fn().mockResolvedValue(undefined),
      removeSubscription: vi.fn().mockResolvedValue(undefined)
    };

    TestBed.configureTestingModule({
      imports: [StoryEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: StoryService, useValue: storyServiceMock },
        { provide: ActorService, useValue: actorServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(StoryEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  async function renderNew(): Promise<void> {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  /** The saved story, at its first tab or at the one in the address. */
  async function renderExisting(tab?: string): Promise<void> {
    if (tab) queryParamMap$.next(convertToParamMap({ tab }));
    paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  const q = (testid: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`);
  const rowNames = (testid: string): string[] =>
    [...fixture.nativeElement.querySelectorAll(`[data-testid="${testid}"] .rq-rel-row-name`)].map(e => e.textContent.trim());

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="story-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true when storyId param is "new"', async () => {
    await renderNew();
    expect(comp.isNew()).toBe(true);
  });

  it('loads story when storyId param is numeric', async () => {
    await renderExisting();
    expect(storyServiceMock.getStory).toHaveBeenCalledWith('proj1', 20);
    expect(comp.storyName()).toBe('User logs in');
    expect(comp.story()?.id).toBe(20);
  });

  it('actorOptions populated from actorService.listActors', async () => {
    await renderNew();
    expect(actorServiceMock.listActors).toHaveBeenCalledWith('proj1');
    expect(comp.actorOptions().length).toBe(2);
    expect(comp.actorOptions()[0].label).toBe('Customer');
  });

  it('loads all four fields into the reactive form', async () => {
    await renderExisting();
    expect(comp.detailsForm.getRawValue()).toEqual({
      name: 'User logs in',
      storyType: 'Success',
      primaryActorName: 'Customer',
      text: 'A user logs in with credentials.',
    });
    expect(comp.detailsForm.pristine).toBe(true);
  });

  it('treats a missing primaryActorName as empty rather than null', async () => {
    storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, primaryActorName: null });
    await renderExisting();
    expect(comp.detailsForm.controls.primaryActorName.value).toBe('');
  });

  it('onSave calls commandService.execute("EditStory") with story fields', async () => {
    await renderExisting();
    comp.detailsForm.setValue({
      name: 'My Story', storyType: 'Success', primaryActorName: 'Admin', text: 'Story content'
    });
    await comp.onSave();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditStory', expect.objectContaining({
      projectName: 'proj1',
      name: 'My Story',
      text: 'Story content',
      storyTypeName: 'Success',
      primaryActorName: 'Admin'
    }));
  });

  // #325: the server reads null as "leave the actor as it is", so clearing sends ''.
  it('sends a cleared primary actor as an empty string', async () => {
    await renderExisting();
    comp.detailsForm.patchValue({ primaryActorName: '' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();

    expect(editStoryCall(0)).toEqual(expect.objectContaining({ primaryActorName: '' }));
  });

  // The p-select clear (x) sets the control to null despite nonNullable.
  it('sends an actor cleared with the clear button as an empty string', async () => {
    await renderExisting();
    comp.detailsForm.controls.primaryActorName.setValue(null as unknown as string);
    comp.detailsForm.markAsDirty();
    await comp.onSave();

    expect(editStoryCall(0)).toEqual(expect.objectContaining({ primaryActorName: '' }));
  });

  describe('the edit-mode Save policy', () => {
    it('replaces the old trackChanges()/hasChanges() pair with the form dirty state', async () => {
      await renderExisting();
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(comp.canSave()).toBe(false);

      comp.detailsForm.controls.name.setValue('Modified Name');
      comp.detailsForm.controls.name.markAsDirty();

      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.canSave()).toBe(true);
    });

    it('is disabled again after a successful save', async () => {
      await renderExisting();
      comp.detailsForm.patchValue({ name: 'Renamed' });
      comp.detailsForm.markAsDirty();
      await comp.onSave();

      expect(comp.canSave()).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('is disabled while the name is blank', async () => {
      await renderExisting();
      comp.detailsForm.patchValue({ name: '' });
      comp.detailsForm.markAsDirty();
      expect(comp.canSave()).toBe(false);
    });

    it('refuses an invalid form without calling the command', async () => {
      await renderExisting();
      commandServiceMock.execute.mockClear();
      comp.detailsForm.patchValue({ name: '' });
      await comp.onSave();

      expect(commandServiceMock.execute).not.toHaveBeenCalled();
      expect(comp.detailsForm.controls.name.touched).toBe(true);
    });
  });

  describe('the create wizard', () => {
    it('renders the wizard on the create route and not on the edit route', async () => {
      await renderNew();
      expect(fixture.nativeElement.querySelector('app-form-wizard')).not.toBeNull();

      await renderExisting();
      expect(fixture.nativeElement.querySelector('app-form-wizard')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="story-save"]')).not.toBeNull();
    });

    it('offers Details, Goals and Additional Actors as the three steps', async () => {
      await renderNew();
      const keys = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="wizard-step-"]')
      ).map(n => n.getAttribute('data-testid'));

      expect(keys).toEqual(['wizard-step-details', 'wizard-step-goals', 'wizard-step-actors']);
    });

    it('starts on details with the default story type and no id', async () => {
      await renderNew();
      expect(comp.wizardStep).toBe('details');
      expect(comp.detailsForm.controls.storyType.value).toBe('Success');
      expect(comp.storyId).toBeNull();
    });

    it('creates the story on the details commit, without a storyId or version', async () => {
      await renderNew();
      comp.detailsForm.setValue({
        name: 'User logs out', storyType: 'Success', primaryActorName: 'Customer', text: 'Bye.'
      });

      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(editStoryCall(0)).toEqual({
        projectName: 'proj1',
        name: 'User logs out',
        text: 'Bye.',
        storyTypeName: 'Success',
        primaryActorName: 'Customer'
      });
      expect(request.completed()).toBe(true);
      expect(comp.storyId).toBe(20);
    });

    it('hydrates goals and actors after create so the later steps have data', async () => {
      await renderNew();
      comp.detailsForm.patchValue({ name: 'User logs out' });
      await comp.onStepCommit(commitRequest('details'));

      expect(storyServiceMock.getStory).toHaveBeenCalledWith('proj1', 20);
      expect(comp.story()?.id).toBe(20);
    });

    it('advances the optional steps without calling the API', async () => {
      await renderNew();
      commandServiceMock.execute.mockClear();

      const goals = commitRequest('goals');
      await comp.onStepCommit(goals);
      const actors = commitRequest('actors');
      await comp.onStepCommit(actors);

      expect(goals.completed()).toBe(true);
      expect(actors.completed()).toBe(true);
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });

    it('reports a failed create on the step instead of advancing', async () => {
      commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Name conflict' });
      await renderNew();
      comp.detailsForm.patchValue({ name: 'Duplicate' });

      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(request.completed()).toBe(false);
      expect(request.failure()).toBe('Name conflict');
      expect(comp.storyId).toBeNull();
    });

    it('navigates to the saved story when the wizard finishes', async () => {
      await renderNew();
      comp.detailsForm.patchValue({ name: 'User logs out' });
      await comp.onStepCommit(commitRequest('details'));

      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'stories', 20]);
    });
  });

  describe('the version contract', () => {
    it('adopts the version from the response and sends it on the next save', async () => {
      await renderExisting();
      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { ...MOCK_STORY, version: 11 }
      });

      comp.detailsForm.patchValue({ name: 'First rename' });
      comp.detailsForm.markAsDirty();
      await comp.onSave();
      comp.detailsForm.patchValue({ name: 'Second rename' });
      comp.detailsForm.markAsDirty();
      await comp.onSave();

      expect(editStoryCall(0)).toEqual(expect.objectContaining({ storyId: 20, version: 4 }));
      expect(editStoryCall(1)).toEqual(expect.objectContaining({ storyId: 20, version: 11 }));
    });

    it('sends the refreshed version when the user steps back to Details and re-commits', async () => {
      await renderNew();
      comp.detailsForm.patchValue({ name: 'User logs out' });
      await comp.onStepCommit(commitRequest('details'));

      comp.detailsForm.patchValue({ name: 'User signs out' });
      const second = commitRequest('details');
      await comp.onStepCommit(second);

      expect(editStoryCall(0)['version']).toBeUndefined();
      expect(editStoryCall(1)).toEqual(expect.objectContaining({ storyId: 20, version: 4 }));
      expect(second.completed()).toBe(true);
    });

    it('recovers from a stale-version 409 by refetching and keeping the step', async () => {
      await renderExisting();
      storyServiceMock.getStory.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        status: 409,
        code: 'STALE_VERSION',
        error: 'Story has been changed by another user.'
      });

      comp.detailsForm.patchValue({ name: 'Renamed' });
      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(storyServiceMock.getStory).toHaveBeenCalledWith('proj1', 20);
      expect(request.completed()).toBe(false);
      expect(request.failure()).toContain('changed elsewhere');
    });

    it('treats a non-409 failure as an ordinary error, with no refetch', async () => {
      await renderExisting();
      storyServiceMock.getStory.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        status: 400,
        error: 'Name is required.'
      });

      comp.detailsForm.patchValue({ name: 'Renamed' });
      comp.detailsForm.markAsDirty();
      await comp.onSave();

      expect(storyServiceMock.getStory).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toBe('Name is required.');
    });

    it('keeps unsaved edits on a reload but still takes the new version', async () => {
      // The first implementation had no guard here at all and overwrote whatever the user was
      // typing. The second guarded only SSE-driven reloads, so the initial load still did.
      await renderExisting();
      comp.detailsForm.controls.name.setValue('Local edit');
      comp.detailsForm.controls.name.markAsDirty();

      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, name: 'Remote edit', version: 15 });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (comp as any).loadStory();

      expect(comp.detailsForm.controls.name.value).toBe('Local edit');

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: MOCK_STORY });
      await comp.onSave();
      expect(editStoryCall(0)).toEqual(expect.objectContaining({ version: 15 }));
    });

    // The initial load is the case that actually bit: form-wizard.e2e.ts typed into the edit
    // form before the detail GET resolved, the reset landed on top, and Save stayed disabled
    // with the typed value gone.
    it('does not clobber a value typed while the initial load is still in flight', async () => {
      let resolveGet: (story: unknown) => void = () => {};
      storyServiceMock.getStory.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
      fixture.detectChanges();
      await flush();

      // The user is faster than the network.
      comp.detailsForm.controls.name.setValue('Typed while loading');
      comp.detailsForm.controls.name.markAsDirty();

      resolveGet({ ...MOCK_STORY, name: 'User logs in', version: 4 });
      await flush();

      expect(comp.detailsForm.controls.name.value).toBe('Typed while loading');
      expect(comp.detailsForm.dirty).toBe(true);
      // Server state still landed, so Save has a usable version to send.
      expect(comp.story()?.id).toBe(20);

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: MOCK_STORY });
      await comp.onSave();
      expect(editStoryCall(0)).toEqual(expect.objectContaining({
        name: 'Typed while loading', version: 4
      }));
    });
  });

  // Regression #179, updated for #180. AddGoal/RemoveGoal/AddActor/RemoveActor all merge the
  // container — here the story — bumping its @Version. Since #178 they return the merged story as
  // result.entity, so the component reads the new version and lists off the response instead of
  // refetching. Before this, adding a goal and then saving the name gave a 409 the user could not
  // avoid.
  describe('association result (#179/#180)', () => {
    const GOAL_A = { id: 7, name: 'Avoid late fees', entityType: 'Goal' };
    const GOAL_B = { id: 8, name: 'Buy quickly', entityType: 'Goal' };
    const ACTOR_A = { id: 1, name: 'Customer', entityType: 'Actor' };

    /** The association command returns the merged story as `result.entity` (#180). */
    function associationSucceeds(entity: unknown = MOCK_STORY): void {
      commandServiceMock.execute.mockResolvedValue({ success: true, entity });
    }

    /** Renames and saves, so the version the component now holds shows up on the wire. */
    async function saveAndReadVersion(): Promise<number | undefined> {
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: MOCK_STORY });
      comp.detailsForm.patchValue({ name: 'Renamed after association' });
      comp.detailsForm.markAsDirty();
      await comp.onSave();
      return editStoryCall(0)?.['version'] as number | undefined;
    }

    it.each([
      ['onGoalSelected', GOAL_A, 5],
      ['onRemoveGoal', GOAL_A, 6],
      ['onActorSelected', ACTOR_A, 7],
      ['onRemoveActor', ACTOR_A, 8],
    ] as const)('%s takes the bumped version from the response and sends it on the next save', async (method, ref, bumped) => {
      await renderExisting();
      storyServiceMock.getStory.mockClear();
      associationSucceeds({ ...MOCK_STORY, version: bumped });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (comp as any)[method](ref);

      // No follow-up GET: the version came off result.entity.
      expect(storyServiceMock.getStory).not.toHaveBeenCalled();
      // Without it this would still be MOCK_STORY's 4 and the save would 409.
      expect(await saveAndReadVersion()).toBe(bumped);
    });

    it('onActorSelected sends AddActorToActorContainer with containerType Story', async () => {
      await renderExisting();
      associationSucceeds();
      await comp.onActorSelected(ACTOR_A);
      expect(commandServiceMock.execute).toHaveBeenCalledWith('AddActorToActorContainer',
        expect.objectContaining({
          projectName: 'proj1',
          actorContainerId: 20,
          actorId: 1,
          containerType: 'Story'
        }));
    });

    it('onRemoveActor sends RemoveActorFromActorContainer with containerType Story', async () => {
      await renderExisting();
      associationSucceeds();
      await comp.onRemoveActor(ACTOR_A);
      expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveActorFromActorContainer',
        expect.objectContaining({
          projectName: 'proj1',
          actorContainerId: 20,
          actorId: 1,
          containerType: 'Story'
        }));
    });

    it('takes the goals list from the response instead of patching it locally', async () => {
      await renderExisting();
      storyServiceMock.getStory.mockClear();
      // The server sorted, renamed and assigned — none of which a local patch could know.
      associationSucceeds({ ...MOCK_STORY, version: 5, goals: [GOAL_A, GOAL_B] });

      await comp.onGoalSelected(GOAL_A);

      expect(comp.story()?.goals).toEqual([GOAL_A, GOAL_B]);
      expect(comp.existingGoalIds()).toEqual([7, 8]);
      expect(storyServiceMock.getStory).not.toHaveBeenCalled();
    });

    it('ignores an out-of-order response so the newer one wins', async () => {
      await renderExisting();

      // Two removes in flight at once — two clicks on the goals table. Their command responses are
      // held so they can be resolved in the wrong order on purpose.
      const resolvers: Array<(result: unknown) => void> = [];
      commandServiceMock.execute.mockImplementation(
        () => new Promise(resolve => resolvers.push(resolve))
      );

      const first = comp.onRemoveGoal(GOAL_A);
      await flush();
      const second = comp.onRemoveGoal(GOAL_B);
      await flush();
      expect(resolvers.length).toBe(2);

      // Newer response lands first, then the older one — the case the version guard exists for.
      resolvers[1]({ success: true, entity: { ...MOCK_STORY, version: 9, goals: [] } });
      resolvers[0]({ success: true, entity: { ...MOCK_STORY, version: 7, goals: [GOAL_B] } });
      await Promise.all([first, second]);

      // Unguarded, the stale response would resurrect GOAL_B and roll the version back to 7.
      expect(comp.story()?.goals).toEqual([]);
      expect(comp.story()?.version).toBe(9);
      expect(await saveAndReadVersion()).toBe(9);
    });

    it('leaves the held version and list unchanged when the response carries no entity', async () => {
      await renderExisting();
      associationSucceeds(null);

      await comp.onGoalSelected(GOAL_A);

      // Nothing is surfaced, the held version is still sent, and any resulting 409 is reported
      // through recoverFromStaleVersion() on the next save.
      expect(comp.errorMessage()).toBeNull();
      expect(comp.story()?.goals).toEqual([]);
      expect(await saveAndReadVersion()).toBe(4);
    });

    it('does not refresh when the association command fails', async () => {
      await renderExisting();
      storyServiceMock.getStory.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: false, status: 400, error: 'Goal already associated.'
      });

      await comp.onGoalSelected(GOAL_A);

      expect(storyServiceMock.getStory).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toBe('Goal already associated.');
    });
  });

  describe('acceptance criteria (#578)', () => {
    const PAY = { entityType: 'Scenario', id: 31, name: 'Pay for the cart' };

    it('lists the story\'s scenarios in order, each linked to its editor', async () => {
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY,
        scenarios: [PAY, { entityType: 'Scenario', id: 32, name: 'Card declined' }] });
      await renderExisting('traceability');
      expect(rowNames('story-scenario-row')).toEqual(['Pay for the cart', 'Card declined']);
      const link = fixture.nativeElement.querySelector('[data-testid="story-scenario-link"]') as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe('/projects/proj1/scenarios/31');
    });

    it('adds and removes a scenario, taking the story from the response', async () => {
      await renderExisting();
      const bumped = { ...MOCK_STORY, version: 5, scenarios: [PAY] };
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: bumped });
      await comp.onScenarioSelected(PAY);
      expect(commandServiceMock.execute).toHaveBeenCalledWith('AddScenarioToStory',
        { projectName: 'proj1', storyId: 20, scenarioId: 31 });
      expect(comp.story()?.scenarios).toEqual([PAY]);
      expect(comp.existingScenarioIds()).toEqual([31]);

      commandServiceMock.execute.mockResolvedValue({ success: true,
        entity: { ...MOCK_STORY, version: 6, scenarios: [] } });
      await comp.onRemoveScenario(PAY);
      expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveScenarioFromStory',
        { projectName: 'proj1', storyId: 20, scenarioId: 31 });
      expect(comp.story()?.scenarios).toEqual([]);
    });

    it('creates a scenario for the story, named for it', async () => {
      await renderExisting('traceability');
      const button = fixture.nativeElement.querySelector('[data-testid="story-create-scenario"] button') as HTMLButtonElement;
      button.click();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'scenarios', 'new'],
        { queryParams: { story: 20, scenarioName: 'User logs in' } });
    });

    it('offers no scenario actions to a reader', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await renderExisting('traceability');
      expect(q('story-scenarios')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="story-add-scenario"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="story-create-scenario"]')).toBeNull();
    });
  });

  describe('the page of a saved story (#626)', () => {
    const PROSE = 'The books close late.\n\nBuddy asks:\n  - why?\n  - since when?\n\n\nNobody <b>knows</b>.';
    const PROJECT = { entityType: 'Project', id: 7, name: 'proj1' };
    const CLOSE = { entityType: 'UseCase', id: 41, name: 'Close the books', entityKey: 'UC-7Q2K9M' };
    const LINKED = {
      ...MOCK_STORY, text: PROSE, referencedBy: [PROJECT, CLOSE],
      goals: [{ entityType: 'Goal', id: 5, name: 'Report on time' }],
      scenarios: [{ entityType: 'Scenario', id: 31, name: 'Month end' }, { entityType: 'Scenario', id: 30, name: 'Year end' }],
      actors: [{ entityType: 'Actor', id: 2, name: 'Admin' }],
    };
    const tabs = () => [...fixture.nativeElement.querySelectorAll('.rq-tabs a')].map(a => a.textContent.replace(/\s+/g, ' ').trim());

    beforeEach(() => storyServiceMock.getStory.mockResolvedValue(LINKED));

    it('is prose for someone who cannot edit, with its paragraphs and line breaks and nothing interpreted', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await renderExisting();
      const paragraphs = [...q('story-reader')!.querySelectorAll('p')].map(p => p.textContent);
      expect(paragraphs).toEqual(['The books close late.', 'Buddy asks:\n  - why?\n  - since when?', 'Nobody <b>knows</b>.']);
      expect(q('story-header-actor')!.textContent).toBe('Primary actor Customer');
      expect(q('story-header-type')!.textContent!.trim()).toBe('Success');
      expect(q('story-edit-form')).toBeNull();
      expect(q('story-save')).toBeNull();
      expect(q('story-copy')).toBeNull();
    });

    it('keeps paragraphs written with Windows line ends, and says so when there is no text', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      storyServiceMock.getStory.mockResolvedValue({ ...LINKED, text: 'One.\r\n\r\nTwo.' });
      await renderExisting();
      expect(comp.paragraphs()).toEqual(['One.', 'Two.']);

      comp.story.set({ ...comp.story()!, text: ' \n ' });
      fixture.detectChanges();
      expect(q('story-reader-empty')!.textContent).toContain('no text yet');
    });

    it('is the form for someone who can edit, with the primary actor in it and not above it', async () => {
      await renderExisting();
      expect(q('story-reader')).toBeNull();
      expect(q('story-save')!.textContent).toContain('Save story');
      expect((q('story-text') as HTMLTextAreaElement).value).toBe(PROSE);
      expect(q('story-header-actor')).toBeNull();

      queryParamMap$.next(convertToParamMap({ tab: 'traceability' }));
      fixture.detectChanges();
      expect(q('story-header-actor')!.textContent).toBe('Primary actor Customer');
    });

    it('follows a permission that changes while it is open, and keeps what was typed', async () => {
      const canEdit = signal(true);
      permissionServiceMock.canEdit.mockImplementation(() => canEdit());
      await renderExisting();
      comp.detailsForm.controls.text.setValue('Half a sentence');
      comp.detailsForm.markAsDirty();

      canEdit.set(false);
      fixture.detectChanges();
      expect(q('story-reader')!.textContent).toContain('The books close late.');
      canEdit.set(true);
      fixture.detectChanges();
      expect((q('story-text') as HTMLTextAreaElement).value).toBe('Half a sentence');
    });

    it('lists the goals, use cases and scenarios on Traceability, and counts them without the project', async () => {
      await renderExisting('traceability');
      expect(tabs()).toEqual(['Story', 'Traceability 4', 'Actors', 'Notes & issues']);
      expect(rowNames('story-goal-row')).toEqual(['Report on time']);
      expect(rowNames('story-referrer-row')).toEqual(['Close the books']);
      expect(rowNames('story-scenario-row')).toEqual(['Month end', 'Year end']);
      expect(q('story-referrer-link')!.getAttribute('href')).toBe('/projects/proj1/use-cases/UC-7Q2K9M');
      // The project's id must not keep a use case with the same id out of the picker.
      expect(comp.existingReferrerIds()).toEqual([41]);
    });

    it('has empty lists and no count for a story with only its project', async () => {
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, referencedBy: [PROJECT] });
      await renderExisting('traceability');
      expect(tabs()[1]).toBe('Traceability');
      expect(q('story-goals-empty')!.textContent).toBe('No goals linked yet.');
      expect(q('story-referenced-by-empty')!.textContent).toBe('No use case uses this story yet.');
      expect(q('story-scenarios-empty')!.textContent).toBe('No scenarios linked yet.');
    });

    it('shows an added use case, and counts it', async () => {
      await renderExisting('traceability');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: null });
      const both = { ...LINKED, version: 5, referencedBy: [PROJECT, CLOSE, { entityType: 'UseCase', id: 42, name: 'File the report' }] };
      storyServiceMock.getStory.mockResolvedValue(both);
      await comp.onReferrerSelected({ entityType: 'UseCase', id: 42, name: 'File the report' });
      fixture.detectChanges();
      expect(rowNames('story-referrer-row')).toEqual(['Close the books', 'File the report']);
      expect(tabs()[1]).toBe('Traceability 5');
    });

    it('shows the primary actor, linked to its page, and then the additional ones', async () => {
      await renderExisting('actors');
      expect(rowNames('story-primary-actor-row')).toEqual(['Customer']);
      expect(q('story-primary-actor-link')!.getAttribute('href')).toBe('/projects/proj1/actors/1');
      expect(rowNames('story-additional-actor-row')).toEqual(['Admin']);

      comp.story.set({ ...comp.story()!, primaryActorName: null, actors: [] });
      fixture.detectChanges();
      expect(q('story-primary-actor-section-empty')!.textContent).toBe('No primary actor assigned.');
      expect(q('story-additional-actors-empty')!.textContent).toBe('No additional actors assigned.');
      expect(q('story-header-actor')).toBeNull();
    });

    it('names a primary actor it cannot find, without a link', async () => {
      actorServiceMock.listActors.mockResolvedValue([]);
      await renderExisting('actors');
      expect(rowNames('story-primary-actor-row')).toEqual(['Customer']);
      expect(q('story-primary-actor-link')).toBeNull();
    });

    it('gives someone who cannot edit the links and none of the actions', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      for (const tab of ['traceability', 'actors']) {
        queryParamMap$.next(convertToParamMap({ tab }));
        await renderExisting(tab);
      }
      for (const link of ['story-goal-link', 'story-referrer-link', 'story-scenario-link', 'story-additional-actor-link']) {
        expect(q(link), link).not.toBeNull();
      }
      for (const action of ['story-add-goal', 'story-remove-goal', 'story-add-referrer', 'story-remove-referrer', 'story-add-scenario',
        'story-remove-scenario', 'story-create-scenario', 'story-add-actor', 'story-remove-additional-actor', 'story-change-primary-actor']) {
        expect(q(action), action).toBeNull();
      }
      expect(q('story-goals-hint')).toBeNull();
    });

    it('goes to the form to change the primary actor', async () => {
      await renderExisting('actors');
      q('story-change-primary-actor')!.querySelector('button')!.click();
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: null }, queryParamsHandling: 'merge' }));
    });

    it('shows what was saved above the tabs', async () => {
      await renderExisting('traceability');
      comp.detailsForm.patchValue({ storyType: 'Exception', primaryActorName: 'Admin' });
      comp.detailsForm.markAsDirty();
      commandServiceMock.execute.mockResolvedValue({ success: true,
        entity: { ...LINKED, version: 5, storyType: 'Exception', primaryActorName: 'Admin' } });
      await comp.onSave();
      fixture.detectChanges();
      expect(q('story-header-type')!.textContent!.trim()).toBe('Exception');
      expect(q('story-header-actor')!.textContent).toBe('Primary actor Admin');
    });
  });

  describe('unsaved changes while another tab is used (#626)', () => {
    const changed = () => events$.next({ eventType: 'Data', targetType: 'Story', targetId: 20, payload: null });
    const GOAL = { entityType: 'Goal', id: 5, name: 'Report on time' };

    async function renderWithDraft(): Promise<void> {
      await renderExisting();
      comp.detailsForm.controls.text.setValue('A better story.');
      comp.detailsForm.controls.text.markAsDirty();
      queryParamMap$.next(convertToParamMap({ tab: 'traceability' }));
      fixture.detectChanges();
    }

    it('keeps them, and says nothing when only the links changed, here or elsewhere', async () => {
      await renderWithDraft();
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_STORY, version: 5, goals: [GOAL] } });
      await comp.onGoalSelected(GOAL);
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, goals: [GOAL] });
      changed();
      await flush();
      fixture.detectChanges();

      expect(rowNames('story-goal-row')).toEqual(['Report on time']);
      expect(q('story-update-banner')).toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('warns, on whatever tab is open, when the story itself was changed elsewhere', async () => {
      await renderWithDraft();
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, text: 'Someone else wrote this.' });
      changed();
      await flush();
      fixture.detectChanges();
      expect(q('story-update-banner')).not.toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');

      // Dismissed, it comes back for the next change and not for this one again.
      comp.keepDraft();
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(false);
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 6, name: 'Renamed elsewhere' });
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(true);

      await comp.reloadFromExternalChange();
      expect(comp.detailsForm.controls.name.value).toBe('Renamed elsewhere');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('warns when the user started typing while the change was being read', async () => {
      await renderExisting();
      let answer: (story: unknown) => void = () => {};
      storyServiceMock.getStory.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      changed();
      comp.detailsForm.controls.text.setValue('A better story.');
      comp.detailsForm.controls.text.markAsDirty();
      answer({ ...MOCK_STORY, version: 5, text: 'Someone else wrote this.' });
      await flush();
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');
      expect(comp.updateAvailable()).toBe(true);
    });

    it('comes back when the user types on after Reload, before it arrives', async () => {
      await renderWithDraft();
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, text: 'Someone else wrote this.' });
      changed();
      await flush();
      const reloading = comp.reloadFromExternalChange();
      comp.detailsForm.controls.text.setValue('A better story, still.');
      comp.detailsForm.controls.text.markAsDirty();
      await reloading;
      expect(comp.updateAvailable()).toBe(true);
    });

    it('keeps the text and offers Reload when a save finds the story changed elsewhere', async () => {
      await renderWithDraft();
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'stale' });
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, text: 'Someone else wrote this.' });
      await comp.onSave();
      // Its event can come after the answer to the save.
      changed();
      await flush();
      fixture.detectChanges();
      expect(q('story-editor-error')!.textContent).toContain('nothing was saved. Your changes are still here.');
      expect(q('story-update-banner')).not.toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');

      await comp.reloadFromExternalChange();
      expect(comp.errorMessage()).toBeNull();

      comp.detailsForm.controls.text.setValue('A better story.');
      comp.detailsForm.controls.text.markAsDirty();
      storyServiceMock.getStory.mockRejectedValue(new Error('down'));
      await comp.onSave();
      expect(comp.errorMessage()).toContain('could not be loaded');
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');
    });

    it('shows a change that adding a link brought in, when nothing was typed', async () => {
      await renderExisting();
      commandServiceMock.execute.mockResolvedValue({ success: true,
        entity: { ...MOCK_STORY, version: 6, text: 'Someone else wrote this.', goals: [GOAL] } });
      await comp.onGoalSelected(GOAL);
      expect(comp.detailsForm.controls.text.value).toBe('Someone else wrote this.');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('warns when adding a link is what brings the change in', async () => {
      await renderWithDraft();
      commandServiceMock.execute.mockResolvedValue({ success: true,
        entity: { ...MOCK_STORY, version: 6, text: 'Someone else wrote this.', goals: [GOAL] } });
      await comp.onGoalSelected(GOAL);
      expect(comp.updateAvailable()).toBe(true);
    });

    it('warns when resolving an issue changed the story, and only then', async () => {
      await renderWithDraft();
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(false);
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, text: 'A user logs in with a password.' });
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(true);
    });

    it('keeps what was typed while a save was on its way as unsaved', async () => {
      await renderWithDraft();
      let saved: (result: unknown) => void = () => {};
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      comp.detailsForm.controls.text.setValue('A better story. And more.');
      saved({ success: true, entity: { ...MOCK_STORY, version: 5, text: 'A better story.' } });
      await saving;
      expect(comp.hasUnsavedChanges()).toBe(true);

      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 5, text: 'A better story.' });
      changed();
      await flush();
      expect(comp.detailsForm.controls.text.value).toBe('A better story. And more.');
      expect(comp.updateAvailable()).toBe(false);
    });

    it('does not go back to the story from before a save, when a read of it answers late', async () => {
      await renderWithDraft();
      let answer: (story: unknown) => void = () => {};
      storyServiceMock.getStory.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      changed();
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_STORY, version: 5, text: 'A better story.' } });
      await comp.onSave();
      answer(MOCK_STORY);
      await flush();
      expect(comp.detailsForm.controls.text.value).toBe('A better story.');
      expect(comp.story()?.version).toBe(5);
    });

    it('shows what someone saved right after this save, when that is here first', async () => {
      await renderWithDraft();
      let saved: (result: unknown) => void = () => {};
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, version: 6, text: 'Someone else wrote this.' });
      changed();
      await flush();
      saved({ success: true, entity: { ...MOCK_STORY, version: 5, text: 'A better story.' } });
      await saving;
      expect(comp.detailsForm.controls.text.value).toBe('Someone else wrote this.');
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('another story opened in the same page (#626)', () => {
    const OTHER = { ...MOCK_STORY, id: 21, version: 0, name: 'User logs out', text: 'A user logs out.' };
    const GOAL = { entityType: 'Goal', id: 5, name: 'Report on time' };

    async function openOther(): Promise<void> {
      storyServiceMock.getStory.mockResolvedValue(OTHER);
      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '21' }));
      await flush();
      fixture.detectChanges();
    }
    function type(text: string): void {
      comp.detailsForm.controls.text.setValue(text);
      comp.detailsForm.controls.text.markAsDirty();
    }

    it('gets the live updates, in place of the one before it', async () => {
      await renderExisting();
      await openOther();
      expect(eventStreamServiceMock.removeSubscription).toHaveBeenCalledWith('Story', 20);
      expect(eventStreamServiceMock.addSubscription).toHaveBeenLastCalledWith('Story', 21);
      storyServiceMock.getStory.mockResolvedValue({ ...OTHER, version: 1, name: 'User signs out' });
      events$.next({ eventType: 'Data', targetType: 'Story', targetId: 21, payload: null });
      await flush();
      expect(comp.storyName()).toBe('User signs out');
    });

    it('opens without the last one\'s error', async () => {
      await renderExisting();
      type('Not saved');
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 0, error: 'Could not reach the server.' });
      await comp.onSave();
      await openOther();
      expect(comp.errorMessage()).toBeNull();
    });

    it('is not touched by a save or a link of the last one that answers late', async () => {
      await renderExisting();
      type('Edited');
      const answers: ((result: unknown) => void)[] = [];
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
      const pending = [comp.onSave(), comp.onGoalSelected(GOAL)];
      await openOther();
      answers[0]({ success: true, entity: { ...MOCK_STORY, version: 5, text: 'Edited' } });
      answers[1]({ success: true, entity: { ...MOCK_STORY, version: 6, goals: [GOAL] } });
      await Promise.all(pending);
      expect(comp.story()).toEqual(OTHER);

      type('A user logs out. Twice.');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...OTHER, version: 1 } });
      await comp.onSave();
      expect(editStoryCall(1)).toEqual(expect.objectContaining({ storyId: 21, version: 0, text: 'A user logs out. Twice.' }));
    });

    it('takes no review of the last one, and closes a question about it (#627)', async () => {
      await renderExisting();
      const close = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'close');
      comp.onDelete();
      await openOther();
      expect(close).toHaveBeenCalled();
      comp.onReviewChanged({ id: 20, version: 12, review: { status: 'Approved', changedSinceApproval: false } });
      type('Edited');
      await comp.onSave();
      expect(editStoryCall(0)).toEqual(expect.objectContaining({ storyId: 21, version: 0 }));
    });

    it('offers a retry when what it needs could not be loaded', async () => {
      await renderExisting();
      actorServiceMock.listActors.mockRejectedValueOnce(new Error('down'));
      await openOther();
      expect(q('story-editor-load-error')).not.toBeNull();
      comp.retryLoad();
      await flush();
      fixture.detectChanges();
      expect((q('story-name') as HTMLInputElement).value).toBe('User logs out');
    });

    it('does not carry over what was typed in the last one', async () => {
      await renderExisting();
      type('Discarded');
      storyServiceMock.getStory.mockResolvedValue(OTHER);
      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '21' }));
      expect(comp.loading()).toBe(true);
      await flush();
      expect(comp.detailsForm.getRawValue()).toEqual(expect.objectContaining({ name: 'User logs out', text: 'A user logs out.' }));
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  it('onDelete triggers confirm then calls execute("DeleteStory")', async () => {
    await renderExisting();

    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());

    comp.onDelete();
    await flush();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteStory', expect.objectContaining({
      projectName: 'proj1',
      storyId: 20
    }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'stories']);
  });
  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadStory() is then belt-and-braces for the background callers.
  // Finishes the #131 / #168 migration for this editor.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (story: unknown) => void = () => {};
      storyServiceMock.getStory.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="story-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('[data-testid="story-name"]')).toBeNull();

      resolveGet(MOCK_STORY);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="story-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-name"]')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved synchronously in ngOnInit -
    // otherwise the wizard sits behind the skeleton forever and create is unreachable.
    it('renders the create wizard immediately, with no skeleton', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="story-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-wizard"]')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      storyServiceMock.getStory.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="story-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('[data-testid="story-name"]')).toBeNull();

      storyServiceMock.getStory.mockResolvedValue(MOCK_STORY);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="story-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-name"]')).not.toBeNull();
    });

    it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
      storyServiceMock.getStory.mockResolvedValue({ ...MOCK_STORY, entityKey: 'ST-7Q2K9M' });
      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: 'ST-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(storyServiceMock.getStory).toHaveBeenLastCalledWith('proj1', 'ST-7Q2K9M');
      expect(comp.storyId).toBe(20);

      await comp.reloadFromExternalChange();
      expect(storyServiceMock.getStory).toHaveBeenLastCalledWith('proj1', 20);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'stories', 'ST-7Q2K9M']);
    });

    it('shows the not-found state, with no actions or sections, when the story read answers 404 (#525)', async () => {
      storyServiceMock.getStory.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="story-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Story not found');
      expect(el().querySelector('[data-testid="story-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-back"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-copy"]')).toBeNull();
      expect(el().querySelector('[data-testid="story-delete"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
    });

    // Background callers pass skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the entity would be its own bug.
    it('does not blank the form for a background reload', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (story: unknown) => void = () => {};
      storyServiceMock.getStory.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reload = (comp as any).loadStory(false);
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="story-name"]')).not.toBeNull();

      resolveGet(MOCK_STORY);
      await reload;
    });
  });

  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', storyId: '20' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('Story');
    expect(button.entityId()).toBe(20);
    expect(button.dirty()).toBe(false);
    comp.detailsForm.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });
});
