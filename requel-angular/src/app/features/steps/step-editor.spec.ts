import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { MessageService } from '@openng/optimus-ui/api';
import { Component, DebugElement, Input } from '@angular/core';
import { EntityEditorComponent } from '../../shared/entity-editor';
import { StepEditorComponent } from './step-editor';
import { ScenarioService } from '../../core/scenario.service';
import { CommandService } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { AnnotationsSectionComponent } from '../../shared/annotations-section';
import { SourcesSectionComponent } from '../../shared/sources-section';
import { ActorService } from '../../core/actor.service';
import { By } from '@angular/platform-browser';
import { TermsUsedComponent } from '../../shared/terms-used';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

// The real sections load their own data; the step page only has to place them.
@Component({ selector: 'app-annotations-section', standalone: true, template: '' })
class AnnotationsStub {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;
}
@Component({ selector: 'app-sources-section', standalone: true, template: '' })
class SourcesStub {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;
}

const STEP = {
  id: 9, version: 2, name: 'Member signs in', text: 'with a card', scenarioType: 'Primary',
  createdBy: 'admin', entityKey: 'SP-SIGN09',
  usedIn: [{ entityType: 'Scenario', id: 3, name: 'Borrow', entityKey: 'SC-BOR003', scenarioType: 'Primary' },
    { entityType: 'Scenario', id: 4, name: 'Return', scenarioType: 'Alternative' }],
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('StepEditorComponent (#476)', () => {
  let scenarioService: Record<'getStep' | 'nameTakenBy', ReturnType<typeof vi.fn>>;
  let commandService: { execute: ReturnType<typeof vi.fn> };
  let canEdit: ReturnType<typeof vi.fn>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: StepEditorComponent;
  let events$: Subject<{ targetType: string; targetId: number; eventType?: string }>;
  let route: { paramMap: BehaviorSubject<unknown>; queryParamMap: BehaviorSubject<unknown>; snapshot: { fragment: string | null } };

  const q = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim();

  function setUp(step: object = STEP, query: Record<string, string> = {}): void {
    events$ = new Subject();
    route = { paramMap: new BehaviorSubject<unknown>(convertToParamMap({ name: 'proj1', stepId: '9' })),
      queryParamMap: new BehaviorSubject<unknown>(convertToParamMap(query)), snapshot: { fragment: null } };
    scenarioService = { getStep: vi.fn().mockResolvedValue(step), nameTakenBy: vi.fn().mockResolvedValue(null) };
    commandService = { execute: vi.fn().mockResolvedValue({ success: true, entity: STEP }) };
    canEdit = vi.fn().mockReturnValue(true);
    TestBed.configureTestingModule({
      imports: [StepEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: ScenarioService, useValue: scenarioService },
        { provide: CommandService, useValue: commandService },
        { provide: PermissionService, useValue: { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit, canDelete: vi.fn() } },
        { provide: EventStreamService, useValue: { events$, addSubscription: vi.fn().mockResolvedValue(undefined),
          removeSubscription: vi.fn().mockResolvedValue(undefined) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ActorService, useValue: { listActors: vi.fn().mockResolvedValue([{ id: 1, name: 'Clerk' }, { id: 2, name: 'Member' }]) } },
      ],
    });
    // #525: the sections are rendered by the shared editor shell, so the stubs go there.
    TestBed.overrideComponent(EntityEditorComponent, {
      remove: { imports: [AnnotationsSectionComponent, SourcesSectionComponent] },
      add: { imports: [AnnotationsStub, SourcesStub] },
    });
    fixture = TestBed.createComponent(StepEditorComponent);
    comp = fixture.componentInstance;
  }

  async function load(): Promise<HTMLElement> {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    setUp();
    await load();
    comp.form.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('[data-testid="step-text"]') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('loads the step, lists the scenarios using it, and places the annotations on their tab', async () => {
    setUp(STEP, { tab: 'notes' });
    const notes = await load();
    expect(notes.querySelector('[data-testid="step-name"]')).toBeNull();
    expect(scenarioService.getStep).toHaveBeenCalledWith('proj1', 9);
    expect(comp.form.getRawValue()).toEqual({ who: '', name: 'Member signs in', scenarioType: 'Primary', text: 'with a card' });
    const annotations = fixture.debugElement.query((d: DebugElement) => d.componentInstance instanceof AnnotationsStub);
    expect(annotations.componentInstance.entityType).toBe('Step');
    expect(annotations.componentInstance.entityId).toBe(9);

    route.queryParamMap.next(convertToParamMap({}));
    fixture.detectChanges();
    const rows = Array.from(notes.querySelectorAll('[data-testid="step-used-in-row"]'));
    expect(rows.map(r => Array.from(r.children).map(c => text(c)))).toEqual([
      ['Borrow', 'Primary', 'Open scenario'], ['Return', 'Alternative', 'Open scenario']]);
    expect(rows.map(r => r.querySelector('a')!.getAttribute('href')))
      .toEqual(['/projects/proj1/scenarios/SC-BOR003?step=SP-SIGN09', '/projects/proj1/scenarios/4?step=SP-SIGN09']);
  });

  describe('a shared step (#628)', () => {
    it('says that a save changes it in every scenario, before the save', async () => {
      setUp();
      const el = await load();
      expect(text(q('step-shared-tag'))).toBe('Shared step');
      expect(text(q('step-used-in-count'))).toBe('Used in 2 scenarios');
      expect(text(q('step-shared-hint'))).toBe('Saving changes this step in both scenarios.');
      expect(text(q('step-save'))).toBe('Save shared step');
      await expectNoAxeViolations(el);
    });

    it('counts more than two, and says nothing of the kind for a step of one scenario', async () => {
      setUp({ ...STEP, usedIn: [...STEP.usedIn, { entityType: 'Scenario', id: 5, name: 'Renew' }] });
      await load();
      expect(text(q('step-shared-hint'))).toBe('Saving changes this step in all 3 scenarios.');
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 3, usedIn: [STEP.usedIn[0]] });
      events$.next({ targetType: 'Step', targetId: 9 });
      await load();
      expect(q('step-shared-hint')).toBeNull();
      expect(q('step-shared-tag')).toBeNull();
      expect(text(q('step-save'))).toBe('Save step');
      expect(text(q('step-used-in-count'))).toBe('Used in 1 scenario');
    });

    it('goes to where it is used from its count, and from the Steps list\'s', async () => {
      setUp();
      document.body.appendChild(fixture.nativeElement);
      const title = () => q('step-used-in')!.querySelector('h2');
      const arrive = async () => {
        await flush();
        fixture.detectChanges();
        await flush();
      };
      await load();
      await arrive();
      expect(document.activeElement).not.toBe(title());
      comp.showUsedIn();
      await arrive();
      expect(document.activeElement).toBe(title());

      route.snapshot.fragment = 'used-in';
      route.paramMap.next(convertToParamMap({ name: 'proj1', stepId: '9' }));
      await load();
      await arrive();
      expect(document.activeElement).toBe(title());
      fixture.nativeElement.remove();
    });
  });

  describe('opened from a scenario (#628)', () => {
    it('goes back to the step\'s row there, and on to the use case that was opened from', async () => {
      setUp(STEP, { scenario: 'SC-BOR003', useCase: 'UC-LEND01', view: 'diagram' });
      await load();
      expect(text(q('step-back-to-scenario'))).toBe('Back to Borrow');
      expect(q('step-back-to-scenario')!.getAttribute('href'))
        .toBe('/projects/proj1/scenarios/SC-BOR003?useCase=UC-LEND01&view=diagram&step=SP-SIGN09');
      expect(q('step-back')).toBeNull();
      const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="step-used-in-link"]'));
      expect(links.map(a => a.getAttribute('href'))).toEqual([
        '/projects/proj1/scenarios/SC-BOR003?useCase=UC-LEND01&view=diagram&step=SP-SIGN09', '/projects/proj1/scenarios/4?step=SP-SIGN09']);
    });

    it('goes to the list when that scenario doesn\'t use the step', async () => {
      setUp(STEP, { scenario: 'SC-OTHER1' });
      await load();
      expect(q('step-back-to-scenario')).toBeNull();
      expect(q('step-back')!.getAttribute('href')).toBe('/projects/proj1/steps');
    });
  });

  describe('changed elsewhere (#628)', () => {
    const typed = () => {
      comp.form.controls.name.setValue('Member taps in');
      comp.form.controls.name.markAsDirty();
    };

    it('a refused save keeps what was typed, takes the new version, and can be sent again', async () => {
      setUp();
      await load();
      typed();
      commandService.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'Conflict', violations: null });
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 7, name: 'Member waves' });
      await comp.onSave();
      expect(comp.errorMessage()).toContain('changed elsewhere, so nothing was saved');
      expect(comp.form.controls.name.value).toBe('Member taps in');
      expect(comp.updateAvailable()).toBe(true);
      commandService.execute.mockResolvedValue({ success: true, entity: { ...STEP, version: 8, name: 'Member taps in' } });
      await comp.onSave();
      expect(commandService.execute).toHaveBeenLastCalledWith('EditScenarioStep', expect.objectContaining({ version: 7 }));
      expect(comp.updateAvailable()).toBe(false);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('a save after someone else\'s change puts back nothing of theirs', async () => {
      setUp();
      await load();
      typed();
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 5, text: 'with a phone', scenarioType: 'Optional' });
      events$.next({ targetType: 'Step', targetId: 9 });
      await flush();
      // Someone changed other fields: there is nothing to warn about.
      expect(comp.updateAvailable()).toBe(false);
      await comp.onSave();
      expect(commandService.execute).toHaveBeenLastCalledWith('EditScenarioStep', expect.objectContaining({
        version: 5, name: 'Member taps in', text: 'with a phone', scenarioTypeName: 'Optional' }));
    });

    it('a change that came before the answer to a save stays', async () => {
      setUp();
      await load();
      typed();
      let answer!: (r: object) => void;
      commandService.execute.mockReturnValue(new Promise(r => answer = r));
      const saving = comp.onSave();
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 4, name: 'Member taps in', text: 'someone else, after this' });
      events$.next({ targetType: 'Step', targetId: 9 });
      await flush();
      answer({ success: true, entity: { ...STEP, version: 3, name: 'Member taps in' } });
      await saving;
      expect(comp.step()?.version).toBe(4);
      expect(comp.form.getRawValue()).toMatchObject({ name: 'Member taps in', text: 'someone else, after this' });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('says so when the new version can\'t be read either', async () => {
      setUp();
      await load();
      typed();
      commandService.execute.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'Conflict', violations: null });
      scenarioService.getStep.mockRejectedValue(new Error('boom'));
      await comp.onSave();
      expect(comp.errorMessage()).toContain('its latest version could not be loaded');
    });

    it('takes a change while nothing is typed; otherwise offers to reload, or to keep what was typed', async () => {
      setUp();
      await load();
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 3, name: 'Member waves' });
      events$.next({ targetType: 'Step', targetId: 9 });
      events$.next({ targetType: 'Step', targetId: 10 });
      await flush();
      expect(comp.form.controls.name.value).toBe('Member waves');
      expect(scenarioService.getStep).toHaveBeenCalledTimes(2);
      typed();
      scenarioService.getStep.mockResolvedValue({ ...STEP, version: 4, name: 'Member nods' });
      events$.next({ targetType: 'Step', targetId: 9 });
      await flush();
      expect(comp.updateAvailable()).toBe(true);
      expect(comp.form.controls.name.value).toBe('Member taps in');
      comp.updateAvailable.set(false);
      events$.next({ targetType: 'Step', targetId: 9 });
      await flush();
      expect(comp.updateAvailable()).toBe(false);
      await comp.reloadFromExternalChange();
      expect(comp.form.controls.name.value).toBe('Member nods');
      expect(comp.hasUnsavedChanges()).toBe(false);
      events$.next({ targetType: 'Step', targetId: 9, eventType: 'TargetDeleted' });
      await flush();
      expect(scenarioService.getStep).toHaveBeenCalledTimes(5);
    });

    it('keeps what is typed while a save is on its way, and nothing of one step in the next', async () => {
      setUp();
      await load();
      typed();
      let answer!: (r: object) => void;
      commandService.execute.mockReturnValue(new Promise(r => answer = r));
      const saving = comp.onSave();
      comp.form.controls.text.setValue('typed meanwhile');
      answer({ success: true, entity: { ...STEP, version: 3, name: 'Member taps in' } });
      await saving;
      expect(comp.form.controls.text.value).toBe('typed meanwhile');
      expect(comp.hasUnsavedChanges()).toBe(true);
      scenarioService.getStep.mockResolvedValue({ ...STEP, id: 10, version: 0, name: 'Member leaves', text: null });
      route.paramMap.next(convertToParamMap({ name: 'proj1', stepId: '10' }));
      await load();
      expect(comp.form.getRawValue()).toEqual({ who: '', name: 'Member leaves', scenarioType: 'Primary', text: '' });
      expect(comp.hasUnsavedChanges()).toBe(false);
    });
  });

  it('Save sends EditScenarioStep with the version, and is off while pristine', async () => {
    setUp();
    await load();
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.form.controls.name.setValue('Member signs in with a card');
    comp.form.controls.name.markAsDirty();
    expect(comp.hasUnsavedChanges()).toBe(true);
    await comp.onSave();
    expect(commandService.execute).toHaveBeenCalledWith('EditScenarioStep', {
      projectName: 'proj1', stepId: 9, version: 2, name: 'Member signs in with a card',
      actorRole: 'NONE', scenarioTypeName: 'Primary', text: 'with a card',
    });
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('#468: loads the role, shows how it reads in each use case, and saves it', async () => {
    setUp({
      ...STEP, name: 'signs in', actorRole: 'PRIMARY_ACTOR', displayName: 'Primary actor signs in',
      readsIn: [
        { useCaseId: 5, useCaseName: 'Borrow a tool', primaryActorName: 'Member', readsAs: 'Member signs in' },
        { useCaseId: 6, useCaseName: 'Run the desk', primaryActorName: 'Clerk', readsAs: 'Clerk signs in' },
      ],
    });
    const el = await load();
    expect(comp.form.controls.who.value).toBe('PRIMARY_ACTOR');
    expect(text(el.querySelector('h1'))).toBe('Signs in');
    expect(comp.roleChoices().map(c => c.label))
      .toEqual(['In the wording', 'Primary actor', 'The system', 'Clerk', 'Member']);
    const rows = () => Array.from(el.querySelectorAll('[data-testid="step-reads-as-row"]'))
      .map(r => r.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows()).toEqual(['Reads as in Borrow a tool Member signs in', 'Reads as in Run the desk Clerk signs in']);

    comp.form.controls.who.setValue('NAMED:Clerk');
    comp.form.controls.who.markAsDirty();
    fixture.detectChanges();
    expect(rows()).toEqual(['Reads as in Borrow a tool Clerk signs in', 'Reads as in Run the desk Clerk signs in']);
    await comp.onSave();
    expect(commandService.execute).toHaveBeenCalledWith('EditScenarioStep', expect.objectContaining({
      name: 'signs in', actorRole: 'NAMED', actorName: 'Clerk',
    }));
  });

  it('#468: no role, no reads-as lines; the field is labelled Action once a role is picked', async () => {
    setUp();
    const el = await load();
    expect(el.querySelector('[data-testid="step-reads-as"]')).toBeNull();
    expect(el.querySelector('label[for="stepName"]')?.textContent?.trim()).toMatch(/^Name\b/);
    comp.form.controls.who.setValue('SYSTEM');
    fixture.detectChanges();
    expect(el.querySelector('label[for="stepName"]')?.textContent?.trim()).toMatch(/^Action\b/);
    expect(el.querySelector('[data-testid="step-reads-as-row"]')?.textContent).toContain('The system Member signs in');
  });

  it('a refused save shows the server message and keeps the edit', async () => {
    setUp();
    await load();
    commandService.execute.mockResolvedValue({ success: false, error: 'The name is taken.', violations: null });
    comp.form.controls.name.setValue('Taken');
    comp.form.controls.name.markAsDirty();
    await comp.onSave();
    expect(comp.errorMessage()).toBe('The name is taken.');
    expect(comp.hasUnsavedChanges()).toBe(true);

    // The server's words for a name conflict are for callers of the API.
    commandService.execute.mockResolvedValue({ success: false, status: 409, code: 'CONFLICT', error: 'The name conflicts ...', violations: null });
    scenarioService.nameTakenBy.mockResolvedValue('step');
    await comp.onSave();
    expect(scenarioService.nameTakenBy).toHaveBeenCalledWith('proj1', 'Taken', 9);
    expect(comp.errorMessage()).toBe("Another step in this project is already named 'Taken'. Choose a different name.");
    comp.form.controls.name.setValue('  ');
    await comp.onSave();
    expect(commandService.execute).toHaveBeenCalledTimes(2);
  });

  it('is read, with nothing to save, without Scenario edit permission', async () => {
    setUp({ ...STEP, text: 'With a card.\n\nOr a phone.', actorRole: 'NAMED', actorName: 'Clerk' });
    canEdit.mockReturnValue(false);
    const el = await load();
    expect(q('step-save')).toBeNull();
    expect(q('step-name')).toBeNull();
    expect(q('step-shared-hint')).toBeNull();
    expect(text(q('step-reader-who'))).toBe('Clerk');
    expect(Array.from(q('step-reader')!.querySelectorAll('.rq-prose p')).map(p => text(p))).toEqual(['With a card.', 'Or a phone.']);
    expect(q('step-used-in')).not.toBeNull();
    await expectNoAxeViolations(el);
  });

  it('reloads the step after an issue on it is resolved, e.g. a rewrite renamed it (#486)', async () => {
    setUp();
    await load();
    scenarioService.getStep.mockResolvedValue({ ...STEP, version: 3, name: 'Member signs in' });
    comp.onIssueResolved();
    await flush();
    expect(scenarioService.getStep).toHaveBeenCalledTimes(2);
    expect(comp.form.controls.name.value).toBe('Member signs in');
    expect(comp.step()?.version).toBe(3);
  });

  it('goes back to the steps list as it was when opened from it (#505, #632)', async () => {
    vi.spyOn(history, 'state', 'get').mockReturnValue({ listUrl: '/projects/proj1/steps?q=order&shared=1', navigationId: 2 });
    setUp();
    await load();
    vi.restoreAllMocks();
    expect(text(q('step-back'))).toBe('Steps');
    expect(q('step-back')!.getAttribute('href')).toBe('/projects/proj1/steps?q=order&shared=1');
  });

  it('shows the error state when the step cannot be loaded', async () => {
    setUp();
    scenarioService.getStep.mockRejectedValue(new Error('boom'));
    const el = await load();
    expect(el.querySelector('[data-testid="step-editor-load-error"]')).not.toBeNull();
  });

  it('shows the not-found state, with no actions or sections, when the step read answers 404 (#525)', async () => {
    setUp();
    scenarioService.getStep.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    const el = await load();
    expect(el.querySelector('[data-testid="step-editor-not-found"]')).not.toBeNull();
    expect(el.querySelector('h1')!.textContent).toContain('Step not found');
    expect(el.querySelector('[data-testid="step-editor-load-error"]')).toBeNull();
    expect(el.querySelector('app-annotations-section')).toBeNull();
    expect(el.querySelector('app-sources-section')).toBeNull();
    const link = el.querySelector('[data-testid="step-editor-not-found-list"]')!;
    expect(link.getAttribute('href')).toBe('/projects/proj1/steps');
  });

  it('#648: opens by key and reads by the id after that; a retry uses the key', async () => {
    setUp();
    route.paramMap.next(convertToParamMap({ name: 'proj1', stepId: 'SP-7Q2K9M' }));
    scenarioService.getStep.mockRejectedValueOnce(new Error('boom'));
    await load();
    expect(scenarioService.getStep).toHaveBeenLastCalledWith('proj1', 'SP-7Q2K9M');
    expect(comp.stepId()).toBeNull();

    comp.retryLoad();
    await flush();
    expect(scenarioService.getStep).toHaveBeenLastCalledWith('proj1', 'SP-7Q2K9M');
    expect(comp.stepId()).toBe(9);
    comp.onIssueResolved();
    await flush();
    expect(scenarioService.getStep).toHaveBeenLastCalledWith('proj1', 9);
  });
});
