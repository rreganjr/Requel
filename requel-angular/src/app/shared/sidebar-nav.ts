/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { Component, computed, OnInit, signal, untracked, ViewChild, ElementRef, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AccordionModule } from '@openng/optimus-ui/accordion';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TreeModule } from '@openng/optimus-ui/tree';
import { BadgeModule } from '@openng/optimus-ui/badge';
import { TreeNode } from '@openng/optimus-ui/api';
import { AuthService } from '../core/auth.service';
import { EventStreamService } from '../core/event-stream.service';
import { AnnouncerService } from '../core/announcer.service';
import { PreferencesService } from '../core/preferences.service';
import { ProjectService } from '../core/project.service';
import { ProjectDto, ProjectTreeNode } from '../models/project';
import { DEFAULT_PREFERENCES } from '../models/preferences';
import { FileUploadButtonComponent } from './file-upload-button';
import { projectNameOf } from './list-return';
import { sidebarProjects } from './sidebar-projects';

/**
 * localStorage key for the names of projects the user has expanded in the
 * sidebar tree. Persisted so an SSE-driven `loadProjects()` (which rebuilds
 * the tree) and a full page refresh both retain the user's open projects.
 */
const SIDEBAR_EXPANDED_PROJECTS_KEY = 'requel_sidebar_expanded_projects';

/**
 * localStorage key for which sidebar groups (accordion panels) the user has
 * left open. Distinct from `requel_sidebar_expanded_projects` (project tree)
 * and `requel_sidebar_collapsed` (whole-sidebar toggle, owned by the layout).
 * Default when unset: all groups open, matching the pre-#154 behaviour.
 */
const SIDEBAR_GROUPS_KEY = 'requel_sidebar_groups';
const DEFAULT_OPEN_GROUPS = ['admin', 'projects'];

/** #641: Admin's pages. `also` is another address of the same one. */
const ADMIN_LINKS: readonly { path: string; label: string; icon: string; also?: string }[] = [
  { path: '/users', label: 'Users', icon: 'pi pi-users' },
  { path: '/global-tags', label: 'Tags', icon: 'pi pi-tags', also: '/tag-categories' },
  { path: '/dictionary', label: 'Installation dictionary', icon: 'pi pi-book' },
  { path: '/organizations', label: 'Organizations', icon: 'pi pi-building' },
  { path: '/maintenance', label: 'Maintenance', icon: 'pi pi-wrench' },
];

function loadOpenGroups(): string[] {
  try {
    const raw = localStorage.getItem(SIDEBAR_GROUPS_KEY);
    if (raw === null) return [...DEFAULT_OPEN_GROUPS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_OPEN_GROUPS];
    return parsed.filter((s): s is string => typeof s === 'string');
  } catch {
    return [...DEFAULT_OPEN_GROUPS];
  }
}

function persistOpenGroups(groups: string[]): void {
  try {
    localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(groups));
  } catch {
    // Storage may be unavailable (private mode, quota). Group state is a UX
    // nicety, not data - drop the persistence silently.
  }
}

function loadExpandedProjectNames(): Set<string> {
  try {
    const raw = localStorage.getItem(SIDEBAR_EXPANDED_PROJECTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((s): s is string => typeof s === 'string'));
  } catch {
    return new Set();
  }
}

function persistExpandedProjectNames(names: Set<string>): void {
  try {
    localStorage.setItem(SIDEBAR_EXPANDED_PROJECTS_KEY, JSON.stringify([...names]));
  } catch {
    // Storage may be unavailable (private mode, quota exceeded). The
    // expanded state is a UX nicety, not data — drop the persistence
    // silently rather than break the sidebar.
  }
}

/**
 * Sidebar accordion navigation.
 * - Admin panel: visible for SystemAdminUserRole users
 * - Projects panel: visible for ProjectUserRole (or admin) users
 * See doc/ui/UI_DESIGN_GUIDE.md section 3.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sidebar-nav',
  standalone: true,
  imports: [AccordionModule, ButtonModule, TreeModule, BadgeModule, RouterLink, RouterLinkActive, FileUploadButtonComponent],
  template: `
    <nav aria-label="Primary" class="sidebar-nav-root">
    <p-accordion [multiple]="true" [value]="openGroups()"
                 (valueChange)="onGroupsChange($event)">

      @if (isAdmin()) {
        <p-accordion-panel value="admin">
          <p-accordion-header>
            <span class="panel-header"><i class="pi pi-cog"></i> Admin</span>
          </p-accordion-header>
          <p-accordion-content>
            <!-- #641: one entry for each of Admin's five pages; Tags has two addresses. -->
            <div class="panel-actions admin-links">
              @for (link of adminLinks; track link.path) {
                <a [routerLink]="link.path" class="sidebar-link" [class.active]="adminPage() === link.path"
                   [attr.aria-current]="adminPage() === link.path ? 'page' : null"
                   [attr.data-testid]="'sidebar-admin' + link.path.replace('/', '-')">
                  <i [class]="link.icon" aria-hidden="true"></i> {{ link.label }}
                </a>
              }
            </div>
          </p-accordion-content>
        </p-accordion-panel>
      }

      @if (hasProjectRole()) {
        <p-accordion-panel value="projects">
          <p-accordion-header>
            <span class="panel-header"><i class="pi pi-folder"></i> Projects</span>
          </p-accordion-header>
          <p-accordion-content>
            <div class="panel-actions">
              @if (canCreateProjects()) {
                <p-button label="New" ariaLabel="New project" icon="pi pi-plus" size="small"
                          [text]="true" (onClick)="onNewProject()" />
                <app-file-upload-button label="Import" ariaLabel="Import project" size="small"
                                        [text]="true" accept=".xml"
                                        buttonTestid="sidebar-import-button"
                                        inputTestid="sidebar-import-input"
                                        (fileSelected)="onImportFile($event)" />
              }
              <a routerLink="/projects" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" class="sidebar-link" aria-label="List projects">
                <i class="pi pi-list"></i> List
              </a>
              <a routerLink="/domains" routerLinkActive="active" class="sidebar-link" aria-label="Browse domains" data-testid="sidebar-domains">
                <i class="pi pi-th-large"></i> Domains
              </a>
            </div>

            @if (loading()) {
              <div class="tree-loading">Loading projects...</div>
            } @else {
              <p-tree [value]="projectTreeNodes()"
                      selectionMode="single" [metaKeySelection]="false"
                      [selection]="selectedNode()"
                      (onNodeSelect)="onNodeSelect($event)"
                      (onNodeUnselect)="onNodeSelect($event)"
                      (onNodeExpand)="onNodeExpand($event)"
                      (onNodeCollapse)="onNodeCollapse($event)"
                      [pt]="treePt" [emptyMessage]="leftOut() ? 'No recently changed projects' : ''"
                      styleClass="sidebar-tree" data-testid="sidebar-tree" />
              @if (leftOut()) {
                <!-- #678: the settings on My account leave some projects out. -->
                <a routerLink="/projects" class="sidebar-link show-all" data-testid="sidebar-show-all"
                   [attr.aria-label]="'Show all (' + projects().length + ') projects'">Show all ({{ projects().length }})</a>
              }
            }
          </p-accordion-content>
        </p-accordion-panel>
      }

    </p-accordion>
    </nav>
  `,
  styles: [`
    .panel-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 600;
      font-size: 14px;
    }

    .panel-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem;
      padding: 0 0.25rem 0.5rem 0.25rem;
      border-bottom: 1px solid var(--p-surface-200);
      margin-bottom: 0.5rem;
    }

    .admin-links { flex-direction: column; align-items: stretch; }

    .sidebar-link {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.35rem 0.5rem;
      text-decoration: none;
      color: var(--p-text-color);
      font-size: 13px;
      border-radius: 4px;
    }

    .sidebar-link:hover {
      background: var(--p-surface-100);
    }

    /* Starts where the projects' rows do. */
    .show-all { flex: 0 0 auto; padding-inline-start: 2.25rem; color: var(--p-primary-color); }

    /* Active-item highlight (#154). routerLinkActive marks the current route. */
    .sidebar-link.active {
      background: var(--p-highlight-background, var(--p-surface-100));
      color: var(--p-primary-color);
      font-weight: var(--rq-font-weight-semibold, 600);
    }

    /* #224 — the sidebar is a fixed-height column (see layout .sidebar); the
       nav host and its root fill it so the accordion (styled in global
       styles.scss) can give each open group its own scroll. */
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }

    .sidebar-nav-root {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }

    .tree-loading {
      padding: 0.5rem;
      font-size: 13px;
      color: var(--p-text-secondary-color);
    }

    /* .sidebar-tree Optimus UI p-tree overrides live in global styles.scss (#126). */
  `]
})
export class SidebarNavComponent implements OnInit {

  /**
   * #519: Optimus UI renders each node's expand/collapse toggle as a nameless button with
   * tabindex -1. Keyboard and screen-reader users expand from the treeitem itself (arrow keys,
   * aria-expanded), so the toggle is a mouse affordance only: hide it from assistive tech
   * instead of leaving an unnamed button on every page (axe button-name, critical).
   */
  readonly treePt = { nodeToggleButton: { 'aria-hidden': 'true' } };

  readonly loading = signal(false);
  /** Every project the user can read. The tree has the ones their settings leave (#678). */
  readonly projects = signal<ProjectDto[]>([]);

  /**
   * Names of projects the user has expanded in the tree. Seeded from
   * localStorage so the open set survives a page refresh, and updated by
   * the tree's expand/collapse events so the persisted set stays in sync
   * with what the user actually sees.
   *
   * Read via `untracked()` inside `projectNodes` so toggling a single
   * project doesn't force every node to be re-created — the expand/collapse
   * is already reflected visually by Optimus UI's own click handler; we only
   * need the set when the tree is rebuilt (initial load, SSE refresh).
   */
  private readonly expandedProjects = signal<Set<string>>(loadExpandedProjectNames());

  readonly isAdmin = computed(() => {
    const user = this.authService.user();
    return user?.roles?.includes('SystemAdminUserRole') ?? false;
  });

  readonly hasProjectRole = computed(() => {
    const user = this.authService.user();
    if (!user?.roles) return false;
    return user.roles.includes('ProjectUserRole') || user.roles.includes('SystemAdminUserRole');
  });

  readonly canCreateProjects = computed(() => {
    const user = this.authService.user();
    // System admins can create projects at the command level; createProjects gates regular users.
    const isAdmin = user?.roles?.includes('SystemAdminUserRole') ?? false;
    return isAdmin || (user?.permissions?.includes('createProjects') ?? false);
  });

  /**
   * Which sidebar groups are open. Seeded from localStorage so the user's
   * open/closed choice survives a reload, and updated by the accordion's
   * valueChange so the persisted set stays in sync. Defaults to all-open.
   */
  readonly openGroups = signal<string[]>(loadOpenGroups());

  onGroupsChange(value: unknown): void {
    const groups = Array.isArray(value)
      ? value.map(v => String(v))
      : value != null ? [String(value)] : [];
    this.openGroups.set(groups);
    persistOpenGroups(groups);
  }

  /** #609: the current URL, so the tree highlights the page shown rather than the last click. */
  private readonly urlRouter = inject(Router);
  private readonly url = toSignal(
    this.urlRouter.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.urlRouter.url)),
    { initialValue: this.urlRouter.url });

  /**
   * Build tree nodes: each project is a parent node, entity groups are children.
   * Project name click → open editor. Entity group click → open list (future).
   *
   * `expanded` is seeded from the persisted set so a tree rebuild (SSE refresh
   * or page reload) leaves the user's open projects open.
   */
  private readonly projectNodes = computed(() => {
    const expanded = untracked(() => this.expandedProjects());
    return new Map<ProjectDto, TreeNode>(this.projects().map(project => [project, {
      label: project.name,
      icon: 'pi pi-folder',
      expanded: expanded.has(project.name),
      data: { type: 'project', name: project.name },
      children: this.entityGroups(project)
    }]));
  });

  private readonly preferencesService = inject(PreferencesService);
  /** #678: the project the page shown is in, on any of its pages. */
  private readonly openProject = computed(() => projectNameOf(this.urlRouter, this.url()));

  /**
   * #678: the projects the user's settings leave, the last changed first. A project keeps its node when
   * a setting or the open project changes, so the tree redraws, and drops the focus, only on a reload.
   */
  readonly projectTreeNodes = computed<TreeNode[]>(() => {
    const nodes = this.projectNodes();
    return sidebarProjects(this.projects(), this.preferencesService.preferences(), this.openProject())
      .map(project => nodes.get(project)!);
  }, { equal: (a, b) => a.length === b.length && a.every((node, i) => node === b[i]) });

  /** #678: the tree doesn't have every project, so it ends with a link to the list, which does. */
  readonly leftOut = computed(() => this.projectTreeNodes().length < this.projects().length);

  readonly adminLinks = ADMIN_LINKS;
  /** #641: the Admin entry the page shown is under, by its path. */
  readonly adminPage = computed(() => {
    const first = '/' + this.url().split(/[?#]/)[0].split('/')[1];
    return ADMIN_LINKS.find(link => link.path === first || link.also === first)?.path ?? null;
  });

  /**
   * #609: the node for the page shown: a project's section for its list and the entities in it
   * (goals and goals/:id → Goals), the project for its overview, and nothing for a page the tree
   * doesn't list (Traceability, Baselines, imports, or anything outside a project).
   */
  readonly selectedNode = computed<TreeNode | null>(() => {
    const where = sidebarSection(this.url());
    if (!where) return null;
    const project = this.projectTreeNodes().find(n => n.data?.name === where.projectName);
    if (!project) return null;
    if (where.type === 'project') return project;
    return project.children?.find(c => c.data?.type === where.type) ?? null;
  });

  @ViewChild('importInput') importInput!: ElementRef<HTMLInputElement>;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private authService: AuthService,
    private eventStreamService: EventStreamService,
    private projectService: ProjectService,
    private router: Router,
    private announcer: AnnouncerService
  ) {}

  async ngOnInit(): Promise<void> {
    if (this.hasProjectRole()) {
      this.preferencesLoaded = this.loadPreferences();
      await this.loadProjects();
    }
    this.projectService.onTreeChanged.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadProjects());
    // Reload project counts when any project-scoped command succeeds (SSE broadcast)
    this.eventStreamService.events$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(envelope => {
        if (envelope.targetType === 'Project') {
          this.loadProjects();
          this.announcer.announceThrottled('sidebar-projects', 'Project list updated.');
        }
      });
  }


  onNewProject(): void {
    this.router.navigate(['/projects', 'new']);
  }

  async onImportFile(file: File): Promise<void> {
    try {
      await this.projectService.importProject(file);
      await this.loadProjects();
    } catch {
      // Import errors handled by project-list if open; sidebar silently refreshes
    }
  }

  /**
   * Persist a newly-expanded project so the next tree rebuild restores it.
   * Only project-level nodes are tracked; entity-group children are leaves.
   */
  onNodeExpand(event: { node: TreeNode }): void {
    const data = event.node.data;
    if (data?.type !== 'project' || typeof data.name !== 'string') return;
    const next = new Set(this.expandedProjects());
    if (next.has(data.name)) return;
    next.add(data.name);
    this.expandedProjects.set(next);
    persistExpandedProjectNames(next);
  }

  /**
   * Drop a now-collapsed project from the persisted open set.
   */
  onNodeCollapse(event: { node: TreeNode }): void {
    const data = event.node.data;
    if (data?.type !== 'project' || typeof data.name !== 'string') return;
    const next = new Set(this.expandedProjects());
    if (!next.delete(data.name)) return;
    this.expandedProjects.set(next);
    persistExpandedProjectNames(next);
  }

  /** A click on a node, selected or not: #609 navigates on unselect too, so a click is never lost. */
  onNodeSelect(event: { node: TreeNode }): void {
    const data = event.node.data;
    if (!data) return;
    if (data.type === 'project') {
      this.router.navigate(['/projects', data.name]);
    } else if (data.type === 'Stakeholders') {
      this.router.navigate(['/projects', data.projectName, 'stakeholders']);
    } else if (data.type === 'Goals') {
      this.router.navigate(['/projects', data.projectName, 'goals']);
    } else if (data.type === 'Stories') {
      this.router.navigate(['/projects', data.projectName, 'stories']);
    } else if (data.type === 'Actors') {
      this.router.navigate(['/projects', data.projectName, 'actors']);
    } else if (data.type === 'Scenarios') {
      this.router.navigate(['/projects', data.projectName, 'scenarios']);
    } else if (data.type === 'Steps') {
      this.router.navigate(['/projects', data.projectName, 'steps']);
    } else if (data.type === 'Use Cases') {
      this.router.navigate(['/projects', data.projectName, 'use-cases']);
    } else if (data.type === 'Model') {
      this.router.navigate(['/projects', data.projectName, 'model']);
    } else if (data.type === 'Glossary') {
      this.router.navigate(['/projects', data.projectName, 'terms']);
    } else if (data.type === 'Dictionary') {
      this.router.navigate(['/projects', data.projectName, 'dictionary']);
    } else if (data.type === 'Reports') {
      this.router.navigate(['/projects', data.projectName, 'reports']);
    } else if (data.type === 'OpenIssues') {
      this.router.navigate(['/projects', data.projectName, 'open-issues']);
    }
  }

  /** #678: the tree waits for it, so it doesn't show the default projects first. */
  private preferencesLoaded: Promise<void> = Promise.resolve();
  private loads = 0;

  /** The defaults when they can't be read, not those of whoever was signed in before. */
  private async loadPreferences(): Promise<void> {
    try {
      await this.preferencesService.load();
    } catch {
      this.preferencesService.preferences.set(DEFAULT_PREFERENCES);
    }
  }

  async loadProjects(): Promise<void> {
    // #678: only the latest answer counts. Two changes close together load the list twice, and an
    // earlier answer that arrives last would put the projects back in their old order.
    const load = ++this.loads;
    this.loading.set(true);
    try {
      const [projects] = await Promise.all([this.projectService.listProjects(), this.preferencesLoaded]);
      if (load === this.loads) this.projects.set(projects);
    } finally {
      if (load === this.loads) this.loading.set(false);
    }
  }

  private entityGroups(project: ProjectDto): TreeNode[] {
    const groups: { label: string; type: string; count: number; icon: string }[] = [
      { label: 'Stakeholders', type: 'Stakeholders', count: project.stakeholderCount, icon: 'pi pi-users' },
      { label: 'Goals', type: 'Goals', count: project.goalCount, icon: 'pi pi-flag' },
      { label: 'Stories', type: 'Stories', count: project.storyCount, icon: 'pi pi-book' },
      { label: 'Actors', type: 'Actors', count: project.actorCount, icon: 'pi pi-user' },
      { label: 'Scenarios', type: 'Scenarios', count: project.scenarioCount, icon: 'pi pi-list-check' },
      { label: 'Steps', type: 'Steps', count: project.stepCount, icon: 'pi pi-step-forward' },
      { label: 'Use Cases', type: 'Use Cases', count: project.useCaseCount, icon: 'pi pi-sitemap' },
      // #584: elements and relationships together.
      { label: 'Model', type: 'Model', icon: 'pi pi-share-alt',
        count: (project.solutionElementCount ?? 0) + (project.modelRelationshipCount ?? 0) },
      { label: 'Glossary', type: 'Glossary', count: project.glossaryTermCount, icon: 'pi pi-list' },
      { label: 'Dictionary', type: 'Dictionary', count: project.dictionaryWordCount, icon: 'pi pi-language' },
      { label: 'Reports', type: 'Reports', count: project.reportGeneratorCount, icon: 'pi pi-file' },
      { label: 'Open Issues', type: 'OpenIssues', count: -1, icon: 'pi pi-exclamation-circle' },
    ];
    return groups.map(g => ({
      label: g.count >= 0 ? `${g.label} (${g.count})` : g.label,
      icon: g.icon,
      leaf: true,
      data: { type: g.type, projectName: project.name }
    }));
  }
}

/** #609: the URL segment of a project's section, and the tree node type it belongs to. */
const SECTION_TYPES: Record<string, string> = {
  stakeholders: 'Stakeholders', goals: 'Goals', stories: 'Stories', actors: 'Actors',
  scenarios: 'Scenarios', steps: 'Steps', 'use-cases': 'Use Cases', model: 'Model',
  terms: 'Glossary', dictionary: 'Dictionary', reports: 'Reports', 'open-issues': 'OpenIssues',
};

/** #609: the project and the tree node type a URL belongs to, or null for a page the tree doesn't list. */
export function sidebarSection(url: string): { projectName: string; type: string } | null {
  const path = url.split(/[?#]/)[0];
  const segments = path.split('/').filter(s => s.length > 0);
  if (segments[0] !== 'projects' || segments.length < 2 || segments[1] === 'new') return null;
  let projectName: string;
  try {
    projectName = decodeURIComponent(segments[1]);
  } catch {
    return null;
  }
  if (segments.length === 2) return { projectName, type: 'project' };
  const type = SECTION_TYPES[segments[2]];
  return type ? { projectName, type } : null;
}
