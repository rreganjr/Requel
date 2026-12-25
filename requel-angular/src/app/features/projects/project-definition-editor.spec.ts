import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ProjectDefinitionEditorComponent } from './project-definition-editor';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { PermissionService } from '../../core/permission.service';
import { DefinitionDetailDto, ProjectDefinitionDto } from '../../models/assistant-definition';

function definition(over: Partial<ProjectDefinitionDto>): ProjectDefinitionDto {
  return {
    key: 'ai-review-goal', displayName: 'Goal review', kind: 'REVIEW',
    taskType: 'REQUIREMENTS_REVIEW', scope: ['Goal'], contextProviders: ['entity'],
    contextBudgets: {}, instructions: 'Review it.',
    vocabulary: [{ type: 'AMBIGUOUS', description: 'unclear', category: 'quality' }],
    localOnly: false, source: 'PROJECT', version: 2, forkedFromVersion: 3, bundledVersion: 4,
    lockVersion: 5, inEffectFor: ['Goal'], enabled: true, ...over,
  };
}

const FORK = definition({});
const BUNDLED = definition({ source: 'BUNDLED', version: 4, forkedFromVersion: null,
  lockVersion: 0, instructions: 'The bundled instructions.' });
const PROJ_A = { kind: 'project', name: 'Proj A' };
const TO_LIST: Parameters<Router['navigate']> = [['/projects', 'Proj A', 'assistants'], { queryParams: { tab: 'definitions' }, state: { returning: true } }];
const flush = () => new Promise(r => setTimeout(r, 0));

describe('ProjectDefinitionEditorComponent (#264)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  async function render(key: string, canManage = true,
                        detail: DefinitionDetailDto = { definition: FORK, bundled: BUNDLED, revertsTo: BUNDLED },
                        organization = false, view: string | null = null) {
    service = {
      get: vi.fn().mockResolvedValue(detail),
      create: vi.fn().mockResolvedValue({ success: true, entity: definition({ key: 'house-style',
        displayName: 'House style' }) }),
      edit: vi.fn().mockResolvedValue({ success: true, entity: definition({ version: 3,
        lockVersion: 6, instructions: 'Changed.' }) }),
      fork: vi.fn().mockResolvedValue({ success: true, entity: FORK }),
      revert: vi.fn().mockResolvedValue({ success: true }),
      delete: vi.fn().mockResolvedValue({ success: true }),
    };
    const query = new BehaviorSubject(convertToParamMap(view ? { view } : {}));
    TestBed.configureTestingModule({
      imports: [ProjectDefinitionEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {
          paramMap: of(convertToParamMap({ name: organization ? 'Acme' : 'Proj A', key })),
          queryParamMap: query,
          snapshot: { data: organization ? { definitionScope: 'organization' } : {} } } },
        { provide: AssistantDefinitionsService, useValue: service },
        { provide: PermissionService, useValue: {
          loadForProject: vi.fn().mockResolvedValue(undefined),
          canEdit: (type: string) => canManage && type === 'AssistantDefinition',
        } },
        { provide: MessageService, useValue: { add: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ProjectDefinitionEditorComponent);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    return { fixture, comp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement,
      router, query };
  }

  it('opens a project copy in the form, says the bundled one is newer, and offers the comparison', async () => {
    const { el, comp } = await render('ai-review-goal');
    expect(service['get']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal');
    expect(comp.draft.instructions).toBe('Review it.');
    expect(el.querySelector('[data-testid="definition-newer"]')?.textContent).toContain('v4');
    expect(el.querySelector('[data-testid="definition-compare"]')?.textContent).toContain('Compare with bundled');
    expect(el.querySelector('[data-testid="definition-back"]')?.getAttribute('href')).toBe('/projects/Proj%20A/assistants?tab=definitions');
    expect(el.querySelector('[data-testid="definition-revert"]')?.textContent).toContain('Revert to bundled');
    expect(el.querySelector('[data-testid="definition-delete"]')).toBeNull();
  });

  describe('compared with what a revert brings back (#638)', () => {
    const ORG = definition({ source: 'ORGANIZATION', version: 6, instructions: 'Organization rules.' });
    const detail = { definition: FORK, bundled: BUNDLED, revertsTo: ORG };

    it('shows the layer that would apply, not the one the copy was made from', async () => {
      const { el } = await render('ai-review-goal', true, detail, false, 'compare');
      expect(el.querySelector('[data-testid="definition-form"]')).toBeNull();
      expect(el.querySelector('[data-testid="compare-target"]')?.textContent).toContain('Organization');
      expect(el.querySelector('[data-testid="definition-compare-note"]')?.textContent).toContain('A revert now brings organization v6 instead.');
      expect(el.querySelector('[data-testid="definition-revert"]')?.textContent).toContain('Revert to organization');
      expect(el.querySelector('[data-testid="definition-edit"]')?.textContent).toContain('Edit project copy');
    });

    it('keeps what was typed in the form, and says it is not compared', async () => {
      const { comp, el, fixture, query } = await render('ai-review-goal', true, detail);
      comp.draft.instructions = 'Half done.';
      query.next(convertToParamMap({ view: 'compare' }));
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="definition-compare-unsaved"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="compare-current"]')?.textContent).not.toContain('Half done.');
      query.next(convertToParamMap({}));
      fixture.detectChanges();
      expect(comp.draft.instructions).toBe('Half done.');
    });

    it('shows the form when there is nothing to compare with', async () => {
      const { el } = await render('ai-review-goal', true, { definition: BUNDLED, bundled: BUNDLED, revertsTo: null }, false, 'compare');
      expect(el.querySelector('[data-testid="definition-form"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="definition-compare"]')).toBeNull();
    });

    it('asks first, naming what is deleted and what applies after it', async () => {
      const { el, fixture } = await render('ai-review-goal', true, detail, false, 'compare');
      const asked = async () => {
        fixture.detectChanges();
        await flush();
        fixture.detectChanges();
        return document.querySelector<HTMLElement>('[role="alertdialog"]')!;
      };
      const press = (within: HTMLElement, label: string) =>
        [...within.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!.click();
      document.body.append(fixture.nativeElement);
      [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Revert'))!.focus();
      press(el, 'Revert to organization');
      let dialog = await asked();
      expect(dialog.textContent).toContain('Revert to organization v6?');
      expect(dialog.textContent).toContain("This deletes the project's copy (v2). The organization v6 definition then applies in Proj A.");
      press(dialog, 'Cancel');
      await flush();
      await flush();
      expect(service['revert']).not.toHaveBeenCalled();
      expect(document.activeElement?.textContent).toContain('Revert to organization');
      press(el, 'Revert to organization');
      dialog = await asked();
      press(dialog, 'Revert');
      await flush();
      await flush();
      expect(service['revert']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal', 5);
    });

    it('stays off, and says so, when one that is off is saved or reverted', async () => {
      const off = { ...FORK, enabled: false, inEffectFor: [] };
      const { comp, el, fixture } = await render('ai-review-goal', true, { definition: off, bundled: BUNDLED, revertsTo: { ...ORG, enabled: false } });
      service['edit'].mockResolvedValue({ success: true, entity: definition({ enabled: null }) });
      await comp.save();
      fixture.detectChanges();
      expect(el.textContent).toContain('Off in Proj A, so not in effect.');
      const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
      comp.askRevert();
      await flush();
      expect(confirm.mock.calls[0][0].message).toContain('takes its place, still switched off in Proj A.');
    });

    it('asks before deleting, with the name as text', async () => {
      const { comp, fixture } = await render('ai-review-goal', true,
        { definition: definition({ displayName: '<b>Ours</b>', bundledVersion: null, forkedFromVersion: null }), bundled: null, revertsTo: null });
      const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
      comp.askRemove();
      await flush();
      expect(confirm.mock.calls[0][0].header).toBe('Delete this definition?');
      expect(confirm.mock.calls[0][0].message).toContain('"&lt;b&gt;Ours&lt;/b&gt;" stops applying in Proj A.');
      confirm.mock.calls[0][0].accept!();
      await flush();
      expect(service['delete']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal', 5);
    });

    it('reverts nothing when what it would bring back has changed since it was shown', async () => {
      const { comp, el, fixture } = await render('ai-review-goal', true, detail, false, 'compare');
      service['get'].mockResolvedValue({ ...detail, revertsTo: { ...ORG, version: 7, instructions: 'Newer rules.' } });
      await comp.revert();
      fixture.detectChanges();
      expect(service['revert']).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toContain('it is organization v7 now');
      expect(el.querySelector('[data-testid="compare-target"]')?.textContent).toContain('Newer');
      await comp.revert();
      expect(service['revert']).toHaveBeenCalledTimes(1);

      service['get'].mockResolvedValue({ ...detail, revertsTo: null });
      await comp.revert();
      expect(comp.errorMessage()).toContain('nothing below this copy');
      service['get'].mockRejectedValue(new Error('down'));
      await comp.revert();
      expect(comp.errorMessage()).toContain('Nothing was changed');
      expect(service['revert']).toHaveBeenCalledTimes(1);
    });
  });

  it('lays the fields out in app-field rows and the finding types as code plus a wrapping description (#527)', async () => {
    const { el } = await render('ai-review-goal');
    const labels = Array.from(el.querySelectorAll('app-field .app-field-label'))
      .map(l => l.textContent?.trim());
    expect(labels).toEqual(['Name', 'Instructions']);
    const nameLabel = el.querySelector('app-field label.app-field-label') as HTMLLabelElement;
    expect(el.querySelector(`#${nameLabel.htmlFor}`)?.getAttribute('data-testid')).toBe('definition-name');
    const desc = el.querySelector('[data-testid="vocab-desc-0"]') as HTMLTextAreaElement;
    expect(desc.tagName).toBe('TEXTAREA');
    expect(desc.rows).toBe(2);
    expect(desc.value).toBe('unclear');
    expect(Array.from(el.querySelectorAll('fieldset legend')).map(l => l.textContent?.trim()))
      .toContain('Finding types');
  });

  it('has no axe violations (#527)', async () => {
    const { el } = await render('ai-review-goal');
    await expectNoAxeViolations(el);
  });

  it('saves an edit with the lock version it read', async () => {
    const { comp } = await render('ai-review-goal');
    comp.draft.instructions = 'Changed.';
    await comp.save();
    expect(service['edit']).toHaveBeenCalledWith(PROJ_A, 5,
      expect.objectContaining({ key: 'ai-review-goal', instructions: 'Changed.' }));
    expect(comp.current()?.lockVersion).toBe(6);
  });

  it('puts each refused rule on its field and the rest under the form', async () => {
    const { comp, fixture, el } = await render('ai-review-goal');
    service['edit'].mockResolvedValue({ success: false, error: 'Validation failed', violations: [
      { field: 'instructions', message: 'instructions are too long' },
      { field: 'executorBean', message: "can't name an executor bean" },
    ] });
    await comp.save();
    fixture.detectChanges();
    expect(comp.fieldErrors()['instructions']).toBe('instructions are too long');
    expect(el.querySelector('[data-testid="error-instructions"]')).not.toBeNull();
    expect(comp.otherErrors()).toEqual(["can't name an executor bean"]);
  });

  it('says when someone else changed it', async () => {
    const { comp } = await render('ai-review-goal');
    service['edit'].mockResolvedValue({ success: false, error: 'Conflict', violations: null,
      status: 409, code: 'STALE_VERSION' });
    await comp.save();
    expect(comp.errorMessage()).toContain('Someone else changed');
    // #482: another 409 (a key already taken) shows the server's message.
    service['edit'].mockResolvedValue({ success: false, error: 'The key is taken.',
      violations: null, status: 409, code: 'CONFLICT' });
    await comp.save();
    expect(comp.errorMessage()).toBe('The key is taken.');
    service['edit'].mockResolvedValue({ success: false, error: 'Boom', violations: [] });
    await comp.save();
    expect(comp.errorMessage()).toBe('Boom');
  });

  it('reverts a copy and deletes a project definition, then goes back to the list', async () => {
    const { comp, router } = await render('ai-review-goal');
    await comp.revert();
    expect(service['revert']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal', 5);
    await comp.remove();
    expect(service['delete']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal', 5);
    expect(router.navigate).toHaveBeenCalledWith(...TO_LIST);
    service['delete'].mockResolvedValue({ success: false, error: 'nope', violations: null });
    await comp.remove();
    expect(comp.errorMessage()).toBe('nope');
  });

  it('shows a bundled definition read-only with Customize', async () => {
    const { el, comp } = await render('ai-review-goal', true, { definition: BUNDLED, bundled: BUNDLED });
    expect(comp.readOnly()).toBe(true);
    expect(el.querySelector('[data-testid="definition-bundled-note"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="definition-save"]')).toBeNull();
    await comp.fork();
    expect(service['fork']).toHaveBeenCalledWith(PROJ_A, 'ai-review-goal');
    expect(service['get']).toHaveBeenCalledTimes(2);
  });

  it('creates a new policy and opens it', async () => {
    const { comp, router, el } = await render('new');
    expect(comp.isNew()).toBe(true);
    expect(el.querySelector('[data-testid="definition-key"]')).not.toBeNull();
    comp.draft.key = 'house-style';
    comp.draft.displayName = 'House style';
    comp.draft.instructions = 'Every goal names its owner.';
    comp.toggle(comp.draft.scope, 'Goal', true);
    comp.toggle(comp.draft.scope, 'Goal', true);
    comp.addVocabulary();
    comp.removeVocabulary(1);
    await comp.save();
    expect(service['create']).toHaveBeenCalledWith(PROJ_A, expect.objectContaining({
      kind: 'POLICY', key: 'house-style', scope: ['Goal'] }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'Proj A', 'definitions', 'house-style']);
  });

  it('switches the choices when the kind changes', async () => {
    const { comp } = await render('new');
    comp.draft.kind = 'CORPUS';
    comp.kindChanged();
    expect(comp.scopeOptions()).toEqual(['PROJECT', 'GOAL', 'USE_CASE']);
    expect(comp.providerOptions()).toEqual(['corpus-index', 'corpus-candidates']);
    expect(comp.draft.contextProviders).toEqual(['corpus-index', 'corpus-candidates']);
    comp.toggle(comp.draft.contextProviders, 'corpus-index', false);
    expect(comp.draft.contextProviders).toEqual(['corpus-candidates']);
  });

  it('has unsaved changes only after an edit, and not once saved (dirtyCheckGuard)', async () => {
    const { comp } = await render('ai-review-goal');
    expect(comp.hasUnsavedChanges()).toBe(false);
    comp.draft.instructions = 'Changed.';
    expect(comp.hasUnsavedChanges()).toBe(true);
    await comp.save();
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('never has unsaved changes on a read-only bundled definition', async () => {
    const { comp } = await render('ai-review-goal', true, { definition: BUNDLED, bundled: BUNDLED });
    comp.draft.instructions = 'x';
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('is denied without AssistantDefinition[Edit]', async () => {
    const { el } = await render('ai-review-goal', false);
    expect(el.querySelector('[data-testid="definition-forbidden"]')).not.toBeNull();
    expect(service['get']).not.toHaveBeenCalled();
  });

  it('shows a retryable error when the definition fails to load', async () => {
    const { comp } = await render('ai-review-goal');
    service['get'].mockRejectedValue(new Error('down'));
    await comp.load();
    expect(comp.loadFailed()).toBe(true);
  });

  describe('#370 organizations', () => {
    const ORG = definition({ source: 'ORGANIZATION', version: 2, forkedFromVersion: 4,
      forkedFromSource: 'BUNDLED', lockVersion: 3, instructions: 'Organization rules.' });

    it('edits an organization\'s copy beside the bundled baseline, with no project permission', async () => {
      const { el, comp, router } = await render('ai-review-goal', false, { definition: ORG, bundled: BUNDLED,
        revertsTo: BUNDLED }, true);
      expect(service['get']).toHaveBeenCalledWith({ kind: 'organization', name: 'Acme' }, 'ai-review-goal');
      expect(comp.readOnly()).toBe(false);
      expect(comp.revertLabel()).toBe('Revert to bundled');
      await comp.revert();
      expect(service['revert']).toHaveBeenCalledWith({ kind: 'organization', name: 'Acme' },
        'ai-review-goal', 3);
      expect(router.navigate).toHaveBeenCalledWith(['/organizations', 'Acme', 'definitions'],
        { queryParams: {}, state: { returning: true } });
    });

    it('in a project, the organization\'s definition is read-only to customize, and a copy of it reverts to it', async () => {
      const seen = definition({ source: 'ORGANIZATION', organizationVersion: 2, lockVersion: 0 });
      let rendered = await render('ai-review-goal', true, { definition: seen, bundled: BUNDLED });
      expect(rendered.comp.readOnly()).toBe(true);
      expect(rendered.el.querySelector('[data-testid="definition-bundled-note"]')?.textContent)
        .toContain('the organization\'s');
      TestBed.resetTestingModule();

      const copy = definition({ source: 'PROJECT', forkedFromVersion: 2, forkedFromSource: 'ORGANIZATION',
        organizationVersion: 3, lockVersion: 8 });
      const organization = definition({ source: 'ORGANIZATION', version: 3, instructions: 'Org baseline.' });
      rendered = await render('ai-review-goal', true, { definition: copy, bundled: organization, revertsTo: organization });
      expect(rendered.comp.revertLabel()).toBe('Revert to organization');
      expect(rendered.el.querySelector('[data-testid="definition-newer"]')?.textContent)
        .toContain('Organization v3 available');
    });
  });
});
