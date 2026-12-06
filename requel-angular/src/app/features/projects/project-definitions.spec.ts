import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ProjectDefinitionsComponent } from './project-definitions';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectDefinitionDto } from '../../models/assistant-definition';

function definition(over: Partial<ProjectDefinitionDto>): ProjectDefinitionDto {
  return {
    key: 'ai-review-goal', displayName: 'Goal review', kind: 'REVIEW',
    taskType: 'REQUIREMENTS_REVIEW', scope: ['Goal'], contextProviders: ['entity'],
    contextBudgets: {}, instructions: 'Review it.', vocabulary: [], localOnly: false,
    source: 'BUNDLED', version: 3, forkedFromVersion: null, bundledVersion: 3, lockVersion: 0,
    inEffectFor: ['Goal'], enabled: true, ...over,
  };
}

const BUNDLED = definition({});
const FORK = definition({ key: 'ai-review-story', displayName: 'Our story review',
  source: 'PROJECT', version: 2, forkedFromVersion: 1, bundledVersion: 2, lockVersion: 4,
  inEffectFor: ['Story'] });
const OWN = definition({ key: 'house-style', displayName: 'House style', kind: 'POLICY',
  taskType: 'POLICY_REVIEW', scope: [], source: 'PROJECT', version: 1, bundledVersion: null,
  lockVersion: 1, inEffectFor: ['Goal', 'Story'], enabled: false });
const flush = () => new Promise(r => setTimeout(r, 0));

describe('ProjectDefinitionsComponent (#264)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let messages: { add: ReturnType<typeof vi.fn> };

  async function render(canManage: boolean, organization = false,
                        definitions: ProjectDefinitionDto[] = [BUNDLED, FORK, OWN]) {
    service = {
      list: vi.fn().mockResolvedValue(definitions),
      fork: vi.fn().mockResolvedValue({ success: true, entity: FORK }),
      revert: vi.fn().mockResolvedValue({ success: true }),
      delete: vi.fn().mockResolvedValue({ success: true }),
    };
    messages = { add: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ProjectDefinitionsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {
          paramMap: of(convertToParamMap({ name: organization ? 'Acme' : 'Proj A' })),
          snapshot: { data: organization ? { definitionScope: 'organization' } : {} },
        } },
        { provide: AssistantDefinitionsService, useValue: service },
        { provide: PermissionService, useValue: {
          loadForProject: vi.fn().mockResolvedValue(undefined),
          canEdit: (type: string) => canManage && type === 'AssistantDefinition',
        } },
        { provide: MessageService, useValue: messages },
      ],
    });
    const fixture = TestBed.createComponent(ProjectDefinitionsComponent);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    return { fixture, comp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement,
      router };
  }

  it('lists the definitions by kind with where each came from', async () => {
    const { el, comp } = await render(true);
    expect(service['list']).toHaveBeenCalledWith('Proj A');
    expect(comp.groups().map(g => g.label)).toEqual(['AI review', 'Policies']);
    expect(el.querySelector('[data-testid="definition-source-ai-review-goal"]')?.textContent)
      .toContain('Bundled');
    expect(el.querySelector('[data-testid="definition-source-ai-review-story"]')?.textContent)
      .toContain('Customized');
    expect(el.querySelector('[data-testid="definition-source-house-style"]')?.textContent)
      .toContain('off');
    expect(el.querySelector('[data-testid="definition-newer-ai-review-story"]')?.textContent)
      .toContain('Bundled v2 is newer');
    expect(el.querySelector('[data-testid="definition-newer-ai-review-goal"]')).toBeNull();
    expect(el.querySelector('[data-testid="definitions-risk"]')?.textContent).toContain('misleading');
  });

  it('says a definition that is off is not in effect (#486)', async () => {
    const { el } = await render(true);
    const covers = (key: string) => el.querySelector(`[data-testid="definition-${key}"] .covers`)
      ?.textContent?.trim();
    expect(covers('house-style')).toBe('Off: not in effect');
    expect(covers('ai-review-goal')).toBe('In effect for Goal');
  });

  it('offers customize, revert or delete according to the source', async () => {
    const { el } = await render(true);
    expect(el.querySelector('[data-testid="definition-fork-ai-review-goal"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="definition-revert-ai-review-story"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="definition-delete-house-style"]')).not.toBeNull();
  });

  it('customizing copies the bundled definition and opens the copy', async () => {
    const { comp, router } = await render(true);
    await comp.fork(BUNDLED);
    expect(service['fork']).toHaveBeenCalledWith('Proj A', 'ai-review-goal');
    expect(router.navigate).toHaveBeenCalledWith(
      ['/projects', 'Proj A', 'definitions', 'ai-review-goal']);
  });

  it('reverts and deletes with the lock version it read, then reloads', async () => {
    const { comp } = await render(true);
    await comp.revert(FORK);
    await comp.remove(OWN);
    expect(service['revert']).toHaveBeenCalledWith('Proj A', 'ai-review-story', 4);
    expect(service['delete']).toHaveBeenCalledWith('Proj A', 'house-style', 1);
    expect(service['list']).toHaveBeenCalledTimes(3);
    expect(messages.add).toHaveBeenCalledTimes(2);
  });

  it('says when someone else changed a definition', async () => {
    const { comp } = await render(true);
    service['revert'].mockResolvedValue({ success: false, error: 'Conflict', status: 409,
      code: 'STALE_VERSION' });
    await comp.revert(FORK);
    expect(comp.errorMessage()).toContain('Someone else changed');
    service['delete'].mockResolvedValue({ success: false, error: 'nope' });
    await comp.remove(OWN);
    expect(comp.errorMessage()).toBe('nope');
  });

  it('goes to a new definition', async () => {
    const { comp, router } = await render(true);
    comp.create();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'Proj A', 'definitions', 'new']);
  });

  it('shows a retryable error when the list fails', async () => {
    const { comp } = await render(true);
    service['list'].mockRejectedValue(new Error('down'));
    await comp.load();
    expect(comp.loadFailed()).toBe(true);
    expect(comp.errorMessage()).toBe('Failed to load the AI definitions.');
    service['list'].mockResolvedValue([]);
    await comp.load();
    expect(comp.loadFailed()).toBe(false);
  });

  it('is denied without AssistantDefinition[Edit]', async () => {
    const { el } = await render(false);
    expect(el.querySelector('[data-testid="definitions-forbidden"]')).not.toBeNull();
    expect(service['list']).not.toHaveBeenCalled();
  });

  describe('#370 organizations', () => {
    const ORG_OWN = definition({ key: 'org-style', displayName: 'Org style', kind: 'POLICY',
      taskType: 'POLICY_REVIEW', scope: [], source: 'ORGANIZATION', bundledVersion: null,
      organizationVersion: 1, version: 1, lockVersion: 2 });
    const ORG_FORK = definition({ source: 'ORGANIZATION', version: 2, forkedFromVersion: 3,
      forkedFromSource: 'BUNDLED', lockVersion: 5 });

    it('an organization\'s page lists and writes its definitions without a project permission', async () => {
      const { el, comp, router } = await render(false, true, [ORG_FORK, ORG_OWN]);
      expect(service['list']).toHaveBeenCalledWith({ kind: 'organization', name: 'Acme' });
      expect(el.querySelector('[data-testid="definitions-organization"]')?.textContent).toContain('Acme');
      expect(el.querySelector('[data-testid="definition-source-org-style"]')?.textContent)
        .toContain('This organization\'s');
      expect(el.querySelector('[data-testid="definition-revert-ai-review-goal"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="definition-delete-org-style"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="definition-link-org-style"]')?.getAttribute('href'))
        .toBe('/organizations/Acme/definitions/org-style');

      await comp.revert(ORG_FORK);
      expect(service['revert']).toHaveBeenCalledWith({ kind: 'organization', name: 'Acme' },
        'ai-review-goal', 5);
      comp.create();
      expect(router.navigate).toHaveBeenCalledWith(['/organizations', 'Acme', 'definitions', 'new']);
    });

    it('a project sees its organization\'s definitions as Organization, to customize', async () => {
      const seen = definition({ key: 'org-style', displayName: 'Org style', source: 'ORGANIZATION',
        bundledVersion: null, organizationVersion: 1 });
      const fork = definition({ key: 'ai-review-story', displayName: 'Story', source: 'PROJECT',
        forkedFromVersion: 1, forkedFromSource: 'ORGANIZATION', organizationVersion: 2,
        bundledVersion: 3, lockVersion: 7 });
      const { el, comp } = await render(true, false, [seen, fork]);
      expect(el.querySelector('[data-testid="definition-source-org-style"]')?.textContent)
        .toContain('Organization');
      expect(el.querySelector('[data-testid="definition-fork-org-style"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="definition-newer-ai-review-story"]')?.textContent)
        .toContain('Organization v2 is newer');
      await comp.revert(fork);
      expect(messages.add).toHaveBeenCalledWith(expect.objectContaining({
        summary: 'Reverted "Story" to the organization\'s definition' }));
    });
  });
});
