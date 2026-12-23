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
import { BadgeModule } from '@openng/optimus-ui/badge';
import { PageHeaderComponent } from '../../shared/page-header';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectDto } from '../../models/project';
import { ProjectCorpusPanelComponent } from './project-corpus-panel';
import { ProjectDomainsPanelComponent } from './project-domains-panel';
import { AnnotationsSectionComponent } from '../../shared/annotations-section';
import { projectApiUrl } from '../../core/api-url';
import { DeleteProjectDialogComponent, DeleteProjectTarget } from './delete-project-dialog';
import { ProjectAssistantsPanelComponent } from './project-assistants-panel';
import { ProjectReferencesComponent } from './project-references';
import { ProjectSearchBoxComponent } from '../search/project-search-box';

interface CountCard {
  label: string;
  segment: string;
  count: number;
  icon: string;
}

interface NextAction {
  label: string;
  link: (string | number)[];
}

/**
 * Project workspace overview (#154, the former #128 IA scope). The landing page
 * for a project at `/projects/:name`: artifact counts (each a link into that
 * section), an open-issues summary, derived next actions, (#268) the project's
 * assistants, and (#273) its references. The project
 * editor moved to `/projects/:name/edit`.
 *
 * "Recent changes" from the original #128 wish list is intentionally omitted —
 * there is no history/audit source to back it, and a faked feed would mislead.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-workspace',
  standalone: true,
  imports: [RouterLink, ProjectSearchBoxComponent, ProjectCorpusPanelComponent, ProjectDomainsPanelComponent, AnnotationsSectionComponent, ButtonModule, BadgeModule, PageHeaderComponent, SubmitErrorComponent, DeleteProjectDialogComponent,
    ProjectAssistantsPanelComponent, ProjectReferencesComponent],
  template: `
    <div class="project-workspace" data-testid="project-workspace">
      <div class="ws-header">
        <app-page-header [title]="projectName" eyebrow="Project" />
        <div class="ws-header-actions">
          <app-project-search-box class="ws-search" [projectName]="projectName" />
          <a class="p-button p-button-outlined" [routerLink]="['/projects', projectName, 'traceability']"
             data-testid="workspace-traceability">
            <i class="pi pi-sitemap" aria-hidden="true"></i> Traceability
          </a>
          <a class="p-button p-button-outlined" [routerLink]="['/projects', projectName, 'baselines']"
             data-testid="workspace-baselines">
            <i class="pi pi-history" aria-hidden="true"></i> Baselines
          </a>
          <a class="p-button p-button-outlined" [routerLink]="['/projects', projectName, 'imports']"
             data-testid="workspace-import">
            <i class="pi pi-file-import" aria-hidden="true"></i> Import
          </a>
          <a class="p-button p-button-outlined" [routerLink]="['/projects', projectName, 'edit']"
             data-testid="workspace-edit">
            <i class="pi pi-pencil" aria-hidden="true"></i> Edit project
          </a>
          @if (canDelete()) {
            <p-button label="Delete project" icon="pi pi-trash" severity="danger" [outlined]="true"
                      data-testid="workspace-delete" (onClick)="onDeleteProject()" />
          }
        </div>
      </div>

      <app-submit-error [message]="errorMessage()" testid="workspace-error"
                        [retryable]="true" (retry)="load()" />

      @if (loading()) {
        <p class="ws-loading" data-testid="workspace-loading">Loading project…</p>
      } @else if (project()) {
        <!-- #609: drafts and imports waiting on the user, wherever they left them. -->
        @for (b of importBanners(); track b.id) {
          <p class="ws-import-banner" role="status" data-testid="workspace-import-banner">
            <i class="pi pi-inbox" aria-hidden="true"></i>
            <span>{{ b.text }}</span>
            <a [routerLink]="['/projects', projectName, 'imports', b.id]" data-testid="workspace-import-banner-link">Review it</a>
          </p>
        }
        <section aria-label="Artifact counts" class="count-grid">
          @for (c of counts(); track c.segment) {
            <a class="count-card" [routerLink]="['/projects', projectName, c.segment]"
               [attr.data-testid]="'count-' + c.segment">
              <i class="count-icon {{ c.icon }}" aria-hidden="true"></i>
              <span class="count-value">{{ c.count }}</span>
              <span class="count-label">{{ c.label }}</span>
            </a>
          }
        </section>

        <div class="ws-columns">
          <section aria-label="Open issues" class="ws-panel" data-testid="workspace-open-issues">
            <div class="ws-panel-head">
              <h2 class="ws-panel-title">Open issues</h2>
              @if (mustResolveCount() > 0) {
                <p-badge [value]="mustResolveCount().toString()" severity="danger"
                         data-testid="workspace-must-resolve" />
              }
            </div>
            @if (openIssueCount() === 0) {
              <p class="ws-empty">No open issues.</p>
            } @else {
              <p class="ws-count-line">
                {{ openIssueCount() }} open{{ mustResolveCount() > 0 ? ', ' + mustResolveCount() + ' must be resolved' : '' }}.
              </p>
            }
            <a class="ws-panel-link" [routerLink]="['/projects', projectName, 'open-issues']">
              View open issues →
            </a>
          </section>

          @if (reviewRows().length > 0) {
            <section aria-label="Review status" class="ws-panel" data-testid="workspace-review">
              <h2 class="ws-panel-title">Review status</h2>
              <p class="ws-count-line" data-testid="workspace-review-totals">
                {{ reviewTotals().approved }} approved, {{ reviewTotals().inReview }} in review,
                {{ reviewTotals().draft }} draft{{ reviewTotals().changed > 0 ? '; ' + reviewTotals().changed + ' changed since approval' : '' }}.
              </p>
              <ul class="ws-review-rows">
                @for (r of reviewRows(); track r.key) {
                  <li [attr.data-testid]="'workspace-review-' + r.key">
                    <a [routerLink]="['/projects', projectName, r.segment]">{{ r.label }}</a>:
                    {{ r.approved }} approved, {{ r.inReview }} in review, {{ r.draft }} draft
                    @if (r.changed > 0) {
                      · <a [routerLink]="['/projects', projectName, r.segment]" [queryParams]="{ review: 'Changed' }"
                           class="ws-review-changed">{{ r.changed }} changed</a>
                    }
                  </li>
                }
              </ul>
            </section>
          }

          <section aria-label="Next actions" class="ws-panel" data-testid="workspace-next-actions">
            <h2 class="ws-panel-title">Next actions</h2>
            @if (nextActions().length === 0) {
              <p class="ws-empty">You're all set — nothing needs attention.</p>
            } @else {
              <ul class="ws-actions">
                @for (a of nextActions(); track a.label) {
                  <li><a [routerLink]="a.link">{{ a.label }}</a></li>
                }
              </ul>
            }
          </section>

          <app-project-assistants-panel [projectName]="projectName" [canEdit]="canEditProject()"
                                        [canAnalyze]="canAnalyze()"
                                        [canManageDefinitions]="canManageDefinitions()" />

          <app-project-domains-panel [projectName]="projectName" [canEdit]="canAnalyze()"
                                     (changed)="refreshAfterDomain()" />

          @if (project()?.id; as id) {
            <app-project-corpus-panel [projectName]="projectName" [projectId]="id"
                                      [canAnalyze]="canAnalyze()" />
          }
        </div>

        <app-project-references [projectName]="projectName" />

        @if (project()?.id; as id) {
          <!-- #516: notes and issues on the project itself, such as a domain's questions (#515):
               each answer's Choose adds what it brings. -->
          <section class="ws-project-annotations" data-testid="workspace-project-annotations"
                   id="annotations" aria-label="Notes and issues on the project">
            <app-annotations-section #projectAnnotations [projectName]="projectName"
                                     entityType="Project" [entityId]="id"
                                     (resolved)="refreshAfterDomain()" />
          </section>
        }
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
    .ws-project-annotations { margin-top: var(--rq-space-6); }
    .ws-header {
      display: flex; align-items: flex-start; justify-content: space-between;
      gap: var(--rq-space-4); margin-bottom: var(--rq-space-6);
    }
    .ws-header-actions { display: flex; align-items: center; flex-wrap: wrap; gap: var(--rq-space-2); }
    .ws-search { flex: 1 1 16rem; min-width: 12rem; }
    /* #519: a link styled as a button; without this it kept the link underline, unlike the
       Delete button beside it. */
    .ws-header-actions a.p-button { text-decoration: none; gap: var(--rq-space-2); }
    .count-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
      gap: var(--rq-space-4); margin-bottom: var(--rq-space-6);
    }
    .count-card {
      display: flex; flex-direction: column; align-items: flex-start; gap: var(--rq-space-1);
      padding: var(--rq-card-pad);
      background: var(--rq-card-bg); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-card-radius); box-shadow: var(--rq-card-shadow);
      text-decoration: none; color: var(--p-text-color); transition: border-color 0.12s;
    }
    .count-card:hover { border-color: var(--p-primary-color); }
    .count-icon { color: var(--p-primary-color); font-size: 1.1rem; }
    .count-value { font-size: var(--rq-font-size-xl); font-weight: var(--rq-font-weight-bold); }
    .count-label { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .ws-columns {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--rq-space-4);
    }
    .ws-panel {
      padding: var(--rq-card-pad); background: var(--rq-card-bg);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-card-radius);
      box-shadow: var(--rq-card-shadow);
    }
    .ws-panel-head { display: flex; align-items: center; gap: var(--rq-space-2); }
    .ws-panel-title { margin: 0 0 var(--rq-space-2); font-size: var(--rq-font-size-lg); }
    .ws-empty, .ws-count-line { color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-2); }
    .ws-actions { margin: 0; padding-left: var(--rq-space-4); display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .ws-review-rows { margin: 0 0 var(--rq-space-2); padding-left: var(--rq-space-4);
      font-size: var(--rq-font-size-sm); }
    .ws-review-changed { color: var(--rq-tag-warning-fg); }
    .ws-panel-link { text-decoration: none; color: var(--p-primary-color); font-size: var(--rq-font-size-sm); }
    .ws-loading { color: var(--p-text-secondary-color); }
    .ws-import-banner { display: flex; align-items: center; gap: var(--rq-space-2); margin: 0 0 var(--rq-space-3);
      padding: var(--rq-space-2) var(--rq-space-3); border: 1px solid var(--rq-tag-info-border, var(--p-content-border-color));
      border-radius: var(--p-border-radius-md); background: var(--p-content-background); }
  `]
})
export class ProjectWorkspaceComponent implements OnInit {
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly project = signal<ProjectDto | null>(null);
  readonly openIssueCount = signal(0);
  readonly mustResolveCount = signal(0);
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
  projectName = '';

  private readonly destroyRef = inject(DestroyRef);

  /** #501: the review counts per type, in the counts' order, each linking to its list. */
  readonly reviewRows = computed(() => {
    const summary = this.project()?.reviewSummary;
    if (!summary) return [];
    const where: Record<string, { label: string; segment: string; key?: string }> = {
      Goal: { label: 'Goals', segment: 'goals' },
      Story: { label: 'Stories', segment: 'stories' },
      Actor: { label: 'Actors', segment: 'actors' },
      Scenario: { label: 'Scenarios', segment: 'scenarios' },
      UseCase: { label: 'Use cases', segment: 'use-cases' },
      GlossaryTerm: { label: 'Glossary', segment: 'terms' },
      // #584: both live on the Model page.
      SolutionElement: { label: 'Solution elements', segment: 'model', key: 'model-elements' },
      ModelRelationship: { label: 'Relationships', segment: 'model', key: 'model-relationships' },
    };
    const order = ['Goal', 'Story', 'Actor', 'Scenario', 'UseCase', 'GlossaryTerm', 'SolutionElement',
      'ModelRelationship'];
    return [...summary.types]
      .filter(t => where[t.entityType] && t.draft + t.inReview + t.approved > 0)
      .sort((a, b) => order.indexOf(a.entityType) - order.indexOf(b.entityType))
      .map(t => ({ ...where[t.entityType], key: where[t.entityType].key ?? where[t.entityType].segment,
                   draft: t.draft, inReview: t.inReview,
                   approved: t.approved, changed: t.changedSinceApproval }));
  });

  readonly reviewTotals = computed(() => this.reviewRows().reduce(
    (sum, r) => ({ draft: sum.draft + r.draft, inReview: sum.inReview + r.inReview,
                   approved: sum.approved + r.approved, changed: sum.changed + r.changed }),
    { draft: 0, inReview: 0, approved: 0, changed: 0 }));

  readonly counts = computed<CountCard[]>(() => {
    const p = this.project();
    if (!p) return [];
    return [
      { label: 'Stakeholders', segment: 'stakeholders', count: p.stakeholderCount, icon: 'pi pi-users' },
      { label: 'Goals', segment: 'goals', count: p.goalCount, icon: 'pi pi-flag' },
      { label: 'Stories', segment: 'stories', count: p.storyCount, icon: 'pi pi-book' },
      { label: 'Actors', segment: 'actors', count: p.actorCount, icon: 'pi pi-user' },
      { label: 'Scenarios', segment: 'scenarios', count: p.scenarioCount, icon: 'pi pi-list-check' },
      { label: 'Steps', segment: 'steps', count: p.stepCount, icon: 'pi pi-step-forward' },
      { label: 'Use cases', segment: 'use-cases', count: p.useCaseCount, icon: 'pi pi-sitemap' },
      { label: 'Model', segment: 'model', icon: 'pi pi-share-alt',
        count: (p.solutionElementCount ?? 0) + (p.modelRelationshipCount ?? 0) },
      { label: 'Glossary', segment: 'terms', count: p.glossaryTermCount, icon: 'pi pi-list' },
      { label: 'Dictionary', segment: 'dictionary', count: p.dictionaryWordCount, icon: 'pi pi-language' },
      { label: 'Reports', segment: 'reports', count: p.reportGeneratorCount, icon: 'pi pi-file' },
    ];
  });

  readonly nextActions = computed<NextAction[]>(() => {
    const p = this.project();
    if (!p) return [];
    const actions: NextAction[] = [];
    if (this.mustResolveCount() > 0) {
      actions.push({
        label: `Resolve ${this.mustResolveCount()} blocking issue${this.mustResolveCount() === 1 ? '' : 's'}`,
        link: ['/projects', this.projectName, 'open-issues'],
      });
    }
    if (p.goalCount === 0) {
      actions.push({ label: 'Add your first goal', link: ['/projects', this.projectName, 'goals'] });
    }
    if (p.stakeholderCount === 0) {
      actions.push({ label: 'Add a stakeholder', link: ['/projects', this.projectName, 'stakeholders'] });
    }
    return actions;
  });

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
      void this.load();
    });
  }

  async load(): Promise<void> {
    if (!this.projectName) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const [project, issues] = await Promise.all([
        this.projectService.getProject(this.projectName),
        this.loadOpenIssues(),
        this.ensurePermissionsLoaded(),
      ]);
      this.project.set(project);
      this.openIssueCount.set(issues.length);
      this.mustResolveCount.set(issues.filter(i => i.mustBeResolved).length);
    } catch {
      this.errorMessage.set('Failed to load the project workspace.');
    } finally {
      this.loading.set(false);
    }
    void this.loadImports();
    this.scrollToFragment();
  }

  /**
   * #609: a link to the project's own issues (Open issues, search) carries #annotations. The
   * router's anchor scrolling scrolls the window, which doesn't scroll here: main-content does.
   */
  private scrollToFragment(): void {
    if (this.route.snapshot?.fragment !== PROJECT_ANNOTATIONS_FRAGMENT) return;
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

  /** #609: the imports waiting on the user: ready to review, or with accepted candidates not applied. */
  readonly imports = signal<ImportSessionDto[]>([]);
  readonly importBanners = computed(() => this.imports()
    .filter(s => s.status === 'READY' && (changedPending(s) > 0 || changedAccepted(s) > 0))
    .map(s => ({ id: s.id, text: importBannerText(s) })));

  private async loadImports(): Promise<void> {
    try {
      const list = await this.injector.get(DocumentImportService).list(this.projectName);
      this.imports.set(Array.isArray(list) ? list : []);
    } catch {
      this.imports.set([]);
    }
  }

  /** #516: the project's own notes and issues, reloaded when a domain adds questions. */
  private readonly projectAnnotations = viewChild<AnnotationsSectionComponent>('projectAnnotations');

  /**
   * #516: a domain was added: its entities change the counts and its questions are open issues.
   * Quietly, so the panels (and the domains panel's message) stay where they are.
   */
  async refreshAfterDomain(): Promise<void> {
    this.projectAnnotations()?.reload();
    try {
      const [project, issues] = await Promise.all([
        this.projectService.getProject(this.projectName),
        this.loadOpenIssues(),
      ]);
      this.project.set(project);
      this.openIssueCount.set(issues.length);
      this.mustResolveCount.set(issues.filter(i => i.mustBeResolved).length);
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

  private async loadOpenIssues(): Promise<{ mustBeResolved: boolean }[]> {
    try {
      return await firstValueFrom(
        this.http.get<{ mustBeResolved: boolean }[]>(projectApiUrl(this.projectName, 'open-issues')),
      );
    } catch {
      // Open issues are a secondary panel; a failure there shouldn't blank the
      // whole workspace. Treat as none and let the counts still render.
      return [];
    }
  }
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

/** #609: what an import waiting on the user says on the overview. */
export function importBannerText(s: ImportSessionDto): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const accepted = changedAccepted(s);
  if (accepted > 0) {
    return `${plural(accepted, 'accepted candidate', 'accepted candidates')} from "${s.sourceTitle}"`
      + ` ${accepted === 1 ? "isn't" : "aren't"} applied yet.`;
  }
  const what = s.mode === 'PROPOSE' ? 'A draft from your idea' : s.mode === 'MODEL' ? 'A proposed model'
    : `An import of "${s.sourceTitle}"`;
  return `${what} is ready to review: ${plural(changedPending(s), 'candidate', 'candidates')}.`;
}
