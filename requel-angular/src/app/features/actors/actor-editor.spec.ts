import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ActorEditorComponent } from './actor-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { ActorService } from '../../core/actor.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_ACTOR = {
  id: 5, version: 0, name: 'Customer', text: 'End user of the system.',
  goals: [{ id: 1, name: 'Purchase item', entityType: 'Goal' }],
  referencedByUseCases: [{ id: 30, name: 'Place order', entityType: 'UseCase' }],
  referencedByStories: [{ id: 40, name: 'Order arrives', entityType: 'Story' }],
  uses: [
    { entityType: 'UseCase', id: 30, name: 'Place order', entityKey: 'UC-7Q2K9M', primary: true, additional: false },
    { entityType: 'Story', id: 40, name: 'Order arrives', entityKey: null, primary: false, additional: true },
  ],
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ActorEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let events$: Subject<any>;
  let actorServiceMock: { getActor: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let projectServiceMock: { notifyTreeChanged: ReturnType<typeof vi.fn> };
  let messageServiceMock: { add: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let eventStreamServiceMock: { events$: Subject<any>; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ActorEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', actorId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    events$ = new Subject();

    actorServiceMock = { getActor: vi.fn().mockResolvedValue(MOCK_ACTOR) };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_ACTOR })
    };
    projectServiceMock = { notifyTreeChanged: vi.fn() };
    messageServiceMock = { add: vi.fn() };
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
      imports: [ActorEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: ActorService, useValue: actorServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: projectServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: messageServiceMock }
      ]
    });
    fixture = TestBed.createComponent(ActorEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  /** The page of the saved actor, on a tab. */
  async function renderExisting(tab?: string): Promise<HTMLElement> {
    if (tab) queryParamMap$.next(convertToParamMap({ tab }));
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const q = (testid: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);
  const textsOf = (testid: string) => [...(fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testid}"]`)]
    .map(e => e.textContent!.replace(/\s+/g, ' ').trim());

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="actor-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true when actorId param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
  });

  it('loads actor: actorName(), actor(), and goals() populated', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    expect(actorServiceMock.getActor).toHaveBeenCalledWith('proj1', 5);
    expect(comp.actorName()).toBe('Customer');
    expect(comp.actor()?.id).toBe(5);
    expect(comp.goals().length).toBe(1);
    expect(comp.goals()[0].name).toBe('Purchase item');
  });

  // #173: trackChanges()/hasChanges() are gone; the form owns dirtiness now.
  it('hasUnsavedChanges() follows form.dirty', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.detailsForm.controls.name.setValue('Modified Actor');
    comp.detailsForm.controls.name.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
  });

  it('onSave calls commandService.execute("EditActor") with actor fields', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.setValue({ name: 'New Actor', kind: 'PERSON', text: 'Description' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditActor', expect.objectContaining({
      projectName: 'proj1',
      name: 'New Actor',
      description: 'Description'
    }));
  });

  describe('#611: kind', () => {
    const sentInput = () => commandServiceMock.execute.mock.calls.at(-1)![1] as Record<string, unknown>;

    it('shows the actor\'s kind, and a person when it has none', async () => {
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, kind: 'SYSTEM' });
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      expect(comp.detailsForm.controls.kind.value).toBe('SYSTEM');
      actorServiceMock.getActor.mockResolvedValue(MOCK_ACTOR);
      await comp.reloadFromExternalChange();
      expect(comp.detailsForm.controls.kind.value).toBe('PERSON');
    });

    it('sends the kind when the user picked one', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      comp.detailsForm.controls.kind.setValue('SYSTEM');
      comp.detailsForm.controls.kind.markAsDirty();
      await comp.onSave();
      expect(sentInput()['kind']).toBe('SYSTEM');
    });

    it('leaves the kind out of any other save, so one nobody chose stays open', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      comp.detailsForm.controls.text.setValue('Reworded');
      comp.detailsForm.controls.text.markAsDirty();
      await comp.onSave();
      expect(sentInput()).not.toHaveProperty('kind');
    });
  });

  // #316: the server reads null as "leave it as it is", so a blank description goes as ''.
  it('onSave sends an empty description to clear it', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.setValue({ name: 'New Actor', kind: 'PERSON', text: '' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditActor', expect.objectContaining({
      name: 'New Actor',
      description: ''
    }));
  });

  it('onDelete triggers confirm then calls execute("DeleteActor")', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());

    comp.onDelete();
    await flush();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteActor', expect.objectContaining({
      projectName: 'proj1',
      actorId: 5
    }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors']);
  });

  it('says how many stories a delete leaves without a primary actor (#630)', async () => {
    const story = (id: number, primary: boolean) => ({ entityType: 'Story', id, name: `Story ${id}`, primary, additional: !primary });
    actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, uses: [story(1, true), story(2, false), story(3, true)] });
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockReturnThis();
    comp.onDelete();
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Are you sure you want to delete this actor? 2 stories will have no primary actor.',
    }));
  });

  it('onSave (existing actor) updates originalName/version and shows success message', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    commandServiceMock.execute.mockResolvedValue({
      success: true,
      entity: { ...MOCK_ACTOR, name: 'Customer Renamed', version: 1 }
    });
    comp.detailsForm.setValue({ name: 'Customer Renamed', kind: 'PERSON', text: 'Updated description' });
    comp.detailsForm.markAsDirty();
    await comp.onSave();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditActor', expect.objectContaining({
      actorId: 5,
      name: 'Customer Renamed',
      description: 'Updated description'
    }));
    expect(comp.actorName()).toBe('Customer Renamed');
    expect(comp.version).toBe(1);
    expect(comp.hasUnsavedChanges()).toBe(false);
    expect(messageServiceMock.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'success', summary: 'Saved'
    }));
    // The router should NOT navigate when saving an existing actor.
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('onSave sets errorMessage when command returns failure', async () => {
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Name conflict' });
    comp.detailsForm.controls.name.setValue('Duplicate');
    await comp.onSave();
    expect(comp.errorMessage()).toBe('Name conflict');
  });

  it('onSave catch sets generic error when command throws', async () => {
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockRejectedValue(new Error('network down'));
    comp.detailsForm.controls.name.setValue('Anything');
    await comp.onSave();
    expect(comp.errorMessage()).toBe('Save failed.');
  });

  // #173 required test (§10.3), updated for #180: the Goals step's associations bump the actor's
  // @Version and now return the merged actor, so the wizard reads the new version from the response
  // instead of refetching. If it did not, coming back to Details and pressing Continue would send
  // the version captured at step 1 and 409.
  describe('wizard version contract (#173)', () => {
    it('survives create -> add goal -> back to Details -> rename -> Continue', async () => {
      fixture.detectChanges();
      await flush();

      let version = 0;
      commandServiceMock.execute.mockImplementation(async () => {
        // Every command here (EditActor and the goal association) merges the actor and returns it
        // with a freshly bumped @Version (#180).
        version += 1;
        return { success: true, entity: { ...MOCK_ACTOR, id: 5, version } };
      });

      comp.detailsForm.controls.name.setValue('Customer');

      const step1 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step1 as any);
      expect(step1.complete).toHaveBeenCalled();

      // Goals step: associate, which bumps the actor server-side.
      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });

      // Back to Details, rename, Continue again.
      comp.detailsForm.controls.name.setValue('Customer Renamed');
      const step3 = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(step3 as any);

      expect(step3.complete).toHaveBeenCalled();
      expect(step3.fail).not.toHaveBeenCalled();

      // The second EditActor must not carry the version from the first.
      const edits = commandServiceMock.execute.mock.calls.filter(c => c[0] === 'EditActor');
      expect(edits).toHaveLength(2);
      expect(edits[1][1].version).toBe(2);
      expect(edits[1][1].name).toBe('Customer Renamed');
    });

    it('the Goals step just advances - it issues no command of its own', async () => {
      fixture.detectChanges();
      await flush();
      commandServiceMock.execute.mockClear();

      const request = { step: { key: 'goals' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      expect(request.complete).toHaveBeenCalled();
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });
  });

  it('onCopy triggers confirm then calls execute("CopyActor") and navigates to copy', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    commandServiceMock.execute.mockResolvedValue({
      success: true, entity: { ...MOCK_ACTOR, id: 99, name: 'Copy of Customer' }
    });
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());

    comp.onCopy();
    await flush();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('CopyActor', expect.objectContaining({
      projectName: 'proj1', actorId: 5
    }));
    expect(projectServiceMock.notifyTreeChanged).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors', 99]);
  });

  it('onCopy sets errorMessage when copy fails', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Cannot copy' });
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onCopy();
    await flush();
    expect(comp.errorMessage()).toBe('Cannot copy');
  });

  it('onDelete sets errorMessage when delete fails', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'In use' });
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());
    comp.onDelete();
    await flush();
    expect(comp.errorMessage()).toBe('In use');
  });

  it('onGoalSelected calls AddGoalToGoalContainer and applies the returned actor to goals()', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    actorServiceMock.getActor.mockClear();
    commandServiceMock.execute.mockResolvedValue({
      success: true,
      entity: { ...MOCK_ACTOR, version: 1, goals: [
        { id: 1, name: 'Purchase item', entityType: 'Goal' },
        { id: 7, name: 'Avoid late fees', entityType: 'Goal' }
      ] }
    });
    await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('AddGoalToGoalContainer', expect.objectContaining({
      projectName: 'proj1',
      goalContainerId: 5,
      goalId: 7,
      containerType: 'Actor'
    }));
    // Goals and version come from result.entity, not a follow-up GET.
    expect(comp.goals().some(g => g.id === 7)).toBe(true);
    expect(comp.version).toBe(1);
    expect(actorServiceMock.getActor).not.toHaveBeenCalled();
    expect(messageServiceMock.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'success', summary: 'Goal added'
    }));
  });

  // #180: AddGoal/RemoveGoal merge the container (this actor) and now return it with the bumped
  // @Version and refreshed goals, so both come straight off result.entity - no follow-up GET.
  describe('version and goals from the association response', () => {
    it('takes version and goals from the response after adding a goal', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      expect(comp.version).toBe(0);
      actorServiceMock.getActor.mockClear();

      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_ACTOR, version: 3, goals: [
          { id: 1, name: 'Purchase item', entityType: 'Goal' },
          { id: 7, name: 'Avoid late fees', entityType: 'Goal' }
        ] }
      });

      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      expect(comp.version).toBe(3);
      expect(comp.goals().some(g => g.id === 7)).toBe(true);
      expect(actorServiceMock.getActor).not.toHaveBeenCalled();
    });

    it('takes version and goals from the response after removing a goal', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      actorServiceMock.getActor.mockClear();

      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_ACTOR, version: 4, goals: [] }
      });

      await comp.onRemoveGoal({ id: 1, name: 'Purchase item', entityType: 'Goal' });
      expect(comp.version).toBe(4);
      expect(comp.goals().some(g => g.id === 1)).toBe(false);
      expect(actorServiceMock.getActor).not.toHaveBeenCalled();
    });

    it('does not discard unsaved detail edits while applying the response', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();

      // User types a new name, then adds a goal without saving first.
      comp.detailsForm.controls.name.setValue('Renamed but unsaved');
      comp.detailsForm.controls.name.markAsDirty();

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_ACTOR, version: 9 } });
      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });

      // The version advanced, but the in-progress edit survived - applyAssociationResult never
      // touches the form.
      expect(comp.version).toBe(9);
      expect(comp.detailsForm.controls.name.value).toBe('Renamed but unsaved');
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('ignores an out-of-order response older than the held version', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();

      // First association lands version 5 with two goals.
      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_ACTOR, version: 5, goals: [
          { id: 1, name: 'Purchase item', entityType: 'Goal' },
          { id: 7, name: 'Avoid late fees', entityType: 'Goal' }
        ] }
      });
      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      expect(comp.version).toBe(5);

      // A stale response (version 4) from an earlier in-flight association resolves last; the guard
      // must not roll the list or version back.
      commandServiceMock.execute.mockResolvedValue({
        success: true, entity: { ...MOCK_ACTOR, version: 4, goals: [] }
      });
      await comp.onRemoveGoal({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      expect(comp.version).toBe(5);
      expect(comp.goals().some(g => g.id === 7)).toBe(true);
    });

    it('leaves state unchanged when the association returns no entity', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      const before = comp.version;

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: null });
      await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
      expect(comp.version).toBe(before);
    });
  });

  it('onGoalSelected sets errorMessage when add fails', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Already linked' });
    await comp.onGoalSelected({ id: 7, name: 'Avoid late fees', entityType: 'Goal' });
    expect(comp.errorMessage()).toBe('Already linked');
  });

  it('onRemoveGoal calls RemoveGoalFromGoalContainer and applies the returned actor to goals()', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_ACTOR, version: 1, goals: [] } });
    await comp.onRemoveGoal({ id: 1, name: 'Purchase item', entityType: 'Goal' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveGoalFromGoalContainer', expect.objectContaining({
      goalId: 1,
      containerType: 'Actor'
    }));
    expect(comp.goals().some(g => g.id === 1)).toBe(false);
    expect(messageServiceMock.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'info', summary: 'Goal removed'
    }));
  });

  it('onRemoveGoal sets errorMessage when remove fails', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Not allowed' });
    await comp.onRemoveGoal({ id: 1, name: 'Purchase item', entityType: 'Goal' });
    expect(comp.errorMessage()).toBe('Not allowed');
  });

  it('onBack navigates back to actor list', () => {
    comp.projectName = 'proj1';
    comp.onBack();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors']);
  });

  it('#621: goes back to the Model page when it was opened from there', () => {
    history.replaceState({ listUrl: '/projects/proj1/model?view=container&item=AC-7Q2K9M' }, '');
    try {
      comp.projectName = 'proj1';
      comp.onBack();
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'model'],
        { queryParams: { view: 'container', item: 'AC-7Q2K9M' }, state: { returning: true } });
    } finally {
      history.replaceState(null, '');
    }
  });

  it('hasUnsavedChanges() reflects the form dirty state', () => {
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.detailsForm.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
  });

  // #185 moved this from the inline message to the retryable error state. A failed *initial*
  // load now replaces the form rather than annotating it - there is no form to annotate, since
  // the gate never opened. Background loads (SSE, post-save, 409) still use errorMessage; the
  // test below covers that half.
  it('loadActor sets loadError when the initial getActor throws', async () => {
    actorServiceMock.getActor.mockRejectedValue(new Error('not found'));
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '999' }));
    fixture.detectChanges();
    await flush();
    expect(comp.loadError()).toBe('Failed to load actor.');
    expect(comp.errorMessage()).toBeNull();
    expect(comp.loading()).toBe(false);
  });

  it('a failing background reload uses the inline message, not the error state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    actorServiceMock.getActor.mockRejectedValue(new Error('boom'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (comp as any).loadActor(false);

    expect(comp.errorMessage()).toBe('Failed to load actor.');
    // The form stays on screen - a background failure must not replace it.
    expect(comp.loadError()).toBeNull();
  });

  it('SSE event for matching actor triggers loadActor reload', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    expect(eventStreamServiceMock.addSubscription).toHaveBeenCalledWith('Actor', 5);
    expect(actorServiceMock.getActor).toHaveBeenCalledTimes(1);

    actorServiceMock.getActor.mockResolvedValue({
      ...MOCK_ACTOR, name: 'Customer Updated By SSE'
    });
    events$.next({ targetType: 'Actor', targetId: 5 });
    await flush();

    expect(actorServiceMock.getActor).toHaveBeenCalledTimes(2);
    expect(comp.actorName()).toBe('Customer Updated By SSE');
  });

  it('SSE event preserves unsaved edits (hasChanges() short-circuits reload)', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    comp.detailsForm.controls.name.setValue('Editing in progress');
    comp.detailsForm.controls.name.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);

    events$.next({ targetType: 'Actor', targetId: 5 });
    await flush();

    // The reload was attempted (getActor called) but the result was discarded —
    // so the component's name field still holds the user's unsaved edit.
    expect(comp.detailsForm.controls.name.value).toBe('Editing in progress');
    expect(comp.actorName()).toBe('Customer'); // unchanged from initial load
  });

  it('SSE event for unrelated entity does NOT trigger reload', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    actorServiceMock.getActor.mockClear();

    events$.next({ targetType: 'Goal', targetId: 5 });
    events$.next({ targetType: 'Actor', targetId: 99 });
    await flush();

    expect(actorServiceMock.getActor).not.toHaveBeenCalled();
  });

  it('ngOnDestroy unsubscribes and removes the SSE subscription', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    fixture.destroy();
    expect(eventStreamServiceMock.removeSubscription).toHaveBeenCalledWith('Actor', 5);
  });
  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadActor() is then belt-and-braces for the background callers.
  // Finishes the #131 / #168 migration for this editor.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (actor: unknown) => void = () => {};
      actorServiceMock.getActor.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="actor-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('[data-testid="actor-name"]')).toBeNull();

      resolveGet(MOCK_ACTOR);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="actor-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-name"]')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved synchronously in ngOnInit -
    // otherwise the wizard sits behind the skeleton forever and create is unreachable.
    it('renders the create wizard immediately, with no skeleton', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="actor-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-wizard"]')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      actorServiceMock.getActor.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="actor-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('[data-testid="actor-name"]')).toBeNull();

      actorServiceMock.getActor.mockResolvedValue(MOCK_ACTOR);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="actor-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-name"]')).not.toBeNull();
    });

    it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, entityKey: 'AC-7Q2K9M' });
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: 'AC-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(actorServiceMock.getActor).toHaveBeenLastCalledWith('proj1', 'AC-7Q2K9M');
      expect(comp.actorId).toBe(5);

      await comp.reloadFromExternalChange();
      expect(actorServiceMock.getActor).toHaveBeenLastCalledWith('proj1', 5);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors', 'AC-7Q2K9M']);
    });

    it('shows the not-found state, with no actions or sections, when the actor read answers 404 (#525)', async () => {
      actorServiceMock.getActor.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="actor-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Actor not found');
      expect(el().querySelector('[data-testid="actor-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-back"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-copy"]')).toBeNull();
      expect(el().querySelector('[data-testid="actor-delete"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
    });

    // Background callers pass skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the entity would be its own bug.
    it('does not blank the form for a background reload', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (actor: unknown) => void = () => {};
      actorServiceMock.getActor.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reload = (comp as any).loadActor(false);
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="actor-name"]')).not.toBeNull();

      resolveGet(MOCK_ACTOR);
      await reload;
    });
  });

  // #185 acceptance criterion: one of these per editor with a detail form, including the three
  // #184 fixed. goal-editor's existing guard coverage was the SSE path only
  // ("keeps the SSE guard from clobbering unsaved edits"), which is a different caller - this
  // pins the guard on the *initial* load, where the bug was originally reported.
  //
  // Since the render gate landed, a user cannot actually type during this window - the form is
  // not on screen. The test still earns its place: the guard is the only defence on the SSE,
  // 409 and post-save paths, and holding the GET open is the cheapest way to pin it. It asserts
  // the component contract, not the rendered one.
  it('does not clobber a value typed while the initial load is still in flight', async () => {
    let resolveGet: (entity: unknown) => void = () => {};
    actorServiceMock.getActor.mockImplementation(
      () => new Promise(resolve => { resolveGet = resolve; })
    );

    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();

    comp.detailsForm.controls.name.setValue('Typed while loading');
    comp.detailsForm.controls.name.markAsDirty();

    resolveGet({ ...MOCK_ACTOR, version: 9 });
    await flush();

    expect(comp.detailsForm.controls.name.value).toBe('Typed while loading');
    expect(comp.detailsForm.dirty).toBe(true);
    // Server state still landed, so the next save carries a version that will not 409.
      expect(comp.actor()?.id).toBe(5);
      expect(comp.version).toBe(9);
      // Collections stay outside the guard, so the tables still refreshed (#184).
      expect(comp.goals().length).toBe(1);
  });

  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('Actor');
    expect(button.entityId()).toBe(5);
    expect(button.dirty()).toBe(false);
    comp.detailsForm.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });

  describe('the page by permission (#630)', () => {
    it('lands someone who can edit on the form, with Save actor in its head', async () => {
      await renderExisting();
      expect(q('actor-edit-form')!.querySelector('h2')!.textContent).toBe('Edit actor');
      expect(q('actor-save')!.textContent).toContain('Save actor');
      expect(q('actor-reader')).toBeNull();
      expect(q('actor-header-kind')!.textContent!.trim()).toBe('Person');
    });

    it('shows a reader the description in paragraphs, the kind, and the way to Traceability', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      permissionServiceMock.canDelete.mockReturnValue(false);
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, kind: 'SYSTEM', text: 'Takes the payment.\n\nAnswers in a second.' });
      await renderExisting();
      expect([...q('actor-reader')!.querySelectorAll('.rq-prose > p')].map(p => p.textContent))
        .toEqual(['Takes the payment.', 'Answers in a second.']);
      expect(q('actor-header-kind')!.textContent!.trim()).toBe('System');
      expect(textsOf('actor-reader-usage')).toEqual(['1 goal · 1 use case · 1 story']);
      expect(q('actor-view-traceability')!.getAttribute('href')).toBe('/?tab=traceability');
      for (const hidden of ['actor-edit-form', 'actor-save', 'actor-copy', 'actor-delete']) expect(q(hidden)).toBeNull();
    });

    it('says so when there is no description, or nothing uses the actor', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, text: null, goals: [], uses: [] });
      await renderExisting();
      expect(q('actor-reader-empty')!.textContent).toBe('This actor has no description yet.');
      expect(textsOf('actor-reader-usage')).toEqual(['No goals, use cases or stories yet']);
      expect(q('actor-editor-count-traceability')).toBeNull();
    });

    it('counts what Traceability lists, and keeps the form while another tab is open', async () => {
      await renderExisting();
      expect(textsOf('actor-editor-count-traceability')).toEqual(['3']);
      comp.detailsForm.controls.text.setValue('Reworded');
      comp.detailsForm.controls.text.markAsDirty();
      queryParamMap$.next(convertToParamMap({ tab: 'traceability' }));
      fixture.detectChanges();
      expect((q('actor-editor-panel-actor') as HTMLElement).hidden).toBe(true);
      queryParamMap$.next(convertToParamMap({}));
      fixture.detectChanges();
      expect((q('actor-text') as HTMLTextAreaElement).value).toBe('Reworded');
    });
  });

  describe('Traceability (#630)', () => {
    const use = (over: object) => ({ entityType: 'UseCase', id: 30, name: 'Place order', entityKey: 'UC-7Q2K9M',
      primary: false, additional: false, ...over });

    it('groups the goals, use cases and stories, with the role in each and a link to it', async () => {
      await renderExisting('traceability');
      expect(textsOf('actor-goal-row')).toEqual(['Purchase item Open']);
      expect(textsOf('actor-use-case-row')).toEqual(['Place order Primary actor Open']);
      expect(textsOf('actor-story-row')).toEqual(['Order arrives Additional actor Open']);
      expect(q('actor-goal-link')!.getAttribute('href')).toBe('/projects/proj1/goals/1');
      expect(q('actor-use-case-link')!.getAttribute('href')).toBe('/projects/proj1/use-cases/UC-7Q2K9M');
      expect(q('actor-story-link')!.getAttribute('href')).toBe('/projects/proj1/stories/40');
    });

    it('removes only the additional actor, also where the actor is the primary one as well', async () => {
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, uses: [
        use({ primary: true }), use({ id: 31, name: 'Track order', primary: true, additional: true }),
        use({ id: 32, name: 'Return order', additional: true }),
      ] });
      await renderExisting('traceability');
      expect(textsOf('actor-use-case-row')).toEqual(['Place order Primary actor Open',
        'Track order Primary actor Also an additional actor Open', 'Return order Additional actor Open']);
      const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="actor-remove-from-use-case"] button')];
      expect(buttons.map(b => b.getAttribute('aria-label')))
        .toEqual(['Remove as an additional actor of Track order', 'Remove as an additional actor of Return order']);

      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, uses: [use({ id: 31, name: 'Track order', primary: true })] });
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { id: 31 } });
      (buttons[0] as HTMLButtonElement).click();
      await flush();
      fixture.detectChanges();
      expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveActorFromActorContainer',
        { projectName: 'proj1', actorContainerId: 31, actorId: 5, containerType: 'UseCase' });
      expect(textsOf('actor-use-case-row')).toEqual(['Track order Primary actor Open']);
      expect(q('actor-use-cases-status')!.textContent).toBe('Removed Track order');
    });

    it('keeps a use case and a story with the same id apart', async () => {
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR,
        uses: [use({ id: 8, additional: true }), use({ entityType: 'Story', id: 9, name: 'Order arrives', additional: true })] });
      await renderExisting('traceability');
      expect(comp.idsOf(comp.useCases())).toEqual([8]);
      expect(comp.idsOf(comp.stories())).toEqual([9]);

      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { id: 999 } });
      actorServiceMock.getActor.mockClear();
      (q('actor-add-to-story')!.querySelector('button') as HTMLButtonElement).click();
      expect(comp.addingTo()).toBe('Story');
      await comp.onContainerSelected({ entityType: 'Story', id: 8, name: 'Late order' }, 'Story');
      expect(comp.addingTo()).toBeNull();
      expect(commandServiceMock.execute).toHaveBeenCalledWith('AddActorToActorContainer',
        { projectName: 'proj1', actorContainerId: 8, actorId: 5, containerType: 'Story' });
      // The command answers with the story, so the actor is read again.
      expect(actorServiceMock.getActor).toHaveBeenCalledWith('proj1', 5);
      expect(q('actor-stories-status')!.textContent).toBe('');
      fixture.detectChanges();
      expect(q('actor-stories-status')!.textContent).toBe('Added Late order');
    });

    it('leaves the lists alone and says why when a change is refused', async () => {
      await renderExisting('traceability');
      actorServiceMock.getActor.mockClear();
      commandServiceMock.execute.mockResolvedValue({ success: false, error: 'You may not edit actors.' });
      await comp.onRemoveUse(comp.stories()[0]);
      expect(comp.errorMessage()).toBe('You may not edit actors.');
      commandServiceMock.execute.mockResolvedValue({ success: false });
      await comp.onContainerSelected({ entityType: 'UseCase', id: 8, name: 'Checkout' }, 'UseCase');
      expect(comp.errorMessage()).toBe('Failed to add the actor to the use case.');
      commandServiceMock.execute.mockRejectedValue(new Error('down'));
      await comp.onRemoveUse(comp.stories()[0]);
      expect(comp.errorMessage()).toBe('Failed to remove the actor from the story.');
      expect(actorServiceMock.getActor).not.toHaveBeenCalled();
      expect(comp.stories()).toHaveLength(1);

      // The next one that works clears it, but not a failed save's message, which has the Retry.
      commandServiceMock.execute.mockResolvedValue({ success: true });
      await comp.onRemoveUse(comp.stories()[0]);
      expect(comp.errorMessage()).toBeNull();
      commandServiceMock.execute.mockResolvedValueOnce({ success: false, status: 0, error: 'Could not reach the server.' });
      await comp.onSave();
      await comp.onRemoveUse(comp.stories()[0]);
      expect(comp.errorMessage()).toBe('Could not reach the server.');
    });

    it('keeps the later of two reads that answer out of order', async () => {
      await renderExisting('traceability');
      const answers: ((actor: unknown) => void)[] = [];
      actorServiceMock.getActor.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
      const removals = [comp.onRemoveUse(comp.stories()[0]), comp.onRemoveUse(comp.stories()[0])];
      await flush();
      answers[1]({ ...MOCK_ACTOR, uses: [] });
      answers[0](MOCK_ACTOR);
      await Promise.all(removals);
      expect(comp.stories()).toEqual([]);
    });

    it('shows a reader the same links, with nothing to add or remove', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await renderExisting('traceability');
      expect(textsOf('actor-story-row')).toEqual(['Order arrives Additional actor Open']);
      for (const hidden of ['actor-add-goal', 'actor-add-to-use-case', 'actor-add-to-story', 'actor-remove-goal',
        'actor-remove-from-use-case', 'actor-remove-from-story', 'actor-goals-hint']) expect(q(hidden)).toBeNull();
    });

    it('says when a group is empty', async () => {
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, goals: [], uses: [] });
      await renderExisting('traceability');
      expect(textsOf('actor-goals-empty')).toEqual(['No goals linked yet.']);
      expect(textsOf('actor-use-cases-empty')).toEqual(['No use case has this actor yet.']);
      expect(textsOf('actor-stories-empty')).toEqual(['No story has this actor yet.']);
    });
  });

  describe('unsaved changes and changes elsewhere (#630)', () => {
    const changed = () => events$.next({ eventType: 'Data', targetType: 'Actor', targetId: 5, payload: null });
    function type(text: string): void {
      comp.detailsForm.controls.text.setValue(text);
      comp.detailsForm.controls.text.markAsDirty();
    }

    it('shows a use added elsewhere without a warning, since a save would not undo it', async () => {
      await renderExisting('traceability');
      type('Reworded');
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, uses: [] });
      changed();
      await flush();
      fixture.detectChanges();
      expect(textsOf('actor-use-case-row')).toEqual([]);
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.detailsForm.controls.text.value).toBe('Reworded');
    });

    it('warns when the description changed elsewhere, and keeps what was typed until Reload', async () => {
      await renderExisting();
      type('Reworded');
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, version: 1, text: 'Someone else wrote this.' });
      changed();
      await flush();
      fixture.detectChanges();
      expect(q('actor-update-banner')).not.toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('Reworded');

      comp.keepDraft();
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(false);

      await comp.reloadFromExternalChange();
      expect(comp.detailsForm.controls.text.value).toBe('Someone else wrote this.');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('takes a kind picked elsewhere, unless one was picked here', async () => {
      await renderExisting();
      type('Reworded');
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, version: 1, kind: 'SYSTEM' });
      changed();
      await flush();
      expect(comp.detailsForm.controls.kind.value).toBe('SYSTEM');
      expect(comp.updateAvailable()).toBe(false);

      comp.detailsForm.controls.kind.setValue('PERSON');
      comp.detailsForm.controls.kind.markAsDirty();
      comp.keepDraft();
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, version: 2, kind: 'PERSON' });
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(true);
      expect(comp.detailsForm.controls.kind.value).toBe('PERSON');
    });

    it('keeps the text and offers Reload when a save finds the actor changed elsewhere', async () => {
      await renderExisting();
      type('Reworded');
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'stale' });
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, version: 1, text: 'Someone else wrote this.' });
      await comp.onSave();
      expect(comp.errorMessage()).toContain('nothing was saved. Your changes are still here.');
      expect(comp.updateAvailable()).toBe(true);
      expect(comp.detailsForm.controls.text.value).toBe('Reworded');
      actorServiceMock.getActor.mockRejectedValue(new Error('down'));
      await comp.onSave();
      expect(comp.errorMessage()).toContain('could not be loaded');
    });

    it('warns when resolving an issue changed the actor, and only then', async () => {
      await renderExisting();
      type('Reworded');
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(false);
      actorServiceMock.getActor.mockResolvedValue({ ...MOCK_ACTOR, version: 1, name: 'Shopper' });
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(true);
    });

    it('keeps what was typed while a save was on its way as unsaved', async () => {
      await renderExisting();
      type('Reworded');
      let saved: (result: unknown) => void = () => {};
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      comp.detailsForm.controls.text.setValue('Reworded. And more.');
      saved({ success: true, entity: { ...MOCK_ACTOR, version: 1, text: 'Reworded' } });
      await saving;
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.detailsForm.controls.text.value).toBe('Reworded. And more.');
      expect(comp.updateAvailable()).toBe(false);
    });

    it('does not go back to the actor from before a save, when a read of it answers late', async () => {
      await renderExisting();
      type('Reworded');
      let answer: (actor: unknown) => void = () => {};
      actorServiceMock.getActor.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      changed();
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_ACTOR, version: 1, text: 'Reworded' } });
      await comp.onSave();
      answer(MOCK_ACTOR);
      await flush();
      expect(comp.detailsForm.controls.text.value).toBe('Reworded');
      expect(comp.actor()?.version).toBe(1);
    });
  });

  describe('another actor opened in the same page (#630)', () => {
    const OTHER = { ...MOCK_ACTOR, id: 6, version: 0, name: 'Courier', text: 'Brings the order.' };

    async function openOther(): Promise<void> {
      actorServiceMock.getActor.mockResolvedValue(OTHER);
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '6' }));
      await flush();
      fixture.detectChanges();
    }

    it('gets the live updates in place of the last one, and none of its changes, errors or answers', async () => {
      await renderExisting();
      comp.detailsForm.controls.text.setValue('Not saved');
      comp.detailsForm.controls.text.markAsDirty();
      const answers: ((result: unknown) => void)[] = [];
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
      const pending = [comp.onSave(), comp.onGoalSelected({ entityType: 'Goal', id: 7, name: 'Avoid late fees' }),
        comp.onRemoveUse(comp.stories()[0]), comp.onRemoveGoal(comp.goals()[0])];
      const close = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'close');
      await openOther();
      expect(close).toHaveBeenCalled();
      expect(eventStreamServiceMock.removeSubscription).toHaveBeenCalledWith('Actor', 5);
      expect(eventStreamServiceMock.addSubscription).toHaveBeenLastCalledWith('Actor', 6);
      answers[0]({ success: false, status: 0, error: 'Could not reach the server.' });
      answers[1]({ success: true, entity: { ...MOCK_ACTOR, version: 6 } });
      answers[2]({ success: false, error: 'No.' });
      answers[3]({ success: false, error: 'No.' });
      await Promise.all(pending);
      comp.onReviewChanged({ id: 5, version: 12, review: { status: 'Approved', changedSinceApproval: false } });
      expect(comp.actor()).toEqual(OTHER);
      expect(comp.version).toBe(0);
      expect(comp.errorMessage()).toBeNull();
      expect(comp.detailsForm.getRawValue()).toEqual({ name: 'Courier', kind: 'PERSON', text: 'Brings the order.' });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('offers a retry when what it needs could not be loaded', async () => {
      await renderExisting();
      permissionServiceMock.loadForProject.mockRejectedValueOnce(new Error('down'));
      await openOther();
      expect(q('actor-editor-load-error')).not.toBeNull();
      comp.retryLoad();
      await flush();
      fixture.detectChanges();
      expect((q('actor-name') as HTMLInputElement).value).toBe('Courier');
    });
  });

  it('goes back to the list as it was, or to the Model page, by a link (#630)', async () => {
    history.replaceState({ listUrl: '/projects/proj1/actors?q=cust&review=Draft' }, '');
    try {
      await renderExisting();
      expect(textsOf('actor-back')).toEqual(['Actors']);
      expect(q('actor-back')!.getAttribute('href')).toBe('/projects/proj1/actors?q=cust&review=Draft');
      history.replaceState({ listUrl: '/projects/proj1/model?item=AC-7Q2K9M' }, '');
      paramMap$.next(convertToParamMap({ name: 'proj1', actorId: '5' }));
      await flush();
      fixture.detectChanges();
      expect(textsOf('actor-back')).toEqual(['Model']);
      expect(q('actor-back')!.getAttribute('href')).toBe('/projects/proj1/model?item=AC-7Q2K9M');
    } finally {
      history.replaceState(null, '');
    }
  });
});
