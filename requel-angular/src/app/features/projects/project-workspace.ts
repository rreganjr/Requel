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
import { Component, OnInit, computed, signal, ChangeDetectionStrategy, inject, DestroyRef, ElementRef, Injector, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { PROJECT_ANNOTATIONS_FRAGMENT } from '../../shared/entity-routes';
import { DocumentImportService } from '../../core/document-import.service';
import { ImportSessionDto } from '../../models/document-import';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { PageHeaderComponent } from '../../shared/page-header';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { saveProjectXml } from '../../core/download';
import { ProjectDto } from '../../models/project';
import { ProjectCorpusPanelComponent } from './project-corpus-panel';
import { ProjectDomainsPanelComponent } from './project-domains-panel';
import { AnnotationsSectionComponent } from '../../shared/annotations-section';
import { projectApiUrl } from '../../core/api-url';
import { DeleteProjectDialogComponent, DeleteProjectTarget } from './delete-project-dialog';
import { ProjectAssistantsPanelComponent } from './project-assistants-panel';
import { ProjectReferencesComponent } from './project-references';
import { ProjectCoverageComponent } from './project-coverage';
import { ProjectReviewStatusComponent } from './project-review-status';
import { ProjectSearchBoxComponent } from '../search/project-search-box';

interface CountLink {
  label: string;
  segment: string;
  count: number;
  icon: string;
}

/** One row of Needs attention: what is waiting, and where to deal with it. */
export interface AttentionRow {
  key: string;
  icon: string;
  tone: 'warning' | 'info';
  title: string;
  detail: string;
  link: (string | number)[];
  linkLabel: string;
  /** What the link is about, for a screen reader, when several rows share its text. */
  linkAbout?: string;
  testid: string;
}

type ToolPanel = 'assistants' | 'domains' | 'corpus' | 'references' | 'annotations';

/**
 * One entry of Project tools. It goes to a page ({@link segment}), opens a panel under itself
 * ({@link panel}), or, with neither, exports the project. Giving a tool its own page is replacing its
 * panel with a segment.
 */
interface ProjectTool {
  label: string;
  hint: string;
  icon: string;
  testid: string;
  segment?: string;
  panel?: ToolPanel;
}

const PROJECT_TOOLS: ProjectTool[] = [
  { label: 'Import requirements', hint: 'Start from a document or an idea.',
    icon: 'pi pi-file-import', testid: 'workspace-import', segment: 'imports' },
  { label: 'Export project XML', hint: 'Download the whole project.',
    icon: 'pi pi-download', testid: 'project-export' },
  { label: 'Baselines', hint: 'View and compare project snapshots.',
    icon: 'pi pi-history', testid: 'workspace-baselines', segment: 'baselines' },
  { label: 'Assistants', hint: 'Manage checks, AI definitions, and data handling.',
    icon: 'pi pi-sparkles', testid: 'workspace-tool-assistants', panel: 'assistants' },
  { label: 'Domains', hint: 'Add or update project templates.',
    icon: 'pi pi-box', testid: 'workspace-tool-domains', panel: 'domains' },
  { label: 'Corpus analysis', hint: 'Find overlapping or conflicting requirements.',
    icon: 'pi pi-objects-column', testid: 'workspace-tool-corpus', panel: 'corpus' },
  { label: 'References', hint: 'See source documents and their precedence.',
    icon: 'pi pi-link', testid: 'workspace-tool-references', panel: 'references' },
  { label: 'Project notes & issues', hint: 'Read or add project-level annotations.',
    icon: 'pi pi-comment', testid: 'workspace-tool-annotations', panel: 'annotations' },
];

/**
 * The project overview at `/projects/:name` (#154, reworked in #615), top to bottom: what needs
 * attention, review status and traceability coverage, the artifacts, and the project tools. The
 * project editor is at `/projects/:name/edit`.
 *
 * "Recent changes" from the original #128 wish list is intentionally omitted —
 * there is no history/audit source to back it, and a faked feed would mislead.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-workspace',
  standalone: true,
  imports: [RouterLink, ProjectSearchBoxComponent, ProjectCorpusPanelComponent, ProjectDomainsPanelComponent, AnnotationsSectionComponent, ButtonModule, PageHeaderComponent, SubmitErrorComponent, DeleteProjectDialogComponent,
    ProjectAssistantsPanelComponent, ProjectReferencesComponent, ProjectCoverageComponent, ProjectReviewStatusComponent],
  template: `
    <div class="project-workspace" data-testid="project-workspace">
      <header class="ws-header">
        <div class="ws-heading">
          <app-page-header [title]="projectName" />
          @if (project()?.description; as description) {
            <p class="ws-description" data-testid="workspace-description">{{ description }}</p>
          }
        </div>
        <div class="ws-header-side">
          @if (canEditProject() || canDelete()) {
            <div class="ws-header-actions">
              @if (canEditProject()) {
                <a class="p-button" [routerLink]="['/projects', projectName, 'edit']"
                   data-testid="workspace-edit">
                  <i class="pi pi-pencil" aria-hidden="true"></i> Edit project
                </a>
              }
              @if (canDelete()) {
                <p-button label="Delete project" icon="pi pi-trash" severity="danger" [outlined]="true"
                          data-testid="workspace-delete" (onClick)="onDeleteProject()" />
              }
            </div>
          }
          <app-project-search-box class="ws-search" [projectName]="projectName" />
        </div>
      </header>

      <app-submit-error [message]="errorMessage()" testid="workspace-error"
                        [retryable]="true" (retry)="load()" />

      @if (loading()) {
        <p class="ws-loading" data-testid="workspace-loading">Loading project…</p>
      } @else if (project()) {
        <section class="ws-section" aria-labelledby="attention-title" data-testid="workspace-attention">
          <h2 id="attention-title" class="ws-title">Needs attention</h2>
          @if (attention().length > 0) {
            <ul class="ws-card attention-list">
              @for (row of attention(); track row.key) {
                <li class="attention-row" [attr.data-testid]="row.testid">
                  <span class="attention-icon" [class]="'tone-' + row.tone" aria-hidden="true">
                    <i [class]="row.icon"></i>
                  </span>
                  <div class="attention-text">
                    <p class="attention-title">{{ row.title }}</p>
                    <p class="attention-detail">{{ row.detail }}</p>
                  </div>
                  <a class="ws-link" [routerLink]="row.link" [attr.data-testid]="row.testid + '-link'"
                     [attr.aria-label]="row.linkAbout ? row.linkLabel + ': ' + row.linkAbout : null">
                    {{ row.linkLabel }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
                  </a>
                </li>
              }
            </ul>
          } @else if (importsLoaded()) {
            <p class="ws-quiet" data-testid="workspace-attention-empty">Nothing needs your attention.</p>
          }
        </section>

        <app-project-review-status [projectName]="projectName" [summary]="project()?.reviewSummary" />

        <app-project-coverage [projectName]="projectName" />

        <section class="ws-section" aria-labelledby="artifacts-title">
          <h2 id="artifacts-title" class="ws-title">Artifacts</h2>
          <ul class="ws-card cell-grid artifact-grid" data-testid="workspace-artifacts">
            @for (c of counts(); track c.segment) {
              <li>
                <a class="cell artifact-link" [routerLink]="['/projects', projectName, c.segment]"
                   [attr.data-testid]="'count-' + c.segment">
                  <i class="cell-icon" [class]="c.icon" aria-hidden="true"></i>
                  <span class="cell-label">{{ c.label }}</span>
                  <span class="artifact-count">{{ c.count }}</span>
                  <i class="pi pi-chevron-right cell-chevron" aria-hidden="true"></i>
                </a>
              </li>
            }
          </ul>
        </section>

        <section class="ws-section" aria-labelledby="tools-title">
          <h2 id="tools-title" class="ws-title">Project tools</h2>
          <app-submit-error [message]="exportError()" testid="project-export-error"
                            [retryable]="true" (retry)="onExport()" />
          <ul class="ws-card cell-grid tool-grid" data-testid="workspace-tools">
            @for (t of tools; track t.testid) {
              <li>
                @if (t.segment) {
                  <a class="cell" [routerLink]="['/projects', projectName, t.segment]" [attr.data-testid]="t.testid">
                    <i class="cell-icon" [class]="t.icon" aria-hidden="true"></i>
                    <span class="cell-label"><span class="tool-name">{{ t.label }}</span>
                      <span class="tool-hint">{{ t.hint }}</span></span>
                    <i class="pi pi-chevron-right cell-chevron" aria-hidden="true"></i>
                  </a>
                } @else if (t.panel) {
                  <button type="button" class="cell" [attr.data-testid]="t.testid"
                          [attr.aria-expanded]="isOpen(t.panel)"
                          [attr.aria-controls]="isMounted(t.panel) ? 'tool-panel-' + t.panel : null"
                          (click)="toggleTool(t.panel)">
                    <i class="cell-icon" [class]="t.icon" aria-hidden="true"></i>
                    <span class="cell-label"><span class="tool-name">{{ t.label }}</span>
                      <span class="tool-hint">{{ t.hint }}</span></span>
                    <i class="pi cell-chevron" [class.pi-chevron-down]="!isOpen(t.panel)"
                       [class.pi-chevron-up]="isOpen(t.panel)" aria-hidden="true"></i>
                  </button>
                } @else {
                  <button type="button" class="cell" [attr.data-testid]="t.testid"
                          [attr.aria-disabled]="exporting()" (click)="onExport()">
                    <i class="cell-icon" [class]="exporting() ? 'pi pi-spinner pi-spin' : t.icon" aria-hidden="true"></i>
                    <span class="cell-label"><span class="tool-name">{{ t.label }}</span>
                      <span class="tool-hint">{{ exporting() ? 'Preparing the download…' : t.hint }}</span></span>
                  </button>
                }
              </li>
              <!-- A panel is created when its entry is first opened, and then only hidden, so closing one
                   keeps what was typed or reported in it. -->
              @if (t.panel && isMounted(t.panel)) {
                <li class="tool-panel" [id]="'tool-panel-' + t.panel" [hidden]="!isOpen(t.panel)">
                  @switch (t.panel) {
                    @case ('assistants') {
                      <app-project-assistants-panel [projectName]="projectName" [canEdit]="canEditProject()"
                                                    [canAnalyze]="canAnalyze()"
                                                    [canManageDefinitions]="canManageDefinitions()" />
                    }
                    @case ('domains') {
                      <app-project-domains-panel [projectName]="projectName" [canEdit]="canAnalyze()"
                                                 (changed)="refreshAfterDomain()" />
                    }
                    @case ('corpus') {
                      @if (project()?.id; as id) {
                        <app-project-corpus-panel [projectName]="projectName" [projectId]="id"
                                                  [canAnalyze]="canAnalyze()" />
                      }
                    }
                    @case ('references') { <app-project-references [projectName]="projectName" /> }
                    @case ('annotations') {
                      @if (project()?.id; as id) {
                        <!-- #516: notes and issues on the project itself, such as a domain's questions
                             (#515): each answer's Choose adds what it brings. -->
                        <section data-testid="workspace-project-annotations" id="annotations"
                                 aria-label="Notes and issues on the project">
                          <app-annotations-section #projectAnnotations [projectName]="projectName"
                                                   entityType="Project" [entityId]="id"
                                                   (resolved)="refreshAfterDomain()" />
                        </section>
                      }
                    }
                  }
                </li>
              }
            }
          </ul>
        </section>
      }
    </div>

    @if (deleteVisible()) {
      <app-delete-project-dialog [project]="deleteTarget()"
                                 [visible]="deleteVisible()" (visibleChange)="deleteVisible.set($event)"
                                 (deleted)="onProjectDeleted()" />
    }
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; }
    .ws-header {
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
      gap: var(--rq-space-3) var(--rq-space-6); margin-bottom: var(--rq-space-6);
    }
    /* The page's title is the project's name, so it is larger here than on the pages inside it. */
    .ws-heading { --rq-text-page-title-size: 2rem; flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; }
    .ws-description { max-width: 70ch; margin-top: var(--rq-space-2); white-space: pre-line;
      color: var(--p-text-secondary-color); font-size: var(--rq-font-size-md); line-height: 1.5; }
    .ws-header-side { display: flex; flex-direction: column; align-items: flex-end; gap: var(--rq-space-2);
      margin-left: auto; }
    .ws-header-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    /* #519: a link styled as a button; without this it kept the link underline, unlike the
       Delete button beside it. */
    .ws-header-actions a.p-button { text-decoration: none; gap: var(--rq-space-2); }

    .ws-section { margin-bottom: var(--rq-space-6); }
    .ws-title { margin: 0; font-size: var(--rq-text-section-title-size);
      font-weight: var(--rq-text-section-title-weight); line-height: var(--rq-text-section-title-line);
      color: var(--rq-text-heading-color); }
    .ws-section > .ws-title { margin-bottom: var(--rq-space-3); font-size: 1.25rem; }
    .ws-loading, .ws-quiet { color: var(--p-text-secondary-color); }
    .ws-card { background: var(--rq-card-bg); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-lg); overflow: hidden; }
    .ws-link { display: inline-flex; align-items: center; gap: var(--rq-space-2); padding: 0; border: 0;
      background: none; font: inherit; font-weight: var(--rq-font-weight-semibold); text-decoration: none;
      min-height: var(--rq-target-min); color: var(--p-primary-color); cursor: pointer; }
    .ws-link:hover { text-decoration: underline; }
    .ws-link .pi { font-size: 0.85em; }

    .attention-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3);
      padding: var(--rq-space-3) var(--rq-space-4); }
    .attention-row + .attention-row { border-top: 1px solid var(--rq-card-border); }
    .attention-icon { display: inline-flex; align-items: center; justify-content: center; flex: none;
      width: 2.25rem; height: 2.25rem; border-radius: var(--rq-radius-md); }
    .tone-warning { background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg); }
    .tone-info { background: var(--rq-tag-info-bg); color: var(--rq-tag-info-fg); }
    .attention-text { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
    .attention-title { font-weight: var(--rq-font-weight-semibold); }
    .attention-detail { color: var(--p-text-secondary-color); }

    /* Cells share their borders: each draws its right and bottom one, and the card cuts off the outermost. */
    .cell-grid { display: grid; }
    .artifact-grid { grid-template-columns: repeat(auto-fill, minmax(max(13rem, 33%), 1fr)); }
    .tool-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, max(19rem, 50%)), 1fr));
      grid-auto-flow: dense; }
    .cell-grid > li { min-width: 0; margin: 0 -1px -1px 0; border: solid var(--rq-card-border);
      border-width: 0 1px 1px 0; }
    .cell { display: flex; align-items: center; gap: var(--rq-space-3); box-sizing: border-box;
      width: 100%; height: 100%; min-height: 2.75rem; padding: var(--rq-space-2) var(--rq-space-4); border: 0;
      background: none; font: inherit; text-align: left; text-decoration: none; color: var(--p-text-color);
      cursor: pointer; }
    .cell:hover { background: color-mix(in srgb, var(--p-primary-color) 7%, var(--rq-card-bg)); }
    .cell:focus-visible { outline-offset: -2px; }
    .cell-icon { flex: none; color: var(--p-text-secondary-color); }
    .cell-label { flex: 1 1 auto; min-width: 0; }
    .cell-chevron { flex: none; font-size: 0.75rem; color: var(--p-text-secondary-color); }
    .artifact-count { font-weight: var(--rq-font-weight-semibold); }
    .tool-name, .tool-hint { display: block; }
    .tool-name { font-weight: var(--rq-font-weight-semibold); }
    .tool-hint { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    /* An open panel takes the whole row under its entry; dense flow keeps the entry beside it in place. */
    .cell-grid > .tool-panel { grid-column: 1 / -1; padding: var(--rq-space-4); background: var(--rq-canvas-bg); }

    @media (max-width: 40rem) {
      .ws-header-side { align-items: stretch; flex: 1 1 100%; }
    }
  `]
})
export class ProjectWorkspaceComponent implements OnInit {
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly project = signal<ProjectDto | null>(null);
  readonly openIssueCount = signal(0);
  readonly mustResolveCount = signal(0);
  /** The open issues couldn't be read, so their count isn't known; it is not zero. */
  readonly openIssuesFailed = signal(false);
  // #276: derived from the service signal rather than set once after the load. The defensive
  // property of the old loadCanDelete() survives for free — if the permission fetch fails,
  // _permissions() stays null and this reads false, hiding the action rather than blanking the
  // workspace.
  readonly canDelete = computed(() => this.permissionService.canDelete('Project'));
  // #268: the Assistants panel. Switching an assistant is a project edit; re-running analysis
  // writes issues, so it needs Annotation[Edit]. Both read false until permissions load.
  readonly canEditProject = computed(() => this.permissionService.canEdit('Project'));
  readonly canAnalyze = computed(() => this.permissionService.canEdit('Annotation'));
  // #264: authoring the project's AI definitions
  readonly canManageDefinitions = computed(() =>
    this.permissionService.canEdit('AssistantDefinition'));
  readonly deleteTarget = signal<DeleteProjectTarget | null>(null);
  readonly deleteVisible = signal(false);
  readonly exporting = signal(false);
  readonly exportError = signal<string | null>(null);
  readonly tools = PROJECT_TOOLS;
  projectName = '';

  private readonly destroyRef = inject(DestroyRef);

  readonly counts = computed<CountLink[]>(() => {
    const p = this.project();
    if (!p) return [];
    return [
      { label: 'Goals', segment: 'goals', count: p.goalCount, icon: 'pi pi-flag' },
      { label: 'Stories', segment: 'stories', count: p.storyCount, icon: 'pi pi-book' },
      { label: 'Use cases', segment: 'use-cases', count: p.useCaseCount, icon: 'pi pi-sitemap' },
      { label: 'Stakeholders', segment: 'stakeholders', count: p.stakeholderCount, icon: 'pi pi-users' },
      { label: 'Actors', segment: 'actors', count: p.actorCount, icon: 'pi pi-user' },
      { label: 'Scenarios', segment: 'scenarios', count: p.scenarioCount, icon: 'pi pi-list-check' },
      { label: 'Steps', segment: 'steps', count: p.stepCount, icon: 'pi pi-step-forward' },
      { label: 'Model', segment: 'model', icon: 'pi pi-share-alt',
        count: (p.solutionElementCount ?? 0) + (p.modelRelationshipCount ?? 0) },
      { label: 'Glossary', segment: 'terms', count: p.glossaryTermCount, icon: 'pi pi-list' },
      { label: 'Dictionary', segment: 'dictionary', count: p.dictionaryWordCount, icon: 'pi pi-language' },
      { label: 'Reports', segment: 'reports', count: p.reportGeneratorCount, icon: 'pi pi-file' },
    ];
  });

  /** #615: open issues, then the imports waiting on the user (#609), then what a new project lacks. */
  readonly attention = computed<AttentionRow[]>(() => {
    const p = this.project();
    if (!p) return [];
    const rows: AttentionRow[] = [];
    const issuesLink = { link: ['/projects', this.projectName, 'open-issues'], linkLabel: 'View open issues',
      key: 'issues', icon: 'pi pi-exclamation-circle', testid: 'workspace-open-issues' };
    const open = this.openIssueCount();
    const blocking = this.mustResolveCount();
    if (this.openIssuesFailed()) {
      rows.push({ ...issuesLink, tone: 'warning', title: "Open issues couldn't be counted",
        detail: 'The list may still open.' });
    } else if (blocking > 0) {
      rows.push({ ...issuesLink, tone: 'warning', title: plural(blocking, 'blocking issue'),
        detail: `${plural(open, 'open issue')} across the project` });
    } else if (open > 0) {
      rows.push({ ...issuesLink, tone: 'info', title: plural(open, 'open issue'), detail: 'None is blocking.' });
    }
    this.imports()
      .filter(s => s.status === 'READY' && (changedPending(s) > 0 || changedAccepted(s) > 0))
      .forEach(s => rows.push({ ...importAttention(s), key: `import-${s.id}`, icon: 'pi pi-file-import', tone: 'info',
        link: ['/projects', this.projectName, 'imports', s.id], testid: 'workspace-import-row' }));
    if (p.goalCount === 0) {
      rows.push({ key: 'first-goal', icon: 'pi pi-flag', tone: 'info', title: 'Add your first goal',
        detail: 'Goals say what the project is for.', link: ['/projects', this.projectName, 'goals'],
        linkLabel: 'Go to goals', testid: 'workspace-first-goal' });
    }
    if (p.stakeholderCount === 0) {
      rows.push({ key: 'first-stakeholder', icon: 'pi pi-users', tone: 'info', title: 'Add a stakeholder',
        detail: 'Stakeholders are the people the goals belong to.',
        link: ['/projects', this.projectName, 'stakeholders'],
        linkLabel: 'Go to stakeholders', testid: 'workspace-first-stakeholder' });
    }
    return rows;
  });

  /** The tool panels created so far, and the ones showing. */
  private readonly mountedPanels = signal<ReadonlySet<ToolPanel>>(new Set());
  private readonly openPanels = signal<ReadonlySet<ToolPanel>>(new Set());

  constructor(
    private readonly route: ActivatedRoute,
    private readonly projectService: ProjectService,
    private readonly permissionService: PermissionService,
    private readonly router: Router,
    private readonly http: HttpClient,
  ) {}

  private readonly host = inject(ElementRef);
  private readonly injector = inject(Injector);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.projectName = params.get('name') ?? '';
      this.mountedPanels.set(new Set());
      this.openPanels.set(new Set());
      this.exportError.set(null);
      void this.load();
    });
  }

  async load(): Promise<void> {
    if (!this.projectName) return;
    const name = this.projectName;
    this.loading.set(true);
    this.project.set(null);
    this.errorMessage.set(null);
    void this.loadImports(); // on its own, so it doesn't hold up the page
    try {
      const [project, issues] = await Promise.all([
        this.projectService.getProject(name),
        this.loadOpenIssues(name),
        this.ensurePermissionsLoaded(),
      ]);
      if (name !== this.projectName) return; // another project was opened meanwhile
      this.project.set(project);
      this.setOpenIssues(issues);
    } catch {
      if (name !== this.projectName) return;
      this.errorMessage.set('Failed to load the project workspace.');
    }
    this.loading.set(false);
    if (this.route.snapshot?.fragment === PROJECT_ANNOTATIONS_FRAGMENT) {
      this.openTool('annotations');
      this.scrollToFragment();
    }
  }

  isOpen(panel: ToolPanel): boolean {
    return this.openPanels().has(panel);
  }

  isMounted(panel: ToolPanel): boolean {
    return this.mountedPanels().has(panel);
  }

  openTool(panel: ToolPanel): void {
    this.mountedPanels.update(panels => new Set(panels).add(panel));
    this.openPanels.update(panels => new Set(panels).add(panel));
  }

  toggleTool(panel: ToolPanel): void {
    if (!this.isOpen(panel)) {
      this.openTool(panel);
      return;
    }
    this.openPanels.update(panels => new Set([...panels].filter(p => p !== panel)));
  }

  /**
   * Downloads the project's XML. Through HttpClient, so the request carries the token: opening the
   * export's URL would be an unauthenticated navigation, refused with a 401.
   */
  async onExport(): Promise<void> {
    if (this.exporting()) return;
    const name = this.projectName;
    this.exporting.set(true);
    this.exportError.set(null);
    try {
      saveProjectXml(await this.projectService.downloadProjectXml(name), name);
    } catch (err) {
      if (name === this.projectName) {
        this.exportError.set(`Export failed: ${err instanceof Error ? err.message : 'Failed to export project'}`);
      }
    } finally {
      this.exporting.set(false);
    }
  }

  /**
   * #609: a link to the project's own issues (Open issues, search) carries #annotations. The
   * router's anchor scrolling scrolls the window, which doesn't scroll here: main-content does.
   */
  private scrollToFragment(): void {
    // #614: the section renders after the load, a frame or more later; look for it until it's
    // there (about 2 s at most), then scroll to it.
    const host = this.host.nativeElement as HTMLElement;
    let tries = 0;
    const look = () => {
      const section = host.querySelector('#' + PROJECT_ANNOTATIONS_FRAGMENT);
      if (section) {
        this.holdScroll(host, section);
      } else if (++tries < SCROLL_TRIES) {
        setTimeout(look, SCROLL_RETRY_MS);
      }
    };
    setTimeout(look);
  }

  /**
   * #614 (rc4): the panels above the annotations load on their own and grow after the section
   * appears, so a single scroll lands while the page is still too short to scroll and the
   * annotations end up below the fold. Scroll again each time the overview grows, until the user
   * scrolls or SCROLL_HOLD_MS has passed.
   */
  private holdScroll(host: HTMLElement, section: Element): void {
    const scroll = () => section.scrollIntoView?.({ block: 'start' });
    scroll();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(scroll);
    observer.observe(host);
    const userInput = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      observer.disconnect();
      clearTimeout(timer);
      userInput.forEach(type => window.removeEventListener(type, stop, true));
    };
    userInput.forEach(type => window.addEventListener(type, stop, { capture: true, passive: true }));
    const timer = setTimeout(stop, SCROLL_HOLD_MS);
    this.destroyRef.onDestroy(stop);
  }

  /** The project's import sessions; {@link attention} picks the ones waiting on the user (#609). */
  readonly imports = signal<ImportSessionDto[]>([]);
  /** False until the imports are in, or have failed, so "nothing needs your attention" isn't said early. */
  readonly importsLoaded = signal(false);

  private async loadImports(): Promise<void> {
    const name = this.projectName;
    this.imports.set([]);
    this.importsLoaded.set(false);
    let sessions: ImportSessionDto[] = [];
    try {
      const list = await this.injector.get(DocumentImportService).list(name);
      if (Array.isArray(list)) sessions = list;
    } catch {
      // none to show
    }
    if (name !== this.projectName) return;
    this.imports.set(sessions);
    this.importsLoaded.set(true);
  }

  private readonly projectCoverage = viewChild(ProjectCoverageComponent);

  /** #516: the project's own notes and issues, reloaded when a domain adds questions. */
  private readonly projectAnnotations = viewChild<AnnotationsSectionComponent>('projectAnnotations');

  /**
   * #516: a domain was added: its entities change the counts and the coverage, and its questions are
   * open issues. Quietly, so the panels (and the domains panel's message) stay where they are.
   */
  async refreshAfterDomain(): Promise<void> {
    const name = this.projectName;
    this.projectAnnotations()?.reload();
    void this.projectCoverage()?.load(true);
    try {
      const [project, issues] = await Promise.all([
        this.projectService.getProject(name),
        this.loadOpenIssues(name),
      ]);
      if (name !== this.projectName) return;
      this.project.set(project);
      this.setOpenIssues(issues);
    } catch {
      // the next load shows them
    }
  }

  onDeleteProject(): void {
    const project = this.project();
    if (!project) return;
    this.deleteTarget.set({ name: project.name, version: project.version });
    this.deleteVisible.set(true);
  }

  onProjectDeleted(): void {
    this.router.navigate(['/projects']);
  }

  /**
   * Load this project's permissions so the derived controls have something to read (#276 —
   * previously this also returned the value, which is now a computed). Defensive: a permissions
   * hiccup leaves the cache empty, so canDelete reads false and the Delete action stays hidden
   * rather than blanking the whole workspace (mirrors how open-issues degrades).
   */
  private async ensurePermissionsLoaded(): Promise<void> {
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch {
      // Leave permissions unloaded; every derived control reads false.
    }
  }

  /** The open issues, or null when they can't be read: a secondary panel, so the page still shows. */
  private async loadOpenIssues(name: string): Promise<{ mustBeResolved: boolean }[] | null> {
    try {
      return await firstValueFrom(
        this.http.get<{ mustBeResolved: boolean }[]>(projectApiUrl(name, 'open-issues')),
      );
    } catch {
      return null;
    }
  }

  private setOpenIssues(issues: { mustBeResolved: boolean }[] | null): void {
    this.openIssuesFailed.set(issues === null);
    this.openIssueCount.set(issues?.length ?? 0);
    this.mustResolveCount.set(issues?.filter(i => i.mustBeResolved).length ?? 0);
  }
}

function plural(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

/** #614: how often, and how long, the overview looks for its annotations section to scroll to. */
const SCROLL_TRIES = 40;
const SCROLL_RETRY_MS = 50;
/** #614 (rc4): how long the overview keeps the annotations in view while the panels above them load. */
const SCROLL_HOLD_MS = 3000;

/** #614: pending candidates that would change something; an unchanged one waits on nothing. */
export function changedPending(s: ImportSessionDto): number {
  return Math.max(0, s.pending - (s.unchangedPending ?? 0));
}

/** #614: accepted candidates, not applied yet, that would change something. */
export function changedAccepted(s: ImportSessionDto): number {
  return Math.max(0, s.accepted - (s.unchangedAccepted ?? 0));
}

/** #609: what an import waiting on the user says on the overview: ready to review, or left to apply. */
export function importAttention(s: ImportSessionDto):
    Pick<AttentionRow, 'title' | 'detail' | 'linkLabel' | 'linkAbout'> {
  const subject = s.mode === 'PROPOSE' ? 'Draft from your idea' : s.mode === 'MODEL' ? 'Proposed model' : 'Import';
  const accepted = changedAccepted(s);
  if (accepted > 0) {
    return { title: `${subject} not applied yet`, linkLabel: 'Apply import', linkAbout: s.sourceTitle,
      detail: `${s.sourceTitle} · ${plural(accepted, 'accepted candidate')} to apply` };
  }
  return { title: `${subject} ready to review`, linkLabel: 'Review import', linkAbout: s.sourceTitle,
    detail: `${s.sourceTitle} · ${plural(changedPending(s), 'candidate')} pending` };
}
