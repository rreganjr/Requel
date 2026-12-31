import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NewProjectComponent } from './new-project';
import { AuthService } from '../../core/auth.service';
import { CommandService } from '../../core/command.service';
import { DocumentImportService } from '../../core/document-import.service';
import { DomainService } from '../../core/domain.service';
import { versionChanged, webDomain } from '../domains/testing/domains';
import { ProjectService } from '../../core/project.service';
import { TagService } from '../../core/tag.service';
import { UserService } from '../../core/user.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

const ON = { available: true, reason: null, maxUploadBytes: 10_485_760, maxTextChars: 1000,
  mediaTypes: ['text/plain', 'text/markdown'] };
const OFF = { available: false, reason: 'AI is off on this server.', maxUploadBytes: 0, maxTextChars: 0, mediaTypes: [] };
const WEB_VERSION = 1;
const DOMAINS = [
  { key: 'web-app', name: 'Web Application', description: 'Common web requirements.', version: WEB_VERSION, entityCount: 9,
    questionCount: 3, hidden: false, starterItemCount: 3, initialQuestionCount: 2 },
  { key: 'mobile', name: 'Mobile app', description: null, version: 2, entityCount: 4, questionCount: 1, hidden: false },
  { key: 'old', name: 'Retired', description: null, version: 1, entityCount: 1, questionCount: 0, hidden: true },
];
const NO_ANSWER = { success: false, entity: null, error: 'Network error', violations: null, status: 0 };
const project = (name: string, extra: object = {}) => ({ id: 9, version: 1, name, description: '', goalCount: 0,
  storyCount: 0, actorCount: 0, useCaseCount: 0, glossaryTermCount: 0, ...extra });

describe('NewProjectComponent (#619)', () => {
  let fixture: ComponentFixture<NewProjectComponent>;
  let comp: NewProjectComponent;
  let el: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;
  const commands = { execute: vi.fn() };
  const imports = { serverAvailability: vi.fn(), startIdea: vi.fn(), startFile: vi.fn(), list: vi.fn() };
  const domains = { list: vi.fn(), get: vi.fn(), add: vi.fn() };
  const tags = { getTagsForProject: vi.fn(), getTypedCategories: vi.fn(), editTag: vi.fn(), assignTag: vi.fn() };
  const projects = { getProject: vi.fn() };

  beforeEach(() => {
    for (const mock of [commands, imports, domains, tags, projects]) Object.values(mock).forEach(f => f.mockReset());
    commands.execute.mockImplementation(async (_: string, input: { name: string }) =>
      ({ success: true, entity: project(input.name) }));
    imports.serverAvailability.mockResolvedValue(ON);
    imports.startIdea.mockResolvedValue({ success: true, entity: { id: 21 } });
    imports.startFile.mockResolvedValue({ success: true, entity: { id: 22 } });
    imports.list.mockResolvedValue([]);
    domains.list.mockResolvedValue(DOMAINS);
    domains.get.mockImplementation(async (key: string) => webDomain({ key, version: WEB_VERSION }));
    domains.add.mockResolvedValue({ success: true, entity: { outcome: 'ADDED' } });
    tags.getTagsForProject.mockResolvedValue([]);
    tags.getTypedCategories.mockResolvedValue([]);
    tags.editTag.mockImplementation(async (_: string, category: string | null, value: string) =>
      ({ success: true, entity: { id: value.length, category, value } }));
    tags.assignTag.mockResolvedValue({ success: true, entity: {} });
    TestBed.configureTestingModule({
      imports: [NewProjectComponent],
      providers: [
        provideRouter([]),
        { provide: CommandService, useValue: commands },
        { provide: AuthService, useValue: { user: () => ({ username: 'ron' }) } },
        { provide: DocumentImportService, useValue: imports },
        { provide: DomainService, useValue: domains },
        { provide: TagService, useValue: tags },
        { provide: ProjectService, useValue: projects },
        { provide: UserService, useValue: { listOrganizations: vi.fn().mockResolvedValue([{ id: 1, name: 'Acme' }]) } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => fixture.destroy());

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await flush();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(): Promise<void> {
    fixture = TestBed.createComponent(NewProjectComponent);
    comp = fixture.componentInstance;
    el = fixture.nativeElement;
    await settle();
  }

  const find = (testid: string) => el.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const button = (testid: string) => find(testid)?.querySelector('button') ?? null;
  const steps = () => [...el.querySelectorAll('[data-testid^="wizard-step-"]')]
    .map(b => b.getAttribute('data-testid')!.replace('wizard-step-', ''));
  const active = () => el.querySelector('[data-testid^="wizard-panel-"]')?.getAttribute('data-testid')
    ?.replace('wizard-panel-', '') ?? null;
  const error = () => find('wizard-error')?.textContent?.trim() ?? null;
  const next = async () => { button('wizard-continue')!.click(); await settle(); };
  const back = async () => { button('wizard-back')!.click(); await settle(); };
  const choose = async (start: 'empty' | 'source' | 'domain') => { find(`project-start-${start}`)!.click(); await settle(); };
  const writes = () => commands.execute.mock.calls.length + imports.startIdea.mock.calls.length
    + imports.startFile.mock.calls.length + domains.add.mock.calls.length + tags.editTag.mock.calls.length
    + tags.assignTag.mock.calls.length;
  async function typeIdea(text: string): Promise<void> { comp.idea.set(text); await settle(); }
  async function toTags(name?: string): Promise<void> {
    while (active() !== 'tags') {
      if (active() === 'details' && name) { comp.detailsForm.controls.name.setValue(name); await settle(); }
      const before = active();
      await next();
      if (active() === before) throw new Error(`stuck on ${before}: ${error()}`);
    }
  }

  describe('the steps', () => {
    it('an empty project goes from Starting point to details to tags, and the last button creates it', async () => {
      await open();
      expect(steps()).toEqual(['start', 'details', 'tags']);
      expect(active()).toBe('start');
      await toTags('Tool library');
      expect(button('wizard-continue')!.textContent).toContain('Create project');
      expect(writes()).toBe(0);
      await next();
      expect(commands.execute).toHaveBeenCalledExactlyOnceWith('EditProject', { version: null, projectName: null,
        name: 'Tool library', description: '', organizationId: null, organizationName: '' });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'Tool library']);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('a domain is chosen on the first step, one of the ones shown, and added after the create', async () => {
      await open();
      await choose('domain');
      expect(comp.domains().map(d => d.key)).toEqual(['web-app', 'mobile']);
      await next();
      expect(active()).toBe('start');
      expect(error()).toBe('Choose a domain.');
      comp.useDomain('mobile', 2);
      await toTags('Shop');
      expect(button('wizard-continue')!.textContent).toContain('Create project with domain');
      expect(find('project-summary')!.textContent).toContain('Shop · Mobile app, version 2');
      await next();
      expect(domains.add).toHaveBeenCalledExactlyOnceWith('Shop', 'mobile', 2);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Shop']);
    });

    it('an idea adds the Source step, and its draft opens for review', async () => {
      await open();
      await choose('source');
      expect(steps()).toEqual(['start', 'source', 'details', 'tags']);
      await next();
      await typeIdea('Tool library\n\nNeighbors need to find a tool.');
      await toTags();
      expect(button('wizard-continue')!.textContent).toContain('Create project & draft');
      expect(writes()).toBe(0);
      await next();
      expect(imports.startIdea).toHaveBeenCalledExactlyOnceWith('Tool library', 'Tool library',
        'Tool library\n\nNeighbors need to find a tool.');
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/projects', 'Tool library', 'imports', 21]);
    });

    it('a document is only sent by the last button, titled by its name without the extension', async () => {
      await open();
      await choose('source');
      await next();
      comp.setSource('document');
      const file = new File(['text'], 'Borrowing policy.md');
      comp.setFile(file);
      await toTags('Library');
      expect(imports.startFile).not.toHaveBeenCalled();
      expect(button('wizard-continue')!.textContent).toContain('Create project & extract');
      await next();
      expect(imports.startFile).toHaveBeenCalledExactlyOnceWith('Library', file, 'Borrowing policy');
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Library', 'imports', 22]);
    });

    it('Back keeps everything entered, and Cancel leaves without writing', async () => {
      await open();
      await choose('source');
      await next();
      await typeIdea('Tool library');
      await next();
      comp.detailsForm.controls.name.setValue('Another name');
      await back();
      expect(active()).toBe('source');
      expect(comp.idea()).toBe('Tool library');
      await back();
      expect(comp.start()).toBe('source');
      expect(button('wizard-back')).toBeNull();
      button('wizard-cancel')!.click();
      expect(navigate).toHaveBeenCalledWith(['/projects']);
      expect(writes()).toBe(0);
      expect(comp.detailsForm.controls.name.value).toBe('Another name');
    });

    it('asks before leaving once anything is entered, tags included', async () => {
      await open();
      expect(comp.hasUnsavedChanges()).toBe(false);
      comp.tags.set([{ category: null, value: 'pilot' }]);
      expect(comp.hasUnsavedChanges()).toBe(true);
      comp.tags.set([]);
      await choose('domain');
      expect(comp.hasUnsavedChanges()).toBe(true);
    });
  });

  describe('the source', () => {
    async function onSource(): Promise<void> { await open(); await choose('source'); await next(); }

    it('refuses an empty idea, one over the limit, no file, and a file the server would refuse', async () => {
      await onSource();
      await next();
      expect(error()).toBe('Describe your idea first.');
      await typeIdea('x'.repeat(1001));
      await next();
      expect(error()).toContain('The limit is 1000');
      comp.setSource('document');
      await settle();
      await next();
      expect(error()).toBe('Choose a file first.');
      comp.setFile(new File(['x'], 'deck.pptx'));
      await next();
      expect(error()).toContain("can't read this type of file");
      expect(active()).toBe('source');
    });

    it('fills in the details, and a changed source updates only what the user left alone', async () => {
      await onSource();
      await typeIdea('Tool library\nNeighbors borrow tools.');
      await next();
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'Tool library', description: 'Neighbors borrow tools.' });
      expect(find('project-filled-from')!.textContent).toContain('Filled in from your idea');
      comp.detailsForm.controls.name.setValue('The shed');
      await back();
      await typeIdea('Seed library\nNeighbors swap seeds.');
      await next();
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'The shed', description: 'Neighbors swap seeds.' });
      await back();
      await back();
      await choose('empty');
      await next();
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'The shed', description: '' });
    });

    it('follows a changed source when the step is left from the row of steps, not only by its button', async () => {
      await onSource();
      await typeIdea('Tool library\nNeighbors borrow tools.');
      await next();
      await back();
      await typeIdea('Seed library\nNeighbors swap seeds.');
      find('wizard-step-details')!.click();
      await settle();
      expect(active()).toBe('details');
      expect(comp.detailsForm.getRawValue()).toMatchObject({ name: 'Seed library', description: 'Neighbors swap seeds.' });
      // a field cleared on purpose stays clear while the source is the same
      comp.detailsForm.controls.description.setValue('');
      await next();
      await back();
      expect(comp.detailsForm.controls.description.value).toBe('');
    });

    it('with one kind of source off, says why there and leaves the other usable', async () => {
      imports.serverAvailability.mockImplementation(async (mode: string) => mode === 'PROPOSE' ? OFF : ON);
      await onSource();
      await typeIdea('An idea');
      expect(find('project-source-unavailable')!.textContent).toContain('AI is off');
      await next();
      expect(error()).toBe('AI is off on this server.');
      comp.setSource('document');
      await settle();
      expect(find('project-source-unavailable')).toBeNull();
    });

    it('with both off, the choice is disabled with the reason, and the others still work', async () => {
      imports.serverAvailability.mockResolvedValue(OFF);
      await open();
      expect((find('project-start-source') as HTMLInputElement).disabled).toBe(true);
      expect(el.textContent).toContain('AI is off on this server.');
      await choose('domain');
      expect(comp.start()).toBe('domain');
    });

    it('with no domains, that choice is disabled', async () => {
      domains.list.mockResolvedValue([DOMAINS[2]]);
      await open();
      expect((find('project-start-domain') as HTMLInputElement).disabled).toBe(true);
      expect(el.textContent).toContain('This server has no domains to start from.');
    });

    it('says when the domains could not be loaded, rather than that there are none', async () => {
      domains.list.mockRejectedValue(new Error('offline'));
      await open();
      expect((find('project-start-domain') as HTMLInputElement).disabled).toBe(true);
      expect(el.textContent).toContain("couldn't load the domains");
    });
  });

  describe('tags', () => {
    it('are added to the new project, including one typed and not added yet', async () => {
      await open();
      comp.tags.set([{ category: 'team', value: 'payments' }]);
      await toTags('Shop');
      const input = find('tag-draft-input') as HTMLInputElement;
      input.value = 'pilot';
      input.dispatchEvent(new Event('input'));
      await next();
      expect(tags.editTag.mock.calls).toEqual([['Shop', 'team', 'payments'], ['Shop', null, 'pilot']]);
      expect(tags.assignTag.mock.calls).toEqual([[8, 'Project', 9], [5, 'Project', 9]]);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Shop']);
    });

    it('half a tag holds the create', async () => {
      await open();
      await toTags('Shop');
      const input = find('tag-draft-input') as HTMLInputElement;
      input.value = 'team=';
      input.dispatchEvent(new Event('input'));
      await next();
      expect(error()).toContain('Finish the tag');
      expect(writes()).toBe(0);
    });
  });

  describe('when something fails', () => {
    it('a refused create goes back to the details, says why, and creates nothing else', async () => {
      commands.execute.mockResolvedValueOnce({ success: false, entity: null, error: 'A project with that name exists.',
        violations: null, status: 409 });
      await open();
      await choose('domain');
      comp.useDomain('web-app', WEB_VERSION);
      await toTags('Shop');
      await next();
      expect(active()).toBe('details');
      expect(error()).toBe('A project with that name exists.');
      expect(domains.add).not.toHaveBeenCalled();
      await toTags('Shop 2');
      await next();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Shop 2']);
    });

    it('a domain left unchosen by going back is caught before the project is created', async () => {
      await open();
      await toTags('Shop');
      find('wizard-step-start')!.click();
      await settle();
      await choose('domain');
      find('wizard-step-tags')!.click();
      await settle();
      expect(active()).toBe('tags');
      await next();
      expect(active()).toBe('start');
      expect(error()).toBe('Choose a domain.');
      expect(writes()).toBe(0);
    });

    it('details changed after a create with no answer go to that project, not to a second one', async () => {
      commands.execute.mockResolvedValueOnce(NO_ANSWER);
      projects.getProject.mockResolvedValue(project('Shop', { version: 3, createdBy: 'Ron Regan [ron]' }));
      await open();
      await toTags('Shop');
      await next();
      await back();
      await toTags('Corner shop');
      await next();
      expect(projects.getProject).toHaveBeenCalledExactlyOnceWith('Shop');
      expect(commands.execute).toHaveBeenLastCalledWith('EditProject', expect.objectContaining(
        { version: 3, projectName: 'Shop', name: 'Corner shop' }));
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Corner shop']);
    });

    it('a create with no answer that did work is found, not repeated', async () => {
      commands.execute.mockResolvedValueOnce(NO_ANSWER);
      projects.getProject.mockResolvedValue(project('Shop'));
      await open();
      await toTags('Shop');
      await next();
      expect(error()).toContain("won't be created twice");
      await next();
      expect(projects.getProject).toHaveBeenCalledWith('Shop');
      expect(commands.execute).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Shop']);
    });

    it.each([['one with content', { goalCount: 4 }], ["someone else's empty one", { createdBy: 'Ann Lee [ann]' }]])(
      'after no answer, %s of that name is not taken over', async (_, other) => {
      commands.execute.mockResolvedValueOnce(NO_ANSWER)
        .mockResolvedValueOnce({ success: false, entity: null, error: 'Name taken.', violations: null, status: 409 });
      projects.getProject.mockResolvedValue(project('Shop', other));
      await open();
      await toTags('Shop');
      await next();
      await next();
      expect(commands.execute).toHaveBeenCalledTimes(2);
      expect(error()).toBe('Name taken.');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('a failed domain keeps the project, still adds the tags, and retries only the domain', async () => {
      domains.add.mockResolvedValueOnce({ success: false, entity: null, error: 'The domain is not loaded.', violations: null });
      await open();
      await choose('domain');
      comp.useDomain('web-app', WEB_VERSION);
      comp.tags.set([{ category: null, value: 'pilot' }]);
      await toTags('Shop');
      await next();
      expect(navigate).not.toHaveBeenCalled();
      expect(find('project-recovery')!.textContent).toContain('Shop was created');
      expect(find('project-setup-domain')!.textContent).toContain('The domain is not loaded.');
      expect(find('project-setup-tags')!.getAttribute('data-state')).toBe('done');
      expect(find('project-open')!.getAttribute('href')).toBe('/projects/Shop');
      expect(comp.hasUnsavedChanges()).toBe(false); // nothing entered would be lost
      await expectNoAxeViolations(el);
      button('project-retry-domain')!.click();
      await settle();
      expect(commands.execute).toHaveBeenCalledTimes(1);
      expect(tags.assignTag).toHaveBeenCalledTimes(1);
      expect(domains.add).toHaveBeenCalledTimes(2);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Shop']);
      expect(comp.hasUnsavedChanges()).toBe(false);
    });

    it('a refused draft keeps the idea to change and retry', async () => {
      imports.startIdea.mockResolvedValueOnce({ success: false, entity: null, violations: null, status: 400,
        error: "This project doesn't allow sending its text to an external AI provider." });
      await open();
      await choose('source');
      await next();
      await typeIdea('Tool library');
      await toTags();
      await next();
      expect(find('project-setup-import')!.textContent).toContain('external AI provider');
      expect(find('project-idea')).not.toBeNull();
      expect(comp.idea()).toBe('Tool library');
      expect(comp.hasUnsavedChanges()).toBe(true); // the idea would be
      await typeIdea('Tool library for the street');
      button('project-retry-import')!.click();
      await settle();
      expect(imports.startIdea).toHaveBeenLastCalledWith('Tool library', 'Tool library', 'Tool library for the street');
      expect(imports.list).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports', 21]);
    });

    it('a start with no answer looks for its session before starting another', async () => {
      imports.startIdea.mockResolvedValueOnce(NO_ANSWER);
      await open();
      await choose('source');
      await next();
      await typeIdea('Tool library');
      await toTags();
      await next();
      imports.list.mockRejectedValueOnce(new Error('offline'));
      button('project-retry-import')!.click();
      await settle();
      expect(find('project-setup-import')!.textContent).toContain("couldn't check whether this already started");
      expect(imports.startIdea).toHaveBeenCalledTimes(1);
      imports.list.mockResolvedValue([{ id: 40, mode: 'EXTRACT', sourceTitle: 'Tool library' },
        { id: 33, mode: 'PROPOSE', sourceTitle: 'Tool library' }]);
      button('project-retry-import')!.click();
      await settle();
      expect(imports.startIdea).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'Tool library', 'imports', 33]);
    });

    it('a retry that finishes after the user left does not pull them back', async () => {
      imports.startIdea.mockResolvedValueOnce({ success: false, entity: null, error: 'Busy.', violations: null, status: 503 });
      await open();
      await choose('source');
      await next();
      await typeIdea('Tool library');
      await toTags();
      await next();
      let release!: (v: unknown) => void;
      imports.startIdea.mockReturnValue(new Promise(r => { release = r; }));
      button('project-retry-import')!.click();
      await flush();
      fixture.destroy();
      release({ success: true, entity: { id: 21 } });
      await flush();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('pressing the last button again while it works creates one project', async () => {
      let release!: (v: unknown) => void;
      commands.execute.mockReturnValue(new Promise(r => { release = r; }));
      await open();
      await toTags('Shop');
      button('wizard-continue')!.click();
      button('wizard-continue')!.click();
      release({ success: true, entity: project('Shop') });
      await settle();
      expect(commands.execute).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledTimes(1);
    });
  });

  describe('a domain, previewed first (#644)', () => {
    /** With the real router, since the URL opens and closes the preview. */
    async function openRouted(): Promise<Router> {
      navigate.mockRestore();
      const router = TestBed.inject(Router);
      router.initialNavigation();
      await open();
      return router;
    }

    it('opens over the wizard, chooses the version previewed and comes back to the draft', async () => {
      const router = await openRouted();
      await toTags('Shop');
      find('wizard-step-start')!.click();
      await settle();
      await choose('domain');
      expect(find('project-domain-web-app')!.textContent).toMatch(/3\s*starter items/);
      expect(find('project-domain-old')).toBeNull();

      button('project-domain-open-web-app')!.click();
      await settle();
      expect(router.url).toBe('/?domain=web-app');
      expect(domains.get).toHaveBeenCalledExactlyOnceWith('web-app');
      expect(el.querySelector('app-form-wizard')!.hasAttribute('hidden')).toBe(true);
      expect(el.querySelectorAll('h1')).toHaveLength(1);
      expect(document.activeElement).toBe(find('project-domain-preview'));
      await expectNoAxeViolations(el);

      button('project-domain-use')!.click();
      await settle();
      await settle();
      expect(router.url).toBe('/');
      expect(find('project-domain-preview')).toBeNull();
      expect(active()).toBe('start');
      expect(find('project-domain-web-app')!.textContent).toContain('Selected');
      expect(comp.detailsForm.controls.name.value).toBe('Shop');
      expect(writes()).toBe(0);
    });

    it('leaving the preview chooses nothing, and a link to one opens it', async () => {
      navigate.mockRestore();
      await TestBed.inject(Router).navigateByUrl('/?domain=mobile');
      await open();
      expect(find('project-domain-preview')).not.toBeNull();
      find('project-domain-preview-back')!.click();
      await settle();
      expect(TestBed.inject(Router).url).toBe('/');
      expect(comp.domainKey()).toBeNull();
      expect(document.activeElement).toBe(find('wizard-panel-start')); // no domain is listed to go back to
    });

    it('shows the version previewed when the list is older', async () => {
      domains.get.mockResolvedValue(webDomain({ key: 'web-app', version: 2 }));
      await openRouted();
      await choose('domain');
      button('project-domain-open-web-app')!.click();
      await settle();
      button('project-domain-use')!.click();
      await settle();
      await settle();
      expect(find('project-domain-web-app')!.textContent).toMatch(/Version 2.*Selected/s);
      expect(document.activeElement).toBe(button('project-domain-open-web-app'));
    });

    it('a hidden domain can be read but not used', async () => {
      navigate.mockRestore();
      await TestBed.inject(Router).navigateByUrl('/?domain=old');
      await open();
      expect(find('domain-preview')).not.toBeNull();
      expect(find('project-domain-use')).toBeNull();
    });

    it('one that changed since is previewed again before the project is created', async () => {
      await open();
      await choose('domain');
      comp.useDomain('web-app', WEB_VERSION);
      await toTags('Shop');
      domains.list.mockResolvedValue([{ ...DOMAINS[0], version: 2 }]);
      await next();
      expect(active()).toBe('start');
      expect(error()).toBe('Web Application is now version 2. Preview it again before you create the project.');
      expect(find('project-domain-selected')).toBeNull();
      expect(writes()).toBe(0);
      comp.useDomain('web-app', 2);
      await settle();
      expect(error()).toBeNull(); // it was done
      await toTags();
      await next();
      expect(domains.add).toHaveBeenCalledExactlyOnceWith('Shop', 'web-app', 2);
    });

    it('one that is gone sends the user back to choose, and a failed check does not stop the create', async () => {
      await open();
      await choose('domain');
      comp.useDomain('web-app', WEB_VERSION);
      await toTags('Shop');
      domains.list.mockResolvedValueOnce([DOMAINS[1]]);
      await next();
      expect(error()).toBe('Web Application is no longer offered. Choose another starting point.');
      expect(writes()).toBe(0);
      comp.useDomain('mobile', 2);
      await toTags();
      domains.list.mockRejectedValueOnce(new Error('offline'));
      await next();
      expect(domains.add).toHaveBeenCalledExactlyOnceWith('Shop', 'mobile', 2);
    });

    it('one that changes just after the project is created is reviewed there, not retried', async () => {
      domains.add.mockResolvedValue(versionChanged);
      await open();
      await choose('domain');
      comp.useDomain('web-app', WEB_VERSION);
      await toTags('Shop');
      await next();
      expect(find('project-setup-domain')!.textContent).toContain('is now version 4');
      expect(find('project-retry-domain')).toBeNull();
      expect(find('project-review-domain')!.getAttribute('href')).toBe('/projects/Shop/domains/web-app');
    });
  });

  describe('accessibility', () => {
    it('has no axe-core violations on any step, and keeps the ids the e2e page objects address', async () => {
      await open();
      await choose('domain');
      await expectNoAxeViolations(el);
      await choose('source');
      await next();
      await expectNoAxeViolations(el);
      comp.setSource('document');
      comp.setFile(new File(['x'], 'Tool library.md'));
      await settle();
      await expectNoAxeViolations(el);
      await next();
      for (const id of ['name', 'description']) expect(el.querySelector(`label[for="${id}"]`), id).not.toBeNull();
      await expectNoAxeViolations(el);
      comp.detailsForm.controls.name.setValue('');
      comp.detailsForm.markAllAsTouched();
      await settle();
      expect(el.textContent).toContain('A project needs a name.');
      await expectNoAxeViolations(el);
      comp.detailsForm.controls.name.setValue('Shop');
      await settle();
      await next();
      await expectNoAxeViolations(el);
    });
  });
});
