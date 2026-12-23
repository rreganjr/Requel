import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { MessageService } from '@openng/optimus-ui/api';
import { ProjectEditorComponent } from './project-editor';
import { ProjectService } from '../../core/project.service';
import { UserService } from '../../core/user.service';
import { CommandService } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { TagService } from '../../core/tag.service';
import { DocumentImportService } from '../../core/document-import.service';
import { DomainService } from '../../core/domain.service';

const MOCK_PROJECT = {
  id: 42, version: 1, name: 'Existing Project', description: 'Desc',
  organizationName: 'Acme', createdBy: null, status: null,
  stakeholderCount: 0, goalCount: 0, storyCount: 0, actorCount: 0,
  scenarioCount: 0, stepCount: 0, useCaseCount: 0, glossaryTermCount: 0, reportGeneratorCount: 0, dictionaryWordCount: 0
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ProjectEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let projectServiceMock: {
    getProject: ReturnType<typeof vi.fn>;
    getExportUrl: ReturnType<typeof vi.fn>;
    downloadProjectXml: ReturnType<typeof vi.fn>;
  };
  let userServiceMock: { listOrganizations: ReturnType<typeof vi.fn> };
  let commandServiceMock: { execute: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  let importServiceMock: { serverAvailability: ReturnType<typeof vi.fn>; startIdea: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn> };
  let domainServiceMock: { list: ReturnType<typeof vi.fn>; add: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ProjectEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'new' }));

    projectServiceMock = {
      getProject: vi.fn().mockResolvedValue(MOCK_PROJECT),
      getExportUrl: vi.fn().mockReturnValue('/api/export/test'),
      downloadProjectXml: vi.fn().mockResolvedValue(new Blob(['<project/>'], { type: 'application/xml' }))
    };
    userServiceMock = { listOrganizations: vi.fn().mockResolvedValue([{ id: 1, name: 'Acme' }]) };
    commandServiceMock = {
      execute: vi.fn().mockResolvedValue({ success: true, entity: MOCK_PROJECT })
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true)
    };
    importServiceMock = {
      serverAvailability: vi.fn().mockResolvedValue({ available: false, reason: 'AI is off' }),
      startIdea: vi.fn().mockResolvedValue({ success: true, entity: { id: 21 } }),
      list: vi.fn().mockResolvedValue([]),
    };

    domainServiceMock = {
      list: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue({ success: true, entity: { outcome: 'ADDED' } }),
    };
    TestBed.configureTestingModule({
      imports: [ProjectEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: ProjectService, useValue: projectServiceMock },
        { provide: UserService, useValue: userServiceMock },
        { provide: CommandService, useValue: commandServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: TagService, useValue: {
            getTagsOnEntity: vi.fn().mockResolvedValue([]),
            getTagsForProject: vi.fn().mockResolvedValue([]),
            getCategories: vi.fn().mockResolvedValue([]),
            getTypedCategories: vi.fn().mockResolvedValue([])
          } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: DocumentImportService, useValue: importServiceMock },
        { provide: DomainService, useValue: domainServiceMock }
      ]
    });
    fixture = TestBed.createComponent(ProjectEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
  });

  it('isNew() is true when name param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
  });

  it('isNew() is false and originalName() set when existing project loaded', async () => {
    paramMap$.next(convertToParamMap({ name: 'Existing Project' }));
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(false);
    expect(comp.originalName()).toBe('Existing Project');
  });

  it('calls projectService.getProject with the project name from route', async () => {
    paramMap$.next(convertToParamMap({ name: 'Existing Project' }));
    fixture.detectChanges();
    await flush();
    expect(projectServiceMock.getProject).toHaveBeenCalledWith('Existing Project');
  });

  it('onSave calls commandService.execute("EditProject") with name', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.controls.name.setValue('My New Project');
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditProject', expect.objectContaining({
      name: 'My New Project'
    }));
  });

  // #316: the server reads null as "leave it as it is", so clearing sends ''.
  it('onSave sends an empty description and organizationName to clear them', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.controls.name.setValue('My New Project');
    comp.detailsForm.controls.description.setValue('');
    comp.detailsForm.controls.organization.setValue(null);
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(commandServiceMock.execute).toHaveBeenCalledWith('EditProject', expect.objectContaining({
      description: '',
      organizationId: null,
      organizationName: ''
    }));
  });

  // #345: EditProjectInput no longer has an id; the server never read it.
  it('onSave does not send an id', async () => {
    fixture.detectChanges();
    await flush();
    comp.detailsForm.controls.name.setValue('My New Project');
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    const input = commandServiceMock.execute.mock.calls.find((c: unknown[]) => c[0] === 'EditProject')?.[1];
    expect(input).toBeDefined();
    expect(input).not.toHaveProperty('id');
  });

  // #173: create is a wizard. Project is the one editor whose second step needs no version
  // handling - AssignTag mutates the Tag, not the project - so the contract to pin here is that
  // step 1 captures the id WITHOUT navigating. The old code routed away on save, which both hid
  // Tags and destroyed the wizard, since the route param is the project's identity.
  describe('create wizard (#173)', () => {
    it('step 1 captures the project without navigating away', async () => {
      fixture.detectChanges();
      await flush();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      navigate.mockClear();

      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { id: 9, version: 1, name: 'My New Project', description: null, organizationName: null }
      });
      comp.detailsForm.controls.name.setValue('My New Project');

      const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      expect(request.complete).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      // Tags can only render once the project exists.
      expect(comp.tagEntityId()).toBe(9);
      expect(comp.originalName()).toBe('My New Project');
    });

    it('the Tags step just advances - it issues no command of its own', async () => {
      fixture.detectChanges();
      await flush();
      commandServiceMock.execute.mockClear();

      const request = { step: { key: 'tags' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      expect(request.complete).toHaveBeenCalled();
      expect(commandServiceMock.execute).not.toHaveBeenCalled();
    });

    it('Done navigates to the created project', async () => {
      fixture.detectChanges();
      await flush();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { id: 9, version: 1, name: 'My New Project', description: null, organizationName: null }
      });
      comp.detailsForm.controls.name.setValue('My New Project');
      const request = { step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);

      navigate.mockClear();
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'My New Project']);
    });
  });

  describe('create wizard: domains (#516)', () => {
    const domains = [
      { key: 'web-app', name: 'Web application', description: 'A site or app in a browser', version: 1,
        entityCount: 9, questionCount: 3, hidden: false },
      { key: 'mobile', name: 'Mobile app', description: null, version: 2, entityCount: 4,
        questionCount: 1, hidden: false },
      { key: 'old', name: 'Retired', description: null, version: 1, entityCount: 1, questionCount: 0,
        hidden: true },
    ];

    async function created(): Promise<void> {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { id: 9, version: 1, name: 'Shop', description: null, organizationName: null }
      });
      comp.detailsForm.controls.name.setValue('Shop');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit({ step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() } as any);
    }

    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    it('offers no Domains step when no domain is loaded', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(domainServiceMock.list).toHaveBeenCalled();
      expect(comp.domainChoices()).toEqual([]);
      expect(text()).not.toContain('Start from a kind of project');
    });

    it('offers the loaded domains, leaving hidden ones out', async () => {
      domainServiceMock.list.mockResolvedValue(domains);
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(comp.domainChoices().map(d => d.key)).toEqual(['web-app', 'mobile']);
      expect(text()).toContain('Domains');
    });

    it('adds each checked domain to the new project, in the list order', async () => {
      domainServiceMock.list.mockResolvedValue(domains);
      await created();
      comp.toggleDomain('mobile', true);
      comp.toggleDomain('web-app', true);
      comp.toggleDomain('mobile', false);
      comp.toggleDomain('mobile', true);
      const request = { step: { key: 'domains' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(domainServiceMock.add.mock.calls).toEqual([['Shop', 'web-app'], ['Shop', 'mobile']]);
      expect(request.complete).toHaveBeenCalled();
    });

    it('nothing checked adds nothing', async () => {
      domainServiceMock.list.mockResolvedValue(domains);
      await created();
      const request = { step: { key: 'domains' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(domainServiceMock.add).not.toHaveBeenCalled();
      expect(request.complete).toHaveBeenCalled();
    });

    it('reports a domain that was not added and still adds the others', async () => {
      domainServiceMock.list.mockResolvedValue(domains);
      domainServiceMock.add.mockImplementation(async (_: string, key: string) => key === 'web-app'
        ? { success: false, entity: null, error: 'Requires stakeholder permission: Goal[Edit]' }
        : { success: true, entity: { outcome: 'ADDED' } });
      await created();
      comp.toggleDomain('web-app', true);
      comp.toggleDomain('mobile', true);
      const request = { step: { key: 'domains' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(domainServiceMock.add).toHaveBeenCalledTimes(2);
      expect(request.fail).toHaveBeenCalledWith(expect.stringContaining('web-app: Requires stakeholder permission'));
      expect(request.complete).not.toHaveBeenCalled();
    });
  });

  describe('create wizard: start from an idea (#511)', () => {
    async function created(): Promise<ReturnType<typeof vi.spyOn>> {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      commandServiceMock.execute.mockResolvedValue({
        success: true,
        entity: { id: 9, version: 1, name: 'Tool library', description: null, organizationName: null }
      });
      comp.detailsForm.controls.name.setValue('Tool library');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit({ step: { key: 'details' }, complete: vi.fn(), fail: vi.fn() } as any);
      navigate.mockClear();
      return navigate;
    }

    const ideaStep = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    it('offers the step only when the server can draft from an idea', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(importServiceMock.serverAvailability).toHaveBeenCalledWith('PROPOSE');
      expect(comp.ideaAvailable()).toBe(false);
      expect(ideaStep()).not.toContain('Start from an idea');

      importServiceMock.serverAvailability.mockResolvedValue({ available: true, reason: null });
      paramMap$.next(convertToParamMap({ name: 'new' }));
      await flush();
      fixture.detectChanges();
      expect(comp.ideaAvailable()).toBe(true);
      expect(ideaStep()).toContain('Start from an idea');
    });

    it('hides the step when availability cannot be read', async () => {
      importServiceMock.serverAvailability.mockRejectedValue(new Error('offline'));
      fixture.detectChanges();
      await flush();
      expect(comp.ideaAvailable()).toBe(false);
    });

    it('an empty idea just finishes, to the project', async () => {
      const navigate = await created();
      const request = { step: { key: 'idea' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(request.complete).toHaveBeenCalled();
      expect(importServiceMock.startIdea).not.toHaveBeenCalled();
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library']);
    });

    it('drafts from the idea in the new project and opens the review', async () => {
      const navigate = await created();
      comp.ideaControl.setValue('  A neighborhood tool library.  ');
      const request = { step: { key: 'idea' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(importServiceMock.startIdea).toHaveBeenCalledWith('Tool library', 'Tool library',
        'A neighborhood tool library.');
      expect(request.complete).toHaveBeenCalled();
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports', 21]);
    });

    it('#609: Done while the draft is still starting waits for it, then opens the review', async () => {
      let release!: (v: unknown) => void;
      importServiceMock.startIdea.mockReturnValue(new Promise(r => { release = r; }));
      const navigate = await created();
      comp.ideaControl.setValue('A neighborhood tool library.');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const committing = comp.onStepCommit({ step: { key: 'idea' }, complete: vi.fn(), fail: vi.fn() } as any);
      const finishing = comp.onWizardFinished();
      await flush();
      expect(navigate).not.toHaveBeenCalledWith(['/projects', 'Tool library']);
      release({ success: true, entity: { id: 21 } });
      await committing;
      await finishing;
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports', 21]);
    });

    it('#609: with no outcome recorded, Done finds the project\'s idea draft', async () => {
      importServiceMock.list.mockResolvedValue([{ id: 33, mode: 'PROPOSE' }]);
      const navigate = await created();
      comp.ideaControl.setValue('An idea');
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports', 33]);
    });

    it('a refused draft still finishes, handing the idea and the reason to the import page', async () => {
      importServiceMock.startIdea.mockResolvedValue({ success: false, entity: null,
        error: "This project doesn't allow sending its text to an external AI provider." });
      const navigate = await created();
      comp.ideaControl.setValue('A neighborhood tool library.');
      const request = { step: { key: 'idea' }, complete: vi.fn(), fail: vi.fn() };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit(request as any);
      expect(request.complete).toHaveBeenCalled();
      expect(request.fail).not.toHaveBeenCalled();
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports'], {
        queryParams: { mode: 'idea' },
        state: { idea: 'A neighborhood tool library.', error: expect.stringContaining('external AI provider') },
      });
    });

    it('a draft that throws is handed over the same way', async () => {
      importServiceMock.startIdea.mockRejectedValue(new Error('offline'));
      const navigate = await created();
      comp.ideaControl.setValue('An idea');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await comp.onStepCommit({ step: { key: 'idea' }, complete: vi.fn(), fail: vi.fn() } as any);
      await comp.onWizardFinished();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports'], {
        queryParams: { mode: 'idea' }, state: { idea: 'An idea', error: 'The draft could not start.' },
      });
    });
  });

  it('onSave sets errorMessage when command returns error', async () => {
    commandServiceMock.execute.mockResolvedValue({ success: false, error: 'Duplicate name' });
    comp.detailsForm.controls.name.setValue('Taken');
    comp.detailsForm.markAsDirty();
    await comp.onSave();
    expect(comp.errorMessage()).toBe('Duplicate name');
    expect(comp.saving()).toBe(false);
  });
});
