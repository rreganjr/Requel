import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { Subject, EMPTY } from 'rxjs';
import { SidebarNavComponent, sidebarSection } from './sidebar-nav';
import { Component } from '@angular/core';

@Component({ standalone: true, template: '' })
class BlankPage {}
import { AuthService } from '../core/auth.service';
import { EventStreamService } from '../core/event-stream.service';
import { ProjectService } from '../core/project.service';
import { UserDto } from '../models/user';
import { ProjectDto } from '../models/project';

function makeUser(roles: string[], permissions: string[] = []): UserDto {
  return {
    id: 1, username: 'u', name: 'U', emailAddress: null,
    phoneNumber: null, organizationName: null,
    roles, permissions, permissionsByRole: null, version: 0
  };
}

const MOCK_PROJECT: ProjectDto = {
  id: 1, version: 0, name: 'Proj A', description: null,
  organizationName: null, createdBy: null, status: null,
  stakeholderCount: 2, goalCount: 3, storyCount: 1,
  actorCount: 4, scenarioCount: 5, stepCount: 6, useCaseCount: 0,
  glossaryTermCount: 2, reportGeneratorCount: 1, dictionaryWordCount: 3, canDelete: false
};

const SIDEBAR_EXPANDED_KEY = 'requel_sidebar_expanded_projects';
const SIDEBAR_GROUPS_KEY = 'requel_sidebar_groups';

describe('SidebarNavComponent', () => {
  let authServiceMock: { user: ReturnType<typeof signal<UserDto | null>> };
  let projectServiceMock: {
    listProjects: ReturnType<typeof vi.fn>;
    onTreeChanged: Subject<void>;
    importProject: ReturnType<typeof vi.fn>;
  };
  let eventStreamServiceMock: { events$: typeof EMPTY };
  let comp: SidebarNavComponent;

  beforeEach(() => {
    // Each test starts with a clean expanded-state store so tests don't
    // leak the persisted set into one another.
    localStorage.removeItem(SIDEBAR_EXPANDED_KEY);
    localStorage.removeItem(SIDEBAR_GROUPS_KEY);
  });

  function setup(user: UserDto | null = null) {
    authServiceMock = { user: signal(user) };
    projectServiceMock = {
      listProjects: vi.fn().mockResolvedValue([MOCK_PROJECT]),
      onTreeChanged: new Subject<void>(),
      importProject: vi.fn().mockResolvedValue(undefined)
    };
    eventStreamServiceMock = { events$: EMPTY };

    TestBed.configureTestingModule({
      imports: [SidebarNavComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
        { provide: ProjectService, useValue: projectServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
      ]
    });
    const fixture = TestBed.createComponent(SidebarNavComponent);
    comp = fixture.componentInstance;
    return fixture;
  }

  it('isAdmin() is false for a ProjectUserRole user', () => {
    setup(makeUser(['ProjectUserRole']));
    expect(comp.isAdmin()).toBe(false);
  });

  it('isAdmin() is true for SystemAdminUserRole', () => {
    setup(makeUser(['SystemAdminUserRole']));
    expect(comp.isAdmin()).toBe(true);
  });

  it('links admins to the installation dictionary (#319)', async () => {
    const fixture = setup(makeUser(['SystemAdminUserRole']));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="sidebar-admin-dictionary"]');
    expect(link?.getAttribute('href')).toBe('/dictionary');
  });

  it('does not show the installation dictionary link to project users (#319)', async () => {
    const fixture = setup(makeUser(['ProjectUserRole']));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid^="sidebar-admin"]')).toBeNull();
  });

  it('has one entry for each of the five Admin pages, and marks the one shown (#641)', async () => {
    const fixture = setup(makeUser(['SystemAdminUserRole']));
    const router = TestBed.inject(Router);
    router.resetConfig(['users/:username', 'tag-categories', 'organizations/:name/definitions', 'settings']
      .map(path => ({ path, component: BlankPage })));
    fixture.detectChanges();
    await fixture.whenStable();
    const links = () => {
      fixture.detectChanges();
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.admin-links a'));
    };
    expect(links().map(a => a.textContent?.trim())).toEqual(
      ['Users', 'Tags', 'Installation dictionary', 'Organizations', 'Maintenance']);
    const current = async (url: string) => {
      await router.navigateByUrl(url);
      return links().filter(a => a.getAttribute('aria-current') === 'page').map(a => a.textContent?.trim());
    };
    expect(await current('/users/new?tab=roles')).toEqual(['Users']);
    expect(await current('/tag-categories')).toEqual(['Tags']);
    expect(await current('/organizations/Acme/definitions')).toEqual(['Organizations']);
    expect(await current('/settings')).toEqual([]);
  });

  it('hasProjectRole() is true for ProjectUserRole', () => {
    setup(makeUser(['ProjectUserRole']));
    expect(comp.hasProjectRole()).toBe(true);
  });

  it('hasProjectRole() is true for SystemAdminUserRole', () => {
    setup(makeUser(['SystemAdminUserRole']));
    expect(comp.hasProjectRole()).toBe(true);
  });

  it('hasProjectRole() is false when user has no matching roles', () => {
    setup(makeUser([]));
    expect(comp.hasProjectRole()).toBe(false);
  });

  it('canCreateProjects() is true when user has createProjects permission', () => {
    setup(makeUser(['ProjectUserRole'], ['createProjects']));
    expect(comp.canCreateProjects()).toBe(true);
  });

  it('canCreateProjects() is true when user is a system admin (no createProjects needed)', () => {
    setup(makeUser(['SystemAdminUserRole'], []));
    expect(comp.canCreateProjects()).toBe(true);
  });

  it('canCreateProjects() is false when permission is absent and user is not admin', () => {
    setup(makeUser(['ProjectUserRole'], []));
    expect(comp.canCreateProjects()).toBe(false);
  });

  it('loadProjects() calls projectService.listProjects and populates tree nodes', async () => {
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    expect(projectServiceMock.listProjects).toHaveBeenCalled();
    expect(comp.projectTreeNodes().length).toBe(1);
    expect(comp.projectTreeNodes()[0].label).toBe('Proj A');
  });

  it('projectTreeNodes() builds child entity-group nodes with counts', async () => {
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    const children = comp.projectTreeNodes()[0].children ?? [];
    const goalNode = children.find(c => c.data?.type === 'Goals');
    expect(goalNode?.label).toBe('Goals (3)');
    const openIssuesNode = children.find(c => c.data?.type === 'OpenIssues');
    expect(openIssuesNode?.label).toBe('Open Issues');
    // #319: the project's own dictionary, counted, right after the glossary.
    const types = children.map(c => c.data?.type);
    expect(types.indexOf('Dictionary')).toBe(types.indexOf('Glossary') + 1);
    expect(children.find(c => c.data?.type === 'Dictionary')?.label).toBe('Dictionary (3)');
    // #505: plain steps, counted, between scenarios and use cases.
    expect(types.indexOf('Steps')).toBe(types.indexOf('Scenarios') + 1);
    expect(types.indexOf('Use Cases')).toBe(types.indexOf('Steps') + 1);
    expect(children.find(c => c.data?.type === 'Steps')?.label).toBe('Steps (6)');
    // #584: the model, elements and relationships together, right after use cases.
    expect(types.indexOf('Model')).toBe(types.indexOf('Use Cases') + 1);
    expect(children.find(c => c.data?.type === 'Model')?.label).toBe('Model (0)');
  });

  // ----- group open/closed state (#154) --------------------------------
  // Which groups RENDER is gated by isAdmin()/hasProjectRole() (@if); which
  // rendered groups are OPEN is a persisted user choice under
  // `requel_sidebar_groups`, independent of role and of the project-tree and
  // whole-sidebar-collapse stores.

  it('openGroups() defaults to all groups open when nothing is persisted', () => {
    setup(makeUser(['SystemAdminUserRole']));
    expect(comp.openGroups()).toEqual(['admin', 'projects']);
  });

  it('openGroups() seeds from the persisted set', () => {
    localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(['projects']));
    setup(makeUser(['SystemAdminUserRole']));
    expect(comp.openGroups()).toEqual(['projects']);
  });

  it('onGroupsChange persists the open set to localStorage', () => {
    setup(makeUser(['SystemAdminUserRole']));
    comp.onGroupsChange(['admin']);
    expect(comp.openGroups()).toEqual(['admin']);
    expect(JSON.parse(localStorage.getItem(SIDEBAR_GROUPS_KEY)!)).toEqual(['admin']);
  });

  it('onGroupsChange normalizes a single (non-array) value to an array', () => {
    setup(makeUser(['SystemAdminUserRole']));
    comp.onGroupsChange('projects');
    expect(comp.openGroups()).toEqual(['projects']);
  });

  it('treats a corrupted groups value as the all-open default', () => {
    localStorage.setItem(SIDEBAR_GROUPS_KEY, '{not json');
    setup(makeUser(['SystemAdminUserRole']));
    expect(comp.openGroups()).toEqual(['admin', 'projects']);
  });

  it('renders a labelled "Primary" navigation landmark', () => {
    const fixture = setup(makeUser(['ProjectUserRole']));
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('nav[aria-label="Primary"]');
    expect(nav).not.toBeNull();
  });

  it('loading() is false after loadProjects completes', async () => {
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    expect(comp.loading()).toBe(false);
  });

  it('ngOnInit calls listProjects when user has project role', async () => {
    const fixture = setup(makeUser(['ProjectUserRole']));
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 0));
    expect(projectServiceMock.listProjects).toHaveBeenCalled();
    expect(comp.projectTreeNodes().length).toBe(1);
  });

  it('ngOnInit does not call listProjects when user has no project role', async () => {
    const fixture = setup(makeUser([]));
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 0));
    expect(projectServiceMock.listProjects).not.toHaveBeenCalled();
  });

  it('onTreeChanged subscription triggers loadProjects again', async () => {
    const fixture = setup(makeUser(['ProjectUserRole']));
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 0));
    const callsBefore = projectServiceMock.listProjects.mock.calls.length;
    projectServiceMock.onTreeChanged.next();
    await new Promise(r => setTimeout(r, 0));
    expect(projectServiceMock.listProjects.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it('onNewProject() navigates to /projects/new', () => {
    setup(makeUser(['ProjectUserRole']));
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    comp.onNewProject();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'new']);
  });

  it('onNodeSelect navigates for project node', () => {
    setup(makeUser(['ProjectUserRole']));
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    comp.onNodeSelect({ node: { data: { type: 'project', name: 'Proj A' } } });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'Proj A']);
  });

  it.each([
    ['Goals', 'goals'],
    ['Stories', 'stories'],
    ['Actors', 'actors'],
    ['Scenarios', 'scenarios'],
    ['Steps', 'steps'],
    ['Use Cases', 'use-cases'],
    ['Model', 'model'],
    ['Stakeholders', 'stakeholders'],
    ['Glossary', 'terms'],
    ['Dictionary', 'dictionary'],
    ['Reports', 'reports'],
    ['OpenIssues', 'open-issues'],
  ])('onNodeSelect navigates to %s list', (type, route) => {
    setup(makeUser(['ProjectUserRole']));
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    comp.onNodeSelect({ node: { data: { type, projectName: 'Proj A' } } });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'Proj A', route]);
  });

  it('#609: sidebarSection maps a URL to the project and its section', () => {
    expect(sidebarSection('/projects/Proj%20A')).toEqual({ projectName: 'Proj A', type: 'project' });
    expect(sidebarSection('/projects/Proj%20A/goals')).toEqual({ projectName: 'Proj A', type: 'Goals' });
    expect(sidebarSection('/projects/Proj%20A/goals/12?x=1')).toEqual({ projectName: 'Proj A', type: 'Goals' });
    expect(sidebarSection('/projects/Proj%20A/use-cases/3')).toEqual({ projectName: 'Proj A', type: 'Use Cases' });
    expect(sidebarSection('/projects/Proj%20A/open-issues')).toEqual({ projectName: 'Proj A', type: 'OpenIssues' });
    expect(sidebarSection('/projects/Proj%20A/traceability')).toBeNull();
    expect(sidebarSection('/projects/new')).toBeNull();
    expect(sidebarSection('/users')).toBeNull();
  });

  it('#609: highlights the page shown, not the last item clicked', async () => {
    const fixture = setup(makeUser(['ProjectUserRole']));
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', component: BlankPage }]);
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 0));

    await router.navigateByUrl('/projects/Proj%20A/open-issues');
    expect(comp.selectedNode()?.data?.type).toBe('OpenIssues');
    await router.navigateByUrl('/projects/Proj%20A/goals/7');
    expect(comp.selectedNode()?.data?.type).toBe('Goals');
    await router.navigateByUrl('/projects/Proj%20A/traceability');
    expect(comp.selectedNode()).toBeNull();
    await router.navigateByUrl('/projects/Proj%20A');
    expect(comp.selectedNode()?.data?.name).toBe('Proj A');
  });

  it('onImportFile calls importProject with the file and reloads', async () => {
    setup(makeUser(['ProjectUserRole']));
    const file = new File(['<project/>'], 'project.xml', { type: 'text/xml' });
    await comp.onImportFile(file);
    expect(projectServiceMock.importProject).toHaveBeenCalledWith(file);
    expect(projectServiceMock.listProjects).toHaveBeenCalled();
  });

  // ----- expanded-project persistence ----------------------------------
  // The sidebar tree's `expanded` state needs to survive both an
  // SSE-driven `loadProjects()` rebuild and a full page reload. The
  // contract is: project names the user has expanded are written to
  // localStorage under `requel_sidebar_expanded_projects`, and the
  // computed `projectTreeNodes` reads that set when assembling node
  // objects so a rebuild reapplies the open state.

  it('onNodeExpand persists the project name to localStorage', () => {
    setup(makeUser(['ProjectUserRole']));
    comp.onNodeExpand({ node: { data: { type: 'project', name: 'Proj A' } } });
    const raw = localStorage.getItem(SIDEBAR_EXPANDED_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!)).toEqual(['Proj A']);
  });

  it('onNodeCollapse removes the project name from localStorage', () => {
    localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(['Proj A', 'Proj B']));
    setup(makeUser(['ProjectUserRole']));
    comp.onNodeCollapse({ node: { data: { type: 'project', name: 'Proj A' } } });
    const raw = localStorage.getItem(SIDEBAR_EXPANDED_KEY);
    expect(JSON.parse(raw!)).toEqual(['Proj B']);
  });

  it('onNodeExpand ignores non-project nodes (entity-group children are leaves)', () => {
    setup(makeUser(['ProjectUserRole']));
    comp.onNodeExpand({ node: { data: { type: 'Goals', projectName: 'Proj A' } } });
    expect(localStorage.getItem(SIDEBAR_EXPANDED_KEY)).toBeNull();
  });

  it('projectTreeNodes() reflects persisted expanded state on first load', async () => {
    localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(['Proj A']));
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    const nodes = comp.projectTreeNodes();
    expect(nodes[0].label).toBe('Proj A');
    expect(nodes[0].expanded).toBe(true);
  });

  it('projectTreeNodes() leaves projects collapsed when not in the persisted set', async () => {
    localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(['Other Proj']));
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    expect(comp.projectTreeNodes()[0].expanded).toBe(false);
  });

  it('expanded state survives a loadProjects() rebuild (the SSE-refresh path)', async () => {
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    comp.onNodeExpand({ node: { data: { type: 'project', name: 'Proj A' } } });

    // Simulate the SSE-driven rebuild: same data comes back, but the
    // computed must re-emit nodes with `expanded: true` for Proj A so
    // the tree doesn't snap closed under the user.
    await comp.loadProjects();
    expect(comp.projectTreeNodes()[0].expanded).toBe(true);
  });

  it('treats a corrupted localStorage value as no persisted state', async () => {
    localStorage.setItem(SIDEBAR_EXPANDED_KEY, '{not json');
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    expect(comp.projectTreeNodes()[0].expanded).toBe(false);
  });

  it('ignores a localStorage value that is not a JSON array', async () => {
    // A string-shaped value should be discarded rather than blowing up
    // (or, worse, being interpreted as an iterable of characters).
    localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify('Proj A'));
    setup(makeUser(['ProjectUserRole']));
    await comp.loadProjects();
    expect(comp.projectTreeNodes()[0].expanded).toBe(false);
  });
});
