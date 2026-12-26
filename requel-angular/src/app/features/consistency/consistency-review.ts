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
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, linkedSignal, signal, untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { CorpusService } from '../../core/corpus.service';
import { isNotFound } from '../../core/http-errors';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { AiReviewAvailability } from '../../models/ai-review';
import { CorpusMode, CorpusScopeDto, CorpusSet, CorpusSetKind } from '../../models/corpus';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { ChoiceCard, ChoiceCardsComponent } from '../../shared/choice-cards';
import { entityRoute, keyType } from '../../shared/entity-routes';
import { ErrorStateComponent } from '../../shared/error-state';
import { ListPageComponent } from '../../shared/list-page';
import { carriedListState } from '../../shared/list-return';
import { LoadingStateComponent } from '../../shared/loading-state';
import { METHOD_LABELS, ReviewResultsComponent } from './review-results';
import { REVIEWED_STATE, reviewReturn } from './review-return';
import { ScopeItemsComponent } from './scope-items';

type Tab = 'setup' | 'results';

/** The values of the `method` parameter; scanning is the default and leaves it off. */
const AI = 'ai';

const SET_OF_TYPE: Readonly<Record<string, CorpusSetKind>> = { Goal: 'GOAL', UseCase: 'USE_CASE' };

/** What each kind of review covers, in words: the rules of the server's CorpusMembers. */
const COVERS: Readonly<Record<CorpusSetKind, string>> = {
  PROJECT: 'Goals, stories, actors, use cases, scenarios, steps used in scenarios, and glossary terms.',
  GOAL: 'This goal, the goals related to it, and the items that refer to any of them.',
  USE_CASE: 'This use case with its primary actor, its scenarios, and their steps.',
};

/**
 * #639: the consistency review, at /projects/:name/consistency-review: find requirements that repeat,
 * disagree or need a link, in the whole project (from Project tools) or in what hangs from one goal or
 * use case (`root`, from its own page, which `from` returns to). One tab sets a review up, with what it
 * compares and how; the other has the results.
 *
 * The tab, the method and the run just started are in the URL too, so a reload keeps following the same
 * run. Reading needs access to the project; running one writes issues, so it needs Annotation[Edit].
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-consistency-review',
  standalone: true,
  imports: [ListPageComponent, RouterLink, ButtonModule, DialogModule, SelectButtonModule, FormsModule, SubmitErrorComponent, AppTagComponent,
    ChoiceCardsComponent, ErrorStateComponent, LoadingStateComponent, ReviewResultsComponent, ScopeItemsComponent],
  template: `
    <app-list-page title="Consistency review" layout="open" [showSearch]="false" data-testid="consistency-review"
                   description="Find requirements that repeat, disagree, or need a link.">
      <a before class="rq-action-link back" [routerLink]="back().link" [state]="back().state" data-testid="review-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> {{ back().label }}
      </a>
      @if (state() === 'missing') {
        <section class="rq-panel missing" data-testid="review-root-missing">
          <h2 class="rq-subheading">{{ rootNoun() }} not found</h2>
          <p>There is none at this address in {{ projectName() }}. It may have been deleted.</p>
          <a class="rq-action-link" [routerLink]="[]" data-testid="review-whole-project">Review the whole project</a>
        </section>
      } @else {
        <nav class="rq-tabs" aria-label="Consistency review views" data-testid="review-tabs">
          <a [routerLink]="[]" [queryParams]="{ tab: null, run: null }" queryParamsHandling="merge" [state]="listState"
             [attr.aria-current]="tab() === 'setup' ? 'page' : null" data-testid="review-tab-setup">Set up review</a>
          <a #results [routerLink]="[]" [queryParams]="{ tab: 'results' }" queryParamsHandling="merge" [state]="listState"
             [attr.aria-current]="tab() === 'results' ? 'page' : null" data-testid="review-tab-results">Latest results</a>
        </nav>
        <app-submit-error [message]="error()" testid="review-start-error" />
        @switch (state()) {
          @case ('failed') {
            <app-error-state message="Couldn't load what this review covers." testid="review-load-error" (retry)="load()" />
          }
          @case ('loading') { <app-loading-state label="Loading the review…" testid="review-loading" [lines]="6" /> }
          @default {
            @if (scope(); as s) {
              @if (tab() === 'setup') {
                <p class="rq-strip example"><i class="pi pi-info-circle" aria-hidden="true"></i>
                  <span><strong>Example</strong> One step says the tap result stays visible for 3 seconds. Another says 1 second.
                    The review can flag both steps in one issue.</span></p>
                <section class="rq-panel" aria-labelledby="scope-title" data-testid="review-setup">
                  <header>
                    <div class="about">
                      <div class="title">
                        <h2 id="scope-title" class="rq-heading">{{ name() }}</h2>
                        <app-tag tone="neutral" [label]="itemCount()" data-testid="review-item-count" />
                      </div>
                      <p>{{ covers() }}</p>
                    </div>
                    @if (s.set === 'PROJECT') {
                      <p-button #preview label="View items in scope" icon="pi pi-list" [outlined]="true" data-testid="review-view-scope"
                                (onClick)="showScope()" />
                    }
                  </header>
                  @if (s.set !== 'PROJECT') {
                    <app-scope-items [projectName]="projectName()" [scope]="s" [searchable]="s.total > searchFrom" />
                  }
                  <div class="method">
                    <h3 class="rq-subheading">How to review</h3>
                    <app-choice-cards legend="How to review" [across]="true" [options]="methods()" [value]="setupMethod()"
                                      (valueChange)="choose($event)" />
                    @if (setupMode() === 'ANALYSIS') {
                      <p class="rq-strip" data-testid="review-ai-notice">Requel sends item names, excerpts, and the text of likely matches
                        in {{ s.set === 'PROJECT' ? 'the project' : name() }} to the configured AI provider, within the limits of one run.
                        The project's masking settings apply.
                        <a class="rq-action-link" [routerLink]="['/projects', projectName(), 'assistants']"
                           [queryParams]="{ tab: 'data-handling' }" data-testid="review-data-handling">View AI data handling
                          <i class="pi pi-arrow-right" aria-hidden="true"></i></a></p>
                    }
                  </div>
                  <footer>
                    <p data-testid="review-note">{{ note() }}</p>
                    @if (canRun()) {
                      <p-button [label]="labels[setupMode()]" [icon]="setupMode() === 'ANALYSIS' ? 'pi pi-sparkles' : 'pi pi-search'"
                                [loading]="starting()" [disabled]="s.total < 2" data-testid="review-start" (onClick)="start(setupMode())" />
                    }
                  </footer>
                </section>
              } @else {
                <p-selectbutton class="switch" [options]="resultMethods" optionLabel="label" optionValue="value" [ngModel]="mode()"
                                (ngModelChange)="chooseResults($event)" [allowEmpty]="false" aria-label="Method" data-testid="review-method" />
                @if (set(); as reviewed) {
                  <app-review-results [projectName]="projectName()" [set]="reviewed" [rootId]="s.root.id" [name]="name()" [mode]="mode()"
                                      [runId]="run()" [canRun]="canRun()" [blocked]="blocked(mode())" [starting]="starting()"
                                      (again)="start(mode())" (latest)="showLatest()" />
                }
              }
            }
          }
        }
      }
    </app-list-page>

    @if (previewing()) {
      @if (scope(); as s) {
        <p-dialog [visible]="true" (visibleChange)="!$event && closeScope()" [modal]="true" [draggable]="false" [resizable]="false"
                  [dismissableMask]="true" position="right" header="Items in scope" closeAriaLabel="Close" styleClass="scope-drawer"
                  [style]="{ width: 'min(32rem, 100vw)', height: '100dvh', 'max-height': '100dvh', margin: 0, 'border-radius': 0 }"
                  [contentStyle]="{ padding: 0 }" data-testid="review-scope">
          <p class="scope-of">{{ projectName() }} · {{ itemCount() }}</p>
          <app-scope-items [projectName]="projectName()" [scope]="s" [searchable]="true" />
          <ng-template #footer>
            <p-button label="Done" severity="secondary" [outlined]="true" data-testid="review-scope-done" (onClick)="closeScope()" />
          </ng-template>
        </p-dialog>
      }
    }
  `,
  styles: [`
    :host { display: block; --p-togglebutton-color: var(--p-text-secondary-color); }
    h3, p { margin: 0; }
    p { color: var(--p-text-secondary-color); }
    .back { margin-bottom: var(--rq-space-3); }
    .rq-tabs { margin-top: 0; }
    app-submit-error:has(*) { display: block; margin-bottom: var(--rq-space-4); }
    .example { display: flex; align-items: baseline; gap: var(--rq-space-3); margin-bottom: var(--rq-space-4); }
    .example .pi { color: var(--p-primary-color); }
    .example strong { margin-right: var(--rq-space-1); color: var(--p-text-color); }
    .example, .rq-panel { max-width: 68rem; }
    header, footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3) var(--rq-space-4);
      padding: var(--rq-space-4); }
    .about { flex: 1 1 18rem; min-width: 0; }
    .title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); margin-bottom: var(--rq-space-1); }
    .title h2 { min-width: 0; overflow-wrap: anywhere; }
    .method { display: flex; flex-direction: column; gap: var(--rq-space-3); padding: var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .method .rq-action-link { min-height: 0; }
    footer { border-top: 1px solid var(--rq-card-border); background: var(--rq-canvas-bg); }
    footer p { flex: 1 1 18rem; }
    .missing { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rq-space-2); padding: var(--rq-space-6) var(--rq-space-4); }
    .switch { display: inline-flex; margin-bottom: var(--rq-space-4); }
    .scope-of { padding: 0 var(--rq-space-4) var(--rq-space-3); }
  `],
})
export class ConsistencyReviewComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(CorpusService);
  private readonly projects = inject(ProjectService);
  private readonly permissions = inject(PermissionService);
  private readonly injector = inject(Injector);

  protected readonly labels = METHOD_LABELS;
  /** What hangs from a goal or a use case is usually a few items; only more than this get a search. */
  protected readonly searchFrom = 20;
  protected readonly resultMethods = [
    { label: METHOD_LABELS.CANDIDATES, value: 'CANDIDATES' }, { label: METHOD_LABELS.ANALYSIS, value: 'ANALYSIS' }];
  /** The list the item was opened from, passed on for its page's own way back (#632). */
  protected readonly listState = carriedListState();

  private readonly path = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  readonly projectName = computed(() => this.path().get('name') ?? '');
  /** The key or id in the address; null for the whole project. */
  readonly root = computed(() => this.query().get('root'));
  readonly tab = computed<Tab>(() => this.query().get('tab') === 'results' ? 'results' : 'setup');
  readonly mode = computed<CorpusMode>(() => this.query().get('method') === AI ? 'ANALYSIS' : 'CANDIDATES');
  readonly run = computed(() => this.query().get('run'));

  readonly state = signal<'loading' | 'ready' | 'failed' | 'missing'>('loading');
  readonly set = signal<CorpusSet | null>(null);
  readonly scope = signal<CorpusScopeDto | null>(null);
  /** Whether an AI review of this can run, or null until the server has said. */
  readonly ai = signal<AiReviewAvailability | null>(null);
  /** The permissions read are this project's; the service keeps the last project's until then. */
  private readonly permitted = signal(false);
  private readonly permissionsFailed = signal(false);
  readonly canRun = computed(() => this.permitted() && this.permissions.canEdit('Annotation'));
  readonly starting = signal(false);
  /** Why the last review didn't start; it goes with the tab or the method it was about. */
  readonly error = linkedSignal<unknown, string | null>({
    source: () => [this.projectName(), this.root(), this.tab(), this.mode()], computation: () => null,
  });

  readonly previewing = signal(false);
  private readonly preview = viewChild('preview', { read: ElementRef<HTMLElement> });
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  readonly rootNoun = computed(() => {
    const type = keyType(this.root() ?? '');
    return type === 'Goal' ? 'Goal' : type === 'UseCase' ? 'Use case' : 'Item';
  });
  readonly name = computed(() => {
    const scope = this.scope();
    return !scope || scope.set === 'PROJECT' ? 'Whole project' : scope.root.name;
  });
  readonly itemCount = computed(() => {
    const total = this.scope()?.total ?? 0;
    return total === 1 ? '1 item' : `${total} items`;
  });
  readonly covers = computed(() => COVERS[this.scope()?.set ?? 'PROJECT']);

  readonly methods = computed<ChoiceCard[]>(() => [
    { value: 'scan', label: METHOD_LABELS.CANDIDATES, icon: 'pi pi-search', testid: 'review-method-scan',
      hint: 'Quickly flags possible duplicates and conflicts in similar wording. Runs on this server.' },
    { value: AI, label: METHOD_LABELS.ANALYSIS, icon: 'pi pi-sparkles', testid: 'review-method-ai', disabled: !!this.blocked('ANALYSIS'),
      hint: this.blocked('ANALYSIS') ?? 'Looks for requirements that disagree, repeat, or need a link, even when the wording differs.' },
  ]);
  /** The method chosen, while it can run. */
  readonly setupMode = computed<CorpusMode>(() => this.mode() === 'ANALYSIS' && !this.blocked('ANALYSIS') ? 'ANALYSIS' : 'CANDIDATES');
  readonly setupMethod = computed(() => this.setupMode() === 'ANALYSIS' ? AI : 'scan');
  readonly note = computed(() => {
    if (this.permissionsFailed()) return "Couldn't check whether you can run a review. Reload the page to try again.";
    if (this.permitted() && !this.canRun()) {
      return "You can see what a review covers and its results. Running one takes permission to edit this project's notes and issues.";
    }
    if ((this.scope()?.total ?? 0) < 2) return 'There is nothing to compare yet.';
    return this.setupMode() === 'ANALYSIS' ? 'Each finding is one issue to resolve in Open Issues, linked to every item involved.'
      : 'Findings are advisory. They appear in Open Issues, linked to the items involved.';
  });

  /** Where closing the review goes: the page it was opened from, as it was, or else the item or the project. */
  readonly back = computed(() => {
    const project = this.projectName();
    const root = this.scope()?.set === 'PROJECT' ? null : this.scope()?.root ?? null;
    const from = reviewReturn(this.router, this.query().get('from'), project);
    const type = keyType(this.root() ?? '');
    const link = from ?? (root ? entityRoute(project, root.entityType, root.id, root.entityKey)
      : type ? entityRoute(project, type, null, this.root()) : null);
    return {
      link: link ?? ['/projects', project],
      label: this.root() && link ? root?.name ?? 'Back' : 'Project brief',
      state: this.root() ? { ...this.listState, [REVIEWED_STATE]: true } : undefined,
    };
  });

  /** Only the answers for the scope being shown count. */
  private loads = 0;

  constructor() {
    effect(() => {
      const project = this.projectName();
      untracked(() => void this.loadPermissions(project));
    });
    effect(() => {
      this.projectName();
      this.root();
      untracked(() => void this.load());
    });
    // An answer that arrives after this page was left doesn't bring the user back to it.
    inject(DestroyRef).onDestroy(() => this.loads++);
  }

  /** Without them nothing can be run. */
  private async loadPermissions(project: string): Promise<void> {
    this.permitted.set(false);
    this.permissionsFailed.set(false);
    try {
      await this.permissions.loadForProject(project);
      if (project === this.projectName()) this.permitted.set(true);
    } catch {
      if (project === this.projectName()) this.permissionsFailed.set(true); // and it stays read-only
    }
  }

  async load(): Promise<void> {
    const load = ++this.loads;
    const [name, root] = [this.projectName(), this.root()];
    this.state.set('loading');
    this.scope.set(null);
    this.set.set(null);
    this.ai.set(null);
    this.previewing.set(false);
    const kind = root === null ? 'PROJECT' : SET_OF_TYPE[keyType(root) ?? ''];
    if (!kind) {
      this.state.set('missing');
      return;
    }
    try {
      const project = await this.projects.getProject(name);
      const set: CorpusSet = { projectId: project.id!, set: kind, root };
      const scope = await this.service.scope(set);
      if (load !== this.loads) return;
      this.set.set(set);
      this.scope.set(scope);
      this.state.set('ready');
      void this.loadAvailability(set, load);
    } catch (error) {
      if (load === this.loads) this.state.set(root !== null && isNotFound(error) ? 'missing' : 'failed');
    }
  }

  private async loadAvailability(set: CorpusSet, load: number): Promise<void> {
    let ai: AiReviewAvailability;
    try {
      ai = await this.service.aiAvailability(set.projectId, set.set);
    } catch {
      ai = { available: false, reason: "Couldn't check whether AI is available. Reload the page to try again." };
    }
    if (load === this.loads) this.ai.set(ai);
  }

  /** Why a review by this method can't start, or null when it can. */
  blocked(mode: CorpusMode): string | null {
    if (mode === 'CANDIDATES') return null;
    const ai = this.ai();
    return !ai ? 'Checking whether AI is available…' : ai.available ? null : ai.reason ?? 'AI review is not available.';
  }

  choose(method: string | null): void {
    void this.go({ method: method === AI ? AI : null });
  }

  chooseResults(mode: CorpusMode): void {
    void this.go({ method: mode === 'ANALYSIS' ? AI : null, run: null });
  }

  async showLatest(): Promise<void> {
    await this.go({ run: null });
    this.focusResults();
  }

  /** Starts a review and follows that run, whatever another session starts meanwhile. */
  async start(mode: CorpusMode): Promise<void> {
    const set = this.set();
    if (!set || this.starting() || !this.canRun()) return;
    const load = this.loads;
    this.starting.set(true);
    this.error.set(null);
    try {
      const run = await this.service.request(set, mode);
      if (load !== this.loads) return;
      if (!run) { // the queue is full
        this.error.set("Couldn't start the review because the server is busy. Try again in a few minutes.");
        return;
      }
      await this.go({ tab: 'results', method: mode === 'ANALYSIS' ? AI : null, run }, false);
      this.focusResults();
    } catch (error) {
      if (load !== this.loads) return;
      if (isNotFound(error) && set.root) this.state.set('missing'); // deleted while this page was open
      else this.error.set(messageOf(error) ?? "Couldn't start the review. Try again.");
    } finally {
      this.starting.set(false);
    }
  }

  private go(queryParams: Record<string, string | null>, replaceUrl = true): Promise<boolean> {
    return this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', replaceUrl, state: this.listState });
  }

  /** The button that was pressed is gone, so the focus goes on from the tab that now shows. */
  private focusResults(): void {
    afterNextRender(() => this.results()?.nativeElement.focus(), { injector: this.injector });
  }

  showScope(): void {
    this.previewing.set(true);
  }

  /** Closes the preview, and gives the focus back to its button. */
  closeScope(): void {
    this.previewing.set(false);
    afterNextRender(() => this.preview()?.nativeElement.querySelector('button')?.focus(), { injector: this.injector });
  }
}

/** The server's reason for refusing, when it gave one. */
function messageOf(error: unknown): string | null {
  const message = error instanceof HttpErrorResponse ? (error.error as { message?: unknown } | null)?.message : null;
  return typeof message === 'string' && message ? message : null;
}
