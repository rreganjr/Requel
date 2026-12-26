import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { GoalEditorComponent } from './goal-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef, signal } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { GoalService } from '../../core/goal.service';
import { TagService } from '../../core/tag.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { AnnouncerService } from '../../core/announcer.service';
import { StreamEventEnvelope } from '../../models/stream';
import { AppWizardStepComponent, WizardCommitRequest } from '../../shared/app-form-wizard';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_GOAL = {
  id: 10, version: 5, name: 'Improve UX', text: 'Make it great.',
  relationsFromThisGoal: [], relationsToThisGoal: [], referencedBy: []
};

/** The served vocabulary (#257), trimmed to the cases the specs exercise. */
const RELATION_TYPES = [
  { value: 'Supports', label: 'Supports', inverseLabel: 'Supported by', symmetric: false,
    description: 'The from goal has a positive influence on the success of the to goal.' },
  { value: 'Conflicts', label: 'Conflicts', inverseLabel: 'Conflicts', symmetric: true,
    description: 'The two goals cannot both be satisfied.' },
  { value: 'DependsOn', label: 'Depends on', inverseLabel: 'Required by', symmetric: false,
    description: 'The from goal cannot be achieved until the to goal is.' }
];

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

describe('GoalEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let goalServiceMock: { getGoal: ReturnType<typeof vi.fn>; getRelationTypes: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let projectServiceMock: { notifyTreeChanged: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  let events$: Subject<StreamEventEnvelope>;
  let eventStreamServiceMock: { events$: Subject<StreamEventEnvelope>; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  let announcerMock: { announce: ReturnType<typeof vi.fn>; announceThrottled: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: GoalEditorComponent;
  let router: Router;

  /** Payload of the nth (0-based) EditGoal call. */
  const editGoalCall = (n: number) =>
    commandServiceMock.execute.mock.calls.filter(c => c[0] === 'EditGoal')[n]?.[1];

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', goalId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    goalServiceMock = {
      getGoal: vi.fn().mockResolvedValue(MOCK_GOAL),
      getRelationTypes: vi.fn().mockResolvedValue(RELATION_TYPES)
    };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_GOAL })
    };
    projectServiceMock = { notifyTreeChanged: vi.fn() };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true)
    };
    events$ = new Subject<StreamEventEnvelope>();
    eventStreamServiceMock = {
      events$,
      addSubscription: vi.fn().mockResolvedValue(undefined),
      removeSubscription: vi.fn().mockResolvedValue(undefined)
    };
    announcerMock = { announce: vi.fn(), announceThrottled: vi.fn() };

    TestBed.configureTestingModule({
      imports: [GoalEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: GoalService, useValue: goalServiceMock },
        { provide: TagService, useValue: {
            getTagsOnEntity: vi.fn().mockResolvedValue([]),
            getTagsForProject: vi.fn().mockResolvedValue([]),
            getCategories: vi.fn().mockResolvedValue([]),
            getTypedCategories: vi.fn().mockResolvedValue([])
          } },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: ProjectService, useValue: projectServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: AnnouncerService, useValue: announcerMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(GoalEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  /** Render the create route. */
  async function renderNew(): Promise<void> {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  /** The saved goal 10, at its first tab or at the one in the address. */
  async function renderExisting(tab?: string): Promise<void> {
    if (tab) queryParamMap$.next(convertToParamMap({ tab }));
    paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '10' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  const q = (testid: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`);
  const texts = (testid: string): string[] =>
    [...fixture.nativeElement.querySelectorAll(`[data-testid="${testid}"]`)].map(e => e.textContent.trim());

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    await renderNew();
    comp.detailsForm.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="goal-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true when goalId param is "new"', async () => {
    await renderNew();
    expect(comp.isNew()).toBe(true);
  });

  it('isNew() is false and goal() loaded when goalId is numeric', async () => {
    await renderExisting();
    expect(comp.isNew()).toBe(false);
    expect(goalServiceMock.getGoal).toHaveBeenCalledWith('proj1', 10);
    expect(comp.goalName()).toBe('Improve UX');
    expect(comp.goal()?.id).toBe(10);
  });

  it('loads the existing goal into the reactive form', async () => {
    await renderExisting();
    expect(comp.detailsForm.getRawValue()).toEqual({ name: 'Improve UX', text: 'Make it great.' });
    expect(comp.detailsForm.pristine).toBe(true);
  });

  it('onSave calls commandService.execute("EditGoal") with the form values', async () => {
    await renderExisting();
    comp.detailsForm.setValue({ name: 'New Goal', text: 'Details' });
    await comp.onSave();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditGoal', expect.objectContaining({
      projectName: 'proj1',
      name: 'New Goal',
      text: 'Details'
    }));
  });

  it('onSave sets errorMessage when command returns error', async () => {
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Name conflict' });
    await renderExisting();
    comp.detailsForm.setValue({ name: 'Duplicate', text: '' });
    await comp.onSave();

    expect(comp.errorMessage()).toBe('Name conflict');
  });

  it('onSave refuses an invalid form without calling the command', async () => {
    await renderExisting();
    commandServiceMock.execute.mockClear();
    comp.detailsForm.setValue({ name: '', text: 'no name' });
    await comp.onSave();

    expect(commandServiceMock.execute).not.toHaveBeenCalled();
    expect(comp.detailsForm.controls.name.touched).toBe(true);
  });

  describe('the edit-mode Save policy', () => {
    it('is disabled while the form is pristine', async () => {
      await renderExisting();
      expect(comp.canSave()).toBe(false);
    });

    it('is enabled once a valid change is made', async () => {
      await renderExisting();
      comp.detailsForm.controls.name.setValue('Renamed');
      comp.detailsForm.controls.name.markAsDirty();
      expect(comp.canSave()).toBe(true);
    });

    it('is disabled again after a successful save', async () => {
      await renderExisting();
      comp.detailsForm.setValue({ name: 'Renamed', text: 'x' });
      await comp.onSave();
      expect(comp.canSave()).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('is disabled while the name is blank', async () => {
      await renderExisting();
      comp.detailsForm.setValue({ name: '', text: 'x' });
      expect(comp.canSave()).toBe(false);
    });
  });

  describe('the create wizard', () => {
    it('renders the wizard on the create route and not on the edit route', async () => {
      await renderNew();
      expect(fixture.nativeElement.querySelector('app-form-wizard')).not.toBeNull();

      await renderExisting();
      expect(fixture.nativeElement.querySelector('app-form-wizard')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="goal-save"]')).not.toBeNull();
    });

    it('starts on the details step with an empty form', async () => {
      await renderNew();
      expect(comp.wizardStep).toBe('details');
      expect(comp.detailsForm.getRawValue()).toEqual({ name: '', text: '' });
      expect(comp.goalId).toBeNull();
    });

    it('creates the goal on the details commit, without a goalId or version', async () => {
      await renderNew();
      comp.detailsForm.setValue({ name: 'Reduce setup time', text: 'Cut it to a day.' });

      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(editGoalCall(0)).toEqual({
        projectName: 'proj1',
        name: 'Reduce setup time',
        text: 'Cut it to a day.'
      });
      expect(request.completed()).toBe(true);
      expect(comp.goalId).toBe(10);
      expect(projectServiceMock.notifyTreeChanged).toHaveBeenCalled();
    });

    it('hydrates relations after create so the later steps have data', async () => {
      await renderNew();
      comp.detailsForm.setValue({ name: 'Reduce setup time', text: '' });
      await comp.onStepCommit(commitRequest('details'));

      expect(goalServiceMock.getGoal).toHaveBeenCalledWith('proj1', 10);
      expect(comp.goal()?.id).toBe(10);
    });

    it('advances the optional steps without calling the API', async () => {
      await renderNew();
      commandServiceMock.execute.mockClear();

      const tags = commitRequest('tags');
      await comp.onStepCommit(tags);
      const relations = commitRequest('relations');
      await comp.onStepCommit(relations);

      expect(tags.completed()).toBe(true);
      expect(relations.completed()).toBe(true);
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });

    it('reports a failed create on the step instead of advancing', async () => {
      commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Name conflict' });
      await renderNew();
      comp.detailsForm.setValue({ name: 'Duplicate', text: '' });

      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(request.completed()).toBe(false);
      expect(request.failure()).toBe('Name conflict');
      expect(comp.goalId).toBeNull();
    });

    it('navigates to the saved goal when the wizard finishes', async () => {
      await renderNew();
      comp.detailsForm.setValue({ name: 'Reduce setup time', text: '' });
      await comp.onStepCommit(commitRequest('details'));

      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 10]);
    });
  });

  it('#639: leads to a consistency review of what hangs from it, once it is saved', async () => {
    await renderNew();
    expect(q('review-consistency')).toBeNull();
    goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, entityKey: 'GO-7Q2K9M' });
    await renderExisting('related');
    expect(q('review-consistency')!.getAttribute('href')).toMatch(/^\/projects\/proj1\/consistency-review\?root=GO-7Q2K9M&from=/);
  });

  describe('review status (#501)', () => {
    it('shows the goal\'s review status under the header, not in the create wizard', async () => {
      (permissionServiceMock as Record<string, unknown>)['canApprove'] = vi.fn().mockReturnValue(true);
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL,
        review: { status: 'InReview', changedSinceApproval: false, blockingIssues: [] } });
      await renderExisting();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="review-status-badge"]')?.textContent).toContain('In review');
      expect(el.querySelector('[data-testid="review-approve"]')).not.toBeNull();
    });

    it('takes the version and status from a review command, so the next save isn\'t stale', async () => {
      await renderExisting();
      comp.onReviewChanged({ id: 10, version: 11,
        review: { status: 'Approved', approvedBy: 'Pat', changedSinceApproval: false } });
      expect(comp.review()?.status).toBe('Approved');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_GOAL, version: 12,
        review: { status: 'Approved', changedSinceApproval: true } } });
      comp.detailsForm.setValue({ name: 'Renamed', text: '' });
      await comp.onSave();
      expect(editGoalCall(0)).toEqual(expect.objectContaining({ goalId: 10, version: 11 }));
      expect(comp.review()?.changedSinceApproval).toBe(true);
    });
  });

  describe('the version contract', () => {
    it('adopts the version from the response and sends it on the next save', async () => {
      await renderExisting();
      // The server bumps the version on each accepted edit; the editor must re-read it
      // rather than keep sending the one it loaded with.
      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { ...MOCK_GOAL, version: 9 }
      });

      comp.detailsForm.setValue({ name: 'First rename', text: '' });
      await comp.onSave();
      comp.detailsForm.setValue({ name: 'Second rename', text: '' });
      await comp.onSave();

      expect(editGoalCall(0)).toEqual(expect.objectContaining({ goalId: 10, version: 5 }));
      expect(editGoalCall(1)).toEqual(expect.objectContaining({ goalId: 10, version: 9 }));
    });

    it('sends the refreshed version when the user steps back to Details and re-commits', async () => {
      // The regression this whole contract exists for: create on step 1, walk forward,
      // come back to fix a typo, Continue again. Re-sending the create-time version
      // would be a guaranteed 409.
      await renderNew();
      comp.detailsForm.setValue({ name: 'Reduce setup time', text: '' });
      await comp.onStepCommit(commitRequest('details'));

      comp.detailsForm.setValue({ name: 'Reduce setup time drastically', text: '' });
      const second = commitRequest('details');
      await comp.onStepCommit(second);

      expect(editGoalCall(0)['version']).toBeUndefined();
      expect(editGoalCall(1)).toEqual(expect.objectContaining({ goalId: 10, version: 5 }));
      expect(second.completed()).toBe(true);
    });

    it('recovers from a stale-version 409 by refetching and keeping the step', async () => {
      await renderExisting();
      goalServiceMock.getGoal.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        status: 409,
        code: 'STALE_VERSION',
        error: 'Goal has been changed by another user.'
      });

      comp.detailsForm.setValue({ name: 'Renamed', text: '' });
      const request = commitRequest('details');
      await comp.onStepCommit(request);

      expect(goalServiceMock.getGoal).toHaveBeenCalledWith('proj1', 10);
      expect(request.completed()).toBe(false);
      expect(request.failure()).toContain('changed elsewhere');
    });

    it('surfaces the stale-version message on an edit-mode save', async () => {
      await renderExisting();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        status: 409,
        code: 'STALE_VERSION',
        error: 'Goal has been changed by another user.'
      });

      comp.detailsForm.setValue({ name: 'Renamed', text: '' });
      await comp.onSave();

      expect(comp.errorMessage()).toContain('changed elsewhere');
    });

    it('shows the server message for a 409 that is not a stale version, with no refetch (#482)',
      async () => {
        await renderExisting();
        goalServiceMock.getGoal.mockClear();
        commandServiceMock.execute.mockResolvedValue({
          success: false,
          status: 409,
          code: 'CONFLICT',
          error: 'The name conflicts with an existing Goal.'
        });

        comp.detailsForm.setValue({ name: 'Taken', text: '' });
        await comp.onSave();

        expect(comp.errorMessage()).toBe('The name conflicts with an existing Goal.');
        expect(goalServiceMock.getGoal).not.toHaveBeenCalled();
      });

    it('treats a non-409 failure as an ordinary error, with no refetch', async () => {
      await renderExisting();
      goalServiceMock.getGoal.mockClear();
      commandServiceMock.execute.mockResolvedValue({
        success: false,
        status: 400,
        error: 'Name is required.'
      });

      comp.detailsForm.setValue({ name: 'Renamed', text: '' });
      await comp.onSave();

      expect(goalServiceMock.getGoal).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toBe('Name is required.');
    });
  });

  it('onDelete triggers confirm then calls execute("DeleteGoal")', async () => {
    await renderExisting();

    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());

    comp.onDelete();
    await flush();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('DeleteGoal', expect.objectContaining({
      projectName: 'proj1',
      goalId: 10
    }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals']);
  });

  it('onCopy triggers confirm then calls execute("CopyGoal")', async () => {
    await renderExisting();

    commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_GOAL, id: 99 } });
    const cs = fixture.debugElement.injector.get(ConfirmationService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(cs, 'confirm').mockImplementation((conf: any) => conf.accept?.());

    comp.onCopy();
    await flush();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('CopyGoal', expect.objectContaining({
      projectName: 'proj1',
      goalId: 10
    }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 99]);
  });

  it('sends the persisted name as the relation source, not an unsaved rename', async () => {
    await renderExisting();
    comp.detailsForm.controls.name.setValue('Unsaved rename');
    comp.onRelationGoalSelected({ entityType: 'Goal', id: 2, name: 'Reduce churn' });
    await comp.onConfirmRelation();

    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditGoalRelation', expect.objectContaining({
      fromGoalName: 'Improve UX',
      toGoalName: 'Reduce churn'
    }));
  });

  it('reverse-add: adds this goal into the picked container, then reloads to refresh referencedBy', async () => {
    await renderExisting();
    goalServiceMock.getGoal.mockClear();
    // The reverse command merges the CONTAINER, not the goal, so the handler must reload the goal.
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: { id: 999 } });
    await comp.onReferrerSelected({ entityType: 'Actor', id: 7, name: 'Shopper' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('AddGoalToGoalContainer', expect.objectContaining({
      projectName: 'proj1', goalContainerId: 7, goalId: 10, containerType: 'Actor'
    }));
    expect(goalServiceMock.getGoal).toHaveBeenCalledWith('proj1', 10);
  });

  it('reverse-remove: removes the reference, then reloads to refresh referencedBy', async () => {
    await renderExisting();
    goalServiceMock.getGoal.mockClear();
    commandServiceMock.execute.mockResolvedValue({ success: true, entity: { id: 999 } });
    await comp.onRemoveReferrer({ entityType: 'UseCase', id: 8, name: 'Checkout' });
    expect(commandServiceMock.execute).toHaveBeenCalledWith('RemoveGoalFromGoalContainer', expect.objectContaining({
      projectName: 'proj1', goalContainerId: 8, goalId: 10, containerType: 'UseCase'
    }));
    expect(goalServiceMock.getGoal).toHaveBeenCalledWith('proj1', 10);
  });

  it('keeps the SSE guard from clobbering unsaved edits but still takes the new version', async () => {
    await renderExisting();
    comp.detailsForm.controls.name.setValue('Local edit');
    comp.detailsForm.controls.name.markAsDirty();

    goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, name: 'Remote edit', version: 12 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (comp as any).loadGoal(true);

    expect(comp.detailsForm.controls.name.value).toBe('Local edit');

    commandServiceMock.execute.mockResolvedValue({ success: true, entity: MOCK_GOAL });
    await comp.onSave();
    expect(editGoalCall(0)).toEqual(expect.objectContaining({ version: 12 }));
  });

  // #171: the server caps an artifact name at 255 (ValidationLimits.ARTIFACT_NAME_MAX, applied as
  // @Size on every artifact entity and its Edit*Input). The client mirrors it so an over-long name
  // is reported under the field instead of coming back as a 422 after a round trip.
  describe('name max length (#171)', () => {
    it('accepts a name at the limit and rejects one over it', async () => {
      await renderNew();

      comp.detailsForm.controls.name.setValue('a'.repeat(ARTIFACT_NAME_MAX_LENGTH));
      expect(comp.detailsForm.controls.name.hasError('maxlength')).toBe(false);

      comp.detailsForm.controls.name.setValue('a'.repeat(ARTIFACT_NAME_MAX_LENGTH + 1));
      expect(comp.detailsForm.controls.name.hasError('maxlength')).toBe(true);
    });

    it('exposes the limit for the maxlength attribute', async () => {
      await renderNew();
      // Bound as [attr.maxlength], not [maxlength] -- the latter would register a second
      // MaxLengthValidator on top of the one in the form definition.
      expect(comp.nameMaxLength).toBe(ARTIFACT_NAME_MAX_LENGTH);
    });
  });
  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadGoal() is then belt-and-braces for the background callers.
  // Finishes the #131 / #168 migration for this editor.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (goal: unknown) => void = () => {};
      goalServiceMock.getGoal.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('[data-testid="goal-name"]')).toBeNull();

      resolveGet(MOCK_GOAL);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-name"]')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved synchronously in ngOnInit -
    // otherwise the wizard sits behind the skeleton forever and create is unreachable.
    it('renders the create wizard immediately, with no skeleton', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="goal-editor-loading"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-wizard"]')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      goalServiceMock.getGoal.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('[data-testid="goal-name"]')).toBeNull();

      goalServiceMock.getGoal.mockResolvedValue(MOCK_GOAL);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-name"]')).not.toBeNull();
    });

    it('#648: opens by key, reads by the id after that, and goes on to the key', async () => {
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, entityKey: 'GO-7Q2K9M' });
      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: 'GO-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(goalServiceMock.getGoal).toHaveBeenLastCalledWith('proj1', 'GO-7Q2K9M');
      expect(comp.goalId).toBe(10);

      await comp.reloadFromExternalChange();
      expect(goalServiceMock.getGoal).toHaveBeenLastCalledWith('proj1', 10);
      comp.onWizardFinished();
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 'GO-7Q2K9M']);
    });

    it('shows the not-found state, with no actions or sections, when the goal read answers 404 (#525)', async () => {
      goalServiceMock.getGoal.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Goal not found');
      expect(el().querySelector('[data-testid="goal-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-back"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-copy"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-delete"]')).toBeNull();
      expect(el().querySelector('[data-testid="goal-name"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
    });

    it.each(['abc', '999999.', '-1', '0'])('#609: shows the not-found state for the id %s without asking the server', async id => {
      goalServiceMock.getGoal.mockClear();
      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: id }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="goal-editor-not-found"]')).not.toBeNull();
      expect(goalServiceMock.getGoal).not.toHaveBeenCalled();
    });

    // Background callers pass skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the entity would be its own bug.
    it('does not blank the form for a background reload', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '7' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (goal: unknown) => void = () => {};
      goalServiceMock.getGoal.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reload = (comp as any).loadGoal(false);
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="goal-name"]')).not.toBeNull();

      resolveGet(MOCK_GOAL);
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
    goalServiceMock.getGoal.mockImplementation(
      () => new Promise(resolve => { resolveGet = resolve; })
    );

    paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '10' }));
    fixture.detectChanges();
    await flush();

    comp.detailsForm.controls.name.setValue('Typed while loading');
    comp.detailsForm.controls.name.markAsDirty();

    resolveGet({ ...MOCK_GOAL, version: 9 });
    await flush();

    expect(comp.detailsForm.controls.name.value).toBe('Typed while loading');
    expect(comp.detailsForm.dirty).toBe(true);
    // Server state still landed, so the next save carries a version that will not 409.
      expect(comp.goal()?.id).toBe(10);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((comp as any).version).toBe(9);
  });

  describe('SSE announcements (#140)', () => {
    it('a cross-session update while the form is dirty shows the banner and announces it', async () => {
      await renderExisting();
      comp.detailsForm.setValue({ name: 'my local edit', text: 'x' });
      comp.detailsForm.markAsDirty();
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, version: 6, name: 'their edit' });

      events$.next({ eventType: 'Data', targetType: 'Goal', targetId: 10, payload: null });
      await flush();

      expect(comp.updateAvailable()).toBe(true);
      expect(announcerMock.announce).toHaveBeenCalledWith(
        'This goal was changed elsewhere. Your unsaved changes are preserved.');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="goal-update-banner"]')).not.toBeNull();
    });

    it('a cross-session update while the form is clean announces (throttled) and shows no banner', async () => {
      await renderExisting();
      expect(comp.hasUnsavedChanges()).toBe(false);

      events$.next({ eventType: 'Data', targetType: 'Goal', targetId: 10, payload: null });
      await flush();

      expect(comp.updateAvailable()).toBe(false);
      expect(announcerMock.announceThrottled).toHaveBeenCalledWith('Goal:10', 'This goal was updated.');
    });

    it('a TargetDeleted event announces deletion', async () => {
      await renderExisting();
      events$.next({ eventType: 'TargetDeleted', targetType: 'Goal', targetId: 10, payload: null });
      await flush();
      expect(announcerMock.announce).toHaveBeenCalledWith('This goal was deleted in another session.');
    });

    it('reloadFromExternalChange clears the banner and re-applies server state', async () => {
      await renderExisting();
      comp.updateAvailable.set(true);
      comp.detailsForm.setValue({ name: 'my local edit', text: 'x' });
      comp.detailsForm.markAsDirty();
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, name: 'Server Name', version: 6 });

      await comp.reloadFromExternalChange();
      await flush();

      expect(comp.updateAvailable()).toBe(false);
      expect(comp.detailsForm.getRawValue().name).toBe('Server Name');
    });
  });
  describe('relation types from the server (#257)', () => {
    const RELATED_GOAL = {
      ...MOCK_GOAL,
      relationsFromThisGoal: [{ id: 1, version: 0, goalId: 11, goalName: 'Ship it', relationType: 'DependsOn' }],
      relationsToThisGoal: [
        { id: 2, version: 0, goalId: 12, goalName: 'Faster builds', relationType: 'Supports' },
        { id: 3, version: 0, goalId: 13, goalName: 'Cut scope', relationType: 'Conflicts' },
        { id: 4, version: 0, goalId: 14, goalName: 'Mystery', relationType: 'FromTheFuture' }
      ]
    };

    it('builds the picker options from the served vocabulary, labels as text', async () => {
      await renderExisting();
      expect(goalServiceMock.getRelationTypes).toHaveBeenCalledTimes(1);
      expect(comp.relationTypeOptions()).toEqual([
        { label: 'Supports', value: 'Supports' },
        { label: 'Conflicts', value: 'Conflicts' },
        { label: 'Depends on', value: 'DependsOn' }
      ]);
    });

    it('renders the label on this goal\'s relations and the inverse label on the others\'', async () => {
      goalServiceMock.getGoal.mockResolvedValue(RELATED_GOAL);
      await renderExisting('related');
      // Directed types read from this goal's side; a symmetric type reads the same both ways;
      // a name this build does not know falls back to the raw value.
      expect(texts('goal-relation-type')).toEqual(['Depends on', 'Supported by', 'Conflicts', 'FromTheFuture']);
    });

    it('defaults a new relation to the first served type and describes the selection', async () => {
      await renderExisting();
      comp.onRelationGoalSelected({ id: 11, name: 'Ship it', entityType: 'Goal' } as never);
      expect(comp.newRelationType).toBe('Supports');
      expect(comp.relationTypeDescription('DependsOn'))
        .toBe('The from goal cannot be achieved until the to goal is.');
    });

    it('sends the selected value name, not the label, and surfaces a refusal', async () => {
      await renderExisting();
      comp.onRelationGoalSelected({ id: 11, name: 'Ship it', entityType: 'Goal' } as never);
      comp.newRelationType = 'DependsOn';
      commandServiceMock.execute.mockResolvedValueOnce({
        success: false, error: '"Improve UX" already has a Supports relation to "Ship it"; change that relation\'s type instead.'
      });
      await comp.onConfirmRelation();
      const call = commandServiceMock.execute.mock.calls.find(c => c[0] === 'EditGoalRelation');
      expect(call?.[1].relationType).toBe('DependsOn');
      expect(comp.errorMessage()).toContain('already has a Supports relation');
    });

    it('reports a vocabulary that fails to load', async () => {
      goalServiceMock.getRelationTypes.mockRejectedValue(new Error('boom'));
      await renderExisting();
      expect(comp.relationTypeOptions()).toEqual([]);
      expect(comp.errorMessage()).toBe('Could not load the goal relation types.');
    });
  });
  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '10' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('Goal');
    expect(button.entityId()).toBe(10);
    expect(button.dirty()).toBe(false);
    comp.detailsForm.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });

  describe('the page of a saved goal (#627)', () => {
    const TEXT = 'Riders board without cash.\n\nThat goes for:\n  - waivers\n  - <b>caps</b>';
    const CAP = { id: 3, version: 0, goalId: 12, goalName: 'Honor the daily cap', goalKey: 'GO-7Q2K9M', relationType: 'Supports' };
    const LINKED = {
      ...MOCK_GOAL, entityKey: 'GO-AAAAAA', text: TEXT,
      relationsFromThisGoal: [{ id: 1, version: 4, goalId: 11, goalName: 'Ship it', relationType: 'DependsOn' }],
      relationsToThisGoal: [CAP],
      referencedBy: [
        { entityType: 'Project', id: 7, name: 'proj1' }, { entityType: 'Actor', id: 7, name: 'Rider' },
        { entityType: 'Story', id: 7, name: 'Tap without cash' }, { entityType: 'UserStakeholder', id: 7, name: 'Operations' },
      ],
    };
    const tabs = () => [...fixture.nativeElement.querySelectorAll('.rq-tabs a')].map(a => a.textContent.replace(/\s+/g, ' ').trim());

    beforeEach(() => { goalServiceMock.getGoal.mockResolvedValue(LINKED); });

    it('is prose with the tags for someone who cannot edit, and nothing interpreted', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await renderExisting();
      expect([...q('goal-reader')!.querySelectorAll('p')].map(p => p.textContent))
        .toEqual(['Riders board without cash.', 'That goes for:\n  - waivers\n  - <b>caps</b>']);
      expect(q('tags-section')).not.toBeNull();
      for (const id of ['goal-edit-form', 'goal-save', 'goal-copy', 'tag-manage', 'tag-add-form']) expect(q(id), id).toBeNull();

      comp.goal.set({ ...comp.goal()!, text: '' });
      fixture.detectChanges();
      expect(q('goal-reader-empty')!.textContent).toContain('no description yet');
    });

    it('is the form for someone who can edit, with the tags to manage', async () => {
      await renderExisting();
      expect(q('goal-reader')).toBeNull();
      expect(q('goal-save')!.textContent).toContain('Save goal');
      expect((q('goal-text') as HTMLTextAreaElement).value).toBe(TEXT);
      expect(q('tag-manage')).not.toBeNull();
    });

    it('follows a permission that changes while it is open, and keeps what was typed', async () => {
      const canEdit = signal(true);
      permissionServiceMock.canEdit.mockImplementation(() => canEdit());
      await renderExisting();
      comp.detailsForm.controls.text.setValue('Half a sentence');
      comp.detailsForm.markAsDirty();
      canEdit.set(false);
      fixture.detectChanges();
      expect(q('goal-reader')!.textContent).toContain('Riders board without cash.');
      canEdit.set(true);
      fixture.detectChanges();
      expect((q('goal-text') as HTMLTextAreaElement).value).toBe('Half a sentence');
    });

    it('counts the related goals and the references, without the project', async () => {
      await renderExisting();
      expect(tabs()).toEqual(['Goal', 'Related goals 2', 'Traceability 3', 'Notes & issues']);
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, referencedBy: [LINKED.referencedBy[0]] });
      await comp.reloadFromExternalChange();
      fixture.detectChanges();
      expect(tabs()).toEqual(['Goal', 'Related goals', 'Traceability', 'Notes & issues']);
    });

    it('keeps an item that references it out of the picker, by type: ids repeat between types', async () => {
      await renderExisting();
      expect(comp.existingReferrers()).toEqual([
        { entityType: 'Actor', id: 7 }, { entityType: 'Story', id: 7 }, { entityType: 'Stakeholder', id: 7 }]);
    });

    it('counts a relation that both goals state once, beside the ones that only one of them does', async () => {
      const conflict = (id: number, goalId: number) => ({ id, version: 0, goalId, goalName: `Goal ${goalId}`, relationType: 'Conflicts' });
      goalServiceMock.getGoal.mockResolvedValue({ ...LINKED,
        relationsFromThisGoal: [...LINKED.relationsFromThisGoal, conflict(5, 15)], relationsToThisGoal: [CAP, conflict(6, 15), conflict(7, 16)] });
      await renderExisting('related');
      expect(tabs()[1]).toBe('Related goals 4');
      expect(texts('goal-relation-type')).toEqual(['Depends on', 'Conflicts', 'Supported by', 'Conflicts']);
      expect(texts('goal-relation-name')).toEqual(['Ship it', 'Goal 15', 'Honor the daily cap', 'Goal 16']);
      expect(fixture.nativeElement.querySelectorAll('[data-testid="goal-remove-relation"]').length).toBe(2);
    });

    it('adds and removes a relation from the list, and reads the goal again for it', async () => {
      await renderExisting('related');
      expect(texts('goal-relation-name')).toEqual(['Ship it', 'Honor the daily cap']);
      goalServiceMock.getGoal.mockResolvedValue({ ...LINKED, version: 6, relationsFromThisGoal: [] });
      q('goal-remove-relation')!.querySelector('button')!.click();
      await flush();
      fixture.detectChanges();
      expect(commandServiceMock.execute).toHaveBeenLastCalledWith('DeleteGoalRelation', { projectName: 'proj1', goalRelationId: 1, version: 4 });
      expect(texts('goal-relation-name')).toEqual(['Honor the daily cap']);
      expect(tabs()[1]).toBe('Related goals 1');
      expect(announcerMock.announce).toHaveBeenLastCalledWith('Removed Ship it');
      expect(document.activeElement).toBe(q('goal-add-relation')!.querySelector('button'));

      goalServiceMock.getGoal.mockResolvedValue({ ...LINKED, version: 7 });
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 11, name: 'Ship it' });
      await comp.onConfirmRelation();
      fixture.detectChanges();
      expect(texts('goal-relation-name')).toEqual(['Ship it', 'Honor the daily cap']);
      expect(announcerMock.announce).toHaveBeenLastCalledWith('Added Ship it');
    });

    it('says so when a relation can\'t be added, and no longer once one is', async () => {
      await renderExisting('related');
      commandServiceMock.execute.mockRejectedValueOnce(new Error('down'));
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 13, name: 'Cut scope' });
      await comp.onConfirmRelation();
      fixture.detectChanges();
      expect(q('goal-editor-error')!.textContent).toContain('Failed to add relation.');
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 13, name: 'Cut scope' });
      await comp.onConfirmRelation();
      expect(comp.errorMessage()).toBeNull();
    });

    it('keeps a failed save\'s error and its Retry while a relation is added', async () => {
      await renderExisting('related');
      comp.detailsForm.controls.text.setValue('Better.');
      comp.detailsForm.markAsDirty();
      commandServiceMock.execute.mockResolvedValueOnce({ success: false, status: 0, error: 'Could not reach the server.' });
      await comp.onSave();
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 13, name: 'Cut scope' });
      await comp.onConfirmRelation();
      expect(comp.errorMessage()).toBe('Could not reach the server.');
      expect(comp.retryable()).toBe(true);
    });

    it('does not bring a removed reference back when two reads answer out of order', async () => {
      await renderExisting('traceability');
      const answers: ((goal: unknown) => void)[] = [];
      goalServiceMock.getGoal.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
      const [, rider, tap, operations] = LINKED.referencedBy;
      const removing = [comp.onRemoveReferrer(rider), comp.onRemoveReferrer(tap)];
      await flush();
      answers[1]({ ...LINKED, referencedBy: [operations] });
      answers[0]({ ...LINKED, referencedBy: [tap, operations] });
      await Promise.all(removing);
      expect(comp.goal()?.referencedBy).toEqual([operations]);
    });

    it('adds and removes a reference on Traceability', async () => {
      await renderExisting('traceability');
      goalServiceMock.getGoal.mockResolvedValue({ ...LINKED, referencedBy: LINKED.referencedBy.slice(0, 2) });
      q('goal-remove-referrer')!.querySelector('button')!.click();
      await flush();
      fixture.detectChanges();
      expect(commandServiceMock.execute).toHaveBeenLastCalledWith('RemoveGoalFromGoalContainer',
        { projectName: 'proj1', goalContainerId: 7, goalId: 10, containerType: 'Story' });
      expect(tabs()[2]).toBe('Traceability 1');
      expect(announcerMock.announce).toHaveBeenLastCalledWith('Removed Tap without cash');
      expect(document.activeElement).toBe(q('goal-add-referrer')!.querySelector('button'));
    });

    it('shows a new name above the tabs once it is saved', async () => {
      await renderExisting('related');
      comp.detailsForm.controls.name.setValue('Keep fares fair');
      comp.detailsForm.markAsDirty();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Improve UX');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...LINKED, version: 6, name: 'Keep fares fair' } });
      await comp.onSave();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Keep fares fair');
    });
  });

  describe('unsaved changes while another tab is used (#627)', () => {
    const changed = () => events$.next({ eventType: 'Data', targetType: 'Goal', targetId: 10, payload: null });
    const RELATION = { id: 1, version: 0, goalId: 11, goalName: 'Ship it', relationType: 'Supports' };
    const THEIRS = { ...MOCK_GOAL, version: 6, text: 'Someone else wrote this.' };

    async function renderWithDraft(): Promise<void> {
      await renderExisting();
      comp.detailsForm.controls.text.setValue('Make it better.');
      comp.detailsForm.controls.text.markAsDirty();
      queryParamMap$.next(convertToParamMap({ tab: 'related' }));
      fixture.detectChanges();
    }

    it('keeps them, and says nothing when only a relation was added, here or elsewhere', async () => {
      await renderWithDraft();
      goalServiceMock.getGoal.mockResolvedValue({ ...MOCK_GOAL, version: 6, relationsFromThisGoal: [RELATION] });
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 11, name: 'Ship it' });
      await comp.onConfirmRelation();
      changed();
      await flush();
      fixture.detectChanges();
      expect(texts('goal-relation-name')).toEqual(['Ship it']);
      expect(q('goal-update-banner')).toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('Make it better.');
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('warns when the goal itself was changed elsewhere, also when adding a relation is what brings it', async () => {
      await renderWithDraft();
      goalServiceMock.getGoal.mockResolvedValue(THEIRS);
      comp.onRelationGoalSelected({ entityType: 'Goal', id: 11, name: 'Ship it' });
      await comp.onConfirmRelation();
      fixture.detectChanges();
      expect(q('goal-update-banner')).not.toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('Make it better.');

      // Dismissed, it comes back for the next change and not for this one again.
      comp.keepDraft();
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(false);
      goalServiceMock.getGoal.mockResolvedValue({ ...THEIRS, version: 7, name: 'Renamed elsewhere' });
      changed();
      await flush();
      expect(comp.updateAvailable()).toBe(true);
      expect(announcerMock.announce).toHaveBeenLastCalledWith('This goal was changed elsewhere. Your unsaved changes are preserved.');

      await comp.reloadFromExternalChange();
      expect(comp.detailsForm.getRawValue()).toEqual({ name: 'Renamed elsewhere', text: 'Someone else wrote this.' });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('warns when the user started typing while the change was being read, and after Reload', async () => {
      await renderExisting();
      let answer: (goal: unknown) => void = () => {};
      goalServiceMock.getGoal.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      const type = () => { comp.detailsForm.controls.text.setValue('Make it better.'); comp.detailsForm.controls.text.markAsDirty(); };
      changed();
      type();
      answer(THEIRS);
      await flush();
      expect(comp.updateAvailable()).toBe(true);
      const reloading = comp.reloadFromExternalChange();
      type();
      answer({ ...THEIRS, version: 7, text: 'And this.' });
      await reloading;
      expect(comp.updateAvailable()).toBe(true);
      expect(comp.detailsForm.controls.text.value).toBe('Make it better.');
    });

    it('keeps the text and offers Reload when a save finds the goal changed elsewhere', async () => {
      await renderWithDraft();
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'stale' });
      goalServiceMock.getGoal.mockResolvedValue(THEIRS);
      await comp.onSave();
      fixture.detectChanges();
      expect(q('goal-editor-error')!.textContent).toContain('nothing was saved. Your changes are still here.');
      expect(q('goal-update-banner')).not.toBeNull();
      expect(comp.detailsForm.controls.text.value).toBe('Make it better.');

      await comp.reloadFromExternalChange();
      expect(comp.detailsForm.controls.text.value).toBe('Someone else wrote this.');
      expect(comp.errorMessage()).toBeNull();

      comp.detailsForm.controls.text.setValue('Make it better.');
      comp.detailsForm.controls.text.markAsDirty();
      goalServiceMock.getGoal.mockRejectedValue(new Error('down'));
      await comp.onSave();
      expect(comp.errorMessage()).toContain('could not be loaded');
    });

    it('warns when resolving an issue changed the goal, and only then', async () => {
      await renderWithDraft();
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(false);
      goalServiceMock.getGoal.mockResolvedValue(THEIRS);
      await comp.onIssueResolved();
      expect(comp.updateAvailable()).toBe(true);
      expect(announcerMock.announce).toHaveBeenLastCalledWith('Resolving the issue changed this goal. Your unsaved changes are preserved.');
    });

    it('keeps what was typed while a save was on its way as unsaved', async () => {
      await renderWithDraft();
      let saved: (result: unknown) => void = () => {};
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      comp.detailsForm.controls.text.setValue('Make it better. And more.');
      saved({ success: true, entity: { ...MOCK_GOAL, version: 6, text: 'Make it better.' } });
      await saving;
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.updateAvailable()).toBe(false);
    });

    it('takes the newer goal when a read and a save answer out of order', async () => {
      await renderWithDraft();
      let answer: (goal: unknown) => void = () => {};
      goalServiceMock.getGoal.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      changed();
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...MOCK_GOAL, version: 6, text: 'Make it better.' } });
      await comp.onSave();
      answer(MOCK_GOAL);
      await flush();
      expect(comp.detailsForm.controls.text.value).toBe('Make it better.');

      comp.detailsForm.controls.text.setValue('Best.');
      comp.detailsForm.controls.text.markAsDirty();
      let saved: (result: unknown) => void = () => {};
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      goalServiceMock.getGoal.mockResolvedValue({ ...THEIRS, version: 8 });
      changed();
      await flush();
      saved({ success: true, entity: { ...MOCK_GOAL, version: 7, text: 'Best.' } });
      await saving;
      expect(comp.detailsForm.controls.text.value).toBe('Someone else wrote this.');
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('another goal opened in the same page (#627)', () => {
    const OTHER = { ...MOCK_GOAL, id: 21, version: 0, name: 'Ship it', text: 'This year.' };

    async function openOther(): Promise<void> {
      goalServiceMock.getGoal.mockResolvedValue(OTHER);
      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '21' }));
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
      expect(eventStreamServiceMock.removeSubscription).toHaveBeenCalledWith('Goal', 10);
      expect(eventStreamServiceMock.addSubscription).toHaveBeenLastCalledWith('Goal', 21);
      goalServiceMock.getGoal.mockResolvedValue({ ...OTHER, version: 1, name: 'Ship it now' });
      events$.next({ eventType: 'Data', targetType: 'Goal', targetId: 21, payload: null });
      await flush();
      expect(comp.goalName()).toBe('Ship it now');
    });

    it('opens without the last one\'s error or what was typed in it', async () => {
      await renderExisting();
      type('Not saved');
      commandServiceMock.execute.mockResolvedValue({ success: false, status: 0, error: 'Could not reach the server.' });
      await comp.onSave();
      await openOther();
      expect(comp.errorMessage()).toBeNull();
      expect(comp.detailsForm.getRawValue()).toEqual({ name: 'Ship it', text: 'This year.' });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('is not touched by a save or a link of the last one that answers late', async () => {
      await renderExisting();
      type('Edited');
      const answers: ((result: unknown) => void)[] = [];
      commandServiceMock.execute.mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
      const pending = [comp.onSave(), comp.onReferrerSelected({ entityType: 'Story', id: 3, name: 'Tap' })];
      await openOther();
      const reads = goalServiceMock.getGoal.mock.calls.length;
      answers[0]({ success: true, entity: { ...MOCK_GOAL, version: 6, text: 'Edited' } });
      answers[1]({ success: false, error: 'No such story.' });
      await Promise.all(pending);
      expect(comp.goal()).toEqual(OTHER);
      expect(comp.errorMessage()).toBeNull();
      expect(goalServiceMock.getGoal.mock.calls.length).toBe(reads);

      type('This month.');
      commandServiceMock.execute.mockResolvedValue({ success: true, entity: { ...OTHER, version: 1 } });
      await comp.onSave();
      expect(editGoalCall(1)).toEqual(expect.objectContaining({ goalId: 21, version: 0, text: 'This month.' }));
    });

    it('takes no review of the last one, and closes a question about it', async () => {
      await renderExisting();
      const close = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'close');
      comp.onDelete();
      let answer: (goal: unknown) => void = () => {};
      goalServiceMock.getGoal.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      paramMap$.next(convertToParamMap({ name: 'proj1', goalId: '21' }));
      expect(close).toHaveBeenCalled();
      const approved = { id: 10, version: 12, review: { status: 'Approved' as const, changedSinceApproval: false } };
      comp.onReviewChanged(approved);
      await flush();
      answer(OTHER);
      await flush();
      comp.onReviewChanged(approved);
      expect(comp.goalName()).toBe('Ship it');
      expect(comp.review()).toBeNull();
      type('This month.');
      await comp.onSave();
      expect(editGoalCall(0)).toEqual(expect.objectContaining({ goalId: 21, version: 0 }));
    });

    it('offers a retry when what it needs could not be loaded', async () => {
      await renderExisting();
      permissionServiceMock.loadForProject.mockRejectedValueOnce(new Error('down'));
      await openOther();
      expect(q('goal-editor-load-error')).not.toBeNull();
      comp.retryLoad();
      await flush();
      fixture.detectChanges();
      expect((q('goal-name') as HTMLInputElement).value).toBe('Ship it');
    });
  });

  it('has no tabs in the create wizard', async () => {
    await renderNew();
    expect(fixture.nativeElement.querySelector('.rq-tabs')).toBeNull();
    expect(comp.tabs()).toEqual([]);
  });
});
