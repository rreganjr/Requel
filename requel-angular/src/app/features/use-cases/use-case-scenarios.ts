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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, effect, inject,
  input, output, signal, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { AnnouncerService } from '../../core/announcer.service';
import { PermissionService } from '../../core/permission.service';
import { ScenarioService } from '../../core/scenario.service';
import { ScenarioDiagramType } from '../../models/diagram';
import { ScenarioDto, StepDto } from '../../models/scenario';
import { UseCaseDto } from '../../models/use-case';
import { readsAs } from '../../shared/actor-role';
import { AppTagComponent } from '../../shared/app-tag';
import { ErrorStateComponent } from '../../shared/error-state';
import { carriedListState } from '../../shared/list-return';
import { LoadingStateComponent } from '../../shared/loading-state';
import { RqTone, issueSeverityTone } from '../../shared/severity';
import { ScenarioSaved, ScenarioView, scenarioView, useCaseReturnParams } from '../../shared/use-case-return';
import { UseCaseDiagramsComponent } from './use-case-diagrams';

/** A scenario in the list: the primary one first, then the others with their own type. */
interface ScenarioItem {
  id: number;
  key: string | null;
  name: string;
  type: string;
  primary: boolean;
  /** Null until it is known: only the primary one's count comes with the use case. */
  steps: number | null;
}

/** What has been read of a scenario. The steps already shown stay while they are read again. */
interface ScenarioRead {
  scenario: ScenarioDto | null;
  state: 'loading' | 'ready' | 'failed';
}

const TYPE_TONES: Readonly<Record<string, RqTone>> = {
  Primary: 'primary', Alternative: 'success', Optional: 'info', Exception: 'warning',
};

/**
 * #625: a use case's scenarios to read: the list on the left, and the selected one's steps or diagram
 * beside it. The scenario and the view are in the URL (`scenario`, `view`), so a reload, Back and a
 * copied link agree. A scenario the use case doesn't have shows the first one.
 *
 * Steps read as they do in this use case: a scenario shared with another one can have another primary
 * actor there. Someone who can't edit sees the same page without the actions.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-scenarios',
  standalone: true,
  imports: [RouterLink, FormsModule, ButtonModule, SelectButtonModule, AppTagComponent, ErrorStateComponent,
    LoadingStateComponent, UseCaseDiagramsComponent],
  template: `
    <div class="reader" data-testid="use-case-reader">
      <section class="rq-panel rail" aria-labelledby="use-case-rail-title">
        <h2 id="use-case-rail-title" class="rq-subheading rail-title">Scenarios</h2>
        @if (items().length) {
          <ul class="rail-list" data-testid="use-case-scenario-list">
            @for (s of items(); track s.id) {
              <li>
                <a class="rail-item" [routerLink]="[]" [queryParams]="scenarioParams(s)" queryParamsHandling="merge"
                   [state]="listState" [attr.aria-current]="s.id === selected()?.id ? 'true' : null"
                   data-testid="use-case-scenario-item">
                  <span class="rail-item-text">
                    <app-tag [tone]="tone(s.type)" [label]="s.type" />&ngsp;
                    <span class="rail-item-name">{{ s.name }}</span>&ngsp;
                    @if (s.steps !== null) { <span class="rail-item-count">{{ stepCount(s.steps) }}</span> }
                  </span>
                  <i class="pi pi-chevron-right" aria-hidden="true"></i>
                </a>
              </li>
            }
          </ul>
        }
        @if (!hasPrimary()) {
          <div class="rail-note">
            <p data-testid="use-case-no-primary">No primary scenario yet.</p>
            @if (canEdit()) {
              <div class="rail-actions">
                <p-button label="Create new" icon="pi pi-plus" size="small" [loading]="saving()"
                          data-testid="use-case-create-primary-scenario" (onClick)="createPrimary.emit()" />
                <p-button label="Select existing" icon="pi pi-search" size="small" severity="secondary" [outlined]="true"
                          data-testid="use-case-select-primary-scenario" (onClick)="selectPrimary.emit()" />
              </div>
            }
          </div>
        }
        @if (canEdit()) {
          <button #addButton type="button" class="rq-action-link rail-add" data-testid="use-case-add-scenario" (click)="add.emit()">
            <i class="pi pi-plus" aria-hidden="true"></i> Add scenario
          </button>
        }
      </section>

      @if (selected(); as s) {
        <section class="rq-panel scenario" aria-labelledby="use-case-scenario-name" data-testid="use-case-scenario">
          <div class="scenario-body">
            <header class="scenario-header">
              <div class="scenario-title">
                <app-tag [tone]="tone(s.type)" [label]="s.type" />
                <h3 #heading id="use-case-scenario-name" tabindex="-1" class="rq-heading"
                    data-testid="use-case-scenario-name">{{ s.name }}</h3>
                @if (scenario()?.text; as text) { <p class="scenario-text">{{ text }}</p> }
              </div>
              <div class="scenario-actions">
                @if (canEdit() && !s.primary) {
                  <p-button label="Remove" icon="pi pi-times" severity="secondary" [text]="true"
                            [ariaLabel]="'Remove ' + s.name + ' from this use case'"
                            data-testid="use-case-remove-scenario" (onClick)="removed.emit({ id: s.id, name: s.name })" />
                }
                @if (canEditScenario()) {
                  <a class="p-button p-component" [routerLink]="scenarioRoute(s)" [queryParams]="editParams(null)"
                     [state]="listState" data-testid="use-case-edit-scenario">
                    <i class="pi pi-pencil" aria-hidden="true"></i> Edit scenario
                  </a>
                }
              </div>
            </header>

            <div class="scenario-bar">
              <p-selectbutton [options]="views" optionLabel="label" optionValue="value" [allowEmpty]="false"
                              [ngModel]="view()" (ngModelChange)="showView($event)"
                              aria-label="Show the scenario as" data-testid="use-case-scenario-view" />
              @if (savedHere()) {
                <app-tag tone="success" icon="pi pi-check-circle" label="Scenario saved" data-testid="use-case-scenario-saved" />
              } @else if (view() === 'steps' && s.steps !== null) {
                <span class="scenario-count" data-testid="use-case-step-count">{{ stepCount(s.steps) }}</span>
              }
            </div>

            @if (view() === 'diagram') {
              <app-use-case-diagrams [projectName]="projectName()" [useCaseId]="useCase().id"
                                     [scenarioId]="s.primary ? null : s.id" [fileStem]="fileStem()"
                                     [refreshKey]="useCase()" [(type)]="diagramType" />
            } @else if (scenario(); as read) {
              @if (read.steps?.length) {
                <ol class="steps" data-testid="use-case-steps">
                  @for (step of read.steps; track $index) {
                    <li class="step" [class.step-saved]="$index === savedStepIndex()" data-testid="use-case-step">
                      <span class="step-number" aria-hidden="true">{{ $index + 1 }}</span>
                      <span class="step-text">
                        @if (actorOf(step); as actor) { <span class="step-actor" data-testid="use-case-step-actor">{{ actor }}</span> }
                        @if (step.isScenario) {
                          <a class="rq-item-link step-name" [routerLink]="stepRoute(step)" data-testid="use-case-step-name">{{ actionOf(step) }}</a>
                        } @else {
                          <span class="step-name" data-testid="use-case-step-name">{{ actionOf(step) }}</span>
                        }
                      </span>
                      @if ((step.openIssues ?? 0) > 0) {
                        <a [class]="'step-issues tone-' + issueTone(step)" [routerLink]="stepRoute(step)"
                           [attr.aria-label]="issuesLabel(step, $index)" [title]="issuesLabel(step, $index)"
                           data-testid="use-case-step-issues">
                          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                        </a>
                      }
                      @if (canEditScenario() && !step.isScenario) {
                        <a class="p-button p-component p-button-outlined p-button-secondary p-button-sm step-edit"
                           [routerLink]="scenarioRoute(s)" [queryParams]="editParams(step)" [state]="listState"
                           [attr.aria-label]="'Edit step ' + ($index + 1) + ': ' + actionOf(step)"
                           [attr.data-step-index]="$index" data-testid="use-case-edit-step">
                          <i class="pi pi-pencil" aria-hidden="true"></i> Edit step
                        </a>
                      }
                    </li>
                  }
                </ol>
              } @else {
                <p class="scenario-empty" data-testid="use-case-no-steps">No steps yet.</p>
              }
            } @else if (readState() === 'failed') {
              <app-error-state message="Failed to load this scenario." testid="use-case-scenario-error"
                               (retry)="read(s.id)" />
            } @else {
              <app-loading-state label="Loading the scenario…" testid="use-case-scenario-loading" />
            }
          </div>
          <footer class="scenario-links">
            <span><i class="pi pi-link" aria-hidden="true"></i> <strong>Traceability</strong>
              <span data-testid="use-case-link-summary">{{ linkSummary() }}</span></span>
            <a class="rq-action-link" [routerLink]="[]" [queryParams]="{ tab: 'traceability' }" queryParamsHandling="merge"
               [state]="listState" data-testid="use-case-view-links">View links <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
          </footer>
        </section>
      } @else {
        <section class="rq-panel scenario scenario-body">
          <p class="scenario-empty" data-testid="use-case-no-scenarios">This use case has no scenarios yet.</p>
        </section>
      }
    </div>
  `,
  styles: [`
    /* The default grey is under AA on the toggle's own background. */
    :host { display: block; --p-togglebutton-color: var(--p-text-secondary-color); }
    .reader { display: grid; grid-template-columns: minmax(14rem, 19rem) minmax(0, 1fr); gap: var(--rq-space-4); align-items: start; }
    .rail-title { padding: var(--rq-space-4); }
    .rail-list { margin: 0; padding: 0; list-style: none; }
    .rail-item {
      display: flex; align-items: center; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4);
      border-top: 1px solid var(--rq-card-border); border-left: 3px solid transparent; text-decoration: none; color: inherit;
    }
    .rail-item:hover { background: var(--rq-tint-bg); }
    .rail-item:focus-visible { outline: 2px solid var(--p-focus-ring-color); outline-offset: -2px; }
    .rail-item[aria-current] { background: var(--rq-tint-bg); border-left-color: var(--p-primary-color); }
    .rail-item .pi { font-size: 0.8em; color: var(--p-text-secondary-color); }
    .rail-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: var(--rq-space-1); }
    .rail-item-name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .rail-item[aria-current] .rail-item-name { color: var(--p-primary-color); }
    .rail-item-count, .scenario-count { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .rail-note, .rail-add { width: 100%; padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .rail-note p { margin: 0 0 var(--rq-space-2); color: var(--p-text-secondary-color); }
    .rail-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .scenario-body { padding: var(--rq-space-4); }
    .scenario-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: var(--rq-space-3); }
    .scenario-title { flex: 1 1 16rem; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: var(--rq-space-1); }
    .scenario-title .rq-heading { overflow-wrap: anywhere; }
    .scenario-title .rq-heading:focus { outline: none; }
    .scenario-text { margin: 0; max-width: 70ch; white-space: pre-line; color: var(--p-text-secondary-color); }
    .scenario-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .scenario-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2); margin: var(--rq-space-4) 0 var(--rq-space-3); }
    .scenario-empty { margin: 0; color: var(--p-text-secondary-color); }
    .steps { margin: 0; padding: 0; list-style: none; }
    .step {
      display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-2);
      border-top: 1px solid var(--rq-card-border); border-left: 3px solid transparent;
    }
    .step-number {
      flex: none; display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 50%;
      background: var(--rq-tag-neutral-bg); color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-bold);
    }
    .step-saved { background: var(--rq-tint-bg); border-left-color: var(--p-primary-color); }
    .step-saved .step-number { background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
    .step-text { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
    .step-actor { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .step-name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .step-issues { display: inline-flex; align-items: center; justify-content: center; min-width: var(--rq-target-min); min-height: var(--rq-target-min); }
    .step-issues.tone-danger { color: var(--rq-tag-danger-fg); }
    .step-issues.tone-warning { color: var(--rq-tag-warning-fg); }
    .step-issues.tone-info, .step-issues.tone-neutral { color: var(--rq-tag-info-fg); }
    /* Out of the way until the row is pointed at or tabbed into; always there without a pointer. */
    @media (hover: hover) {
      .step-edit { opacity: 0; }
      .step:hover .step-edit, .step:focus-within .step-edit, .step-saved .step-edit { opacity: 1; }
    }
    .scenario-links {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2);
      padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); background: var(--rq-tint-bg);
    }
    .scenario-links .pi-link { color: var(--p-primary-color); }
    .scenario-links strong { margin: 0 var(--rq-space-1); }
    @media (max-width: 60rem) { .reader { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class UseCaseScenariosComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly scenarioService = inject(ScenarioService);
  private readonly permissionService = inject(PermissionService);
  private readonly announcer = inject(AnnouncerService);

  readonly projectName = input.required<string>();
  /** The saved use case. A new object means it was read again, and its scenarios are too. */
  readonly useCase = input.required<UseCaseDto>();
  readonly canEdit = input(false);
  readonly saving = input(false);
  /** Set when Save & return brought the user here. Shown once: the page clears it on `savedShown`. */
  readonly saved = input<ScenarioSaved | null>(null);
  readonly savedShown = output<void>();

  readonly add = output<void>();
  readonly removed = output<{ id: number; name: string }>();
  readonly createPrimary = output<void>();
  readonly selectPrimary = output<void>();

  protected readonly listState = carriedListState();
  readonly views: { label: string; value: ScenarioView }[] = [
    { label: 'Steps', value: 'steps' }, { label: 'Diagram', value: 'diagram' },
  ];

  private readonly scenarioParam = signal<string | null>(null);
  readonly view = signal<ScenarioView>('steps');
  /** Kept here, so it is the same after a look at the steps. */
  protected readonly diagramType = signal<ScenarioDiagramType>('activity');
  private readonly reads = signal<ReadonlyMap<number, ScenarioRead>>(new Map());
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly addButton = viewChild<ElementRef<HTMLElement>>('addButton');

  readonly canEditScenario = computed(() => this.canEdit() && this.permissionService.canEdit('Scenario'));
  readonly hasPrimary = computed(() => this.useCase().scenarioId != null);
  readonly items = computed<ScenarioItem[]>(() => {
    const uc = this.useCase();
    const reads = this.reads();
    const items: ScenarioItem[] = [];
    if (uc.scenarioId != null) {
      const read = reads.get(uc.scenarioId)?.scenario;
      items.push({
        id: uc.scenarioId, key: uc.scenarioKey ?? null, type: 'Primary', primary: true,
        name: read ? this.reading(read) : uc.scenarioName ?? 'Primary scenario',
        steps: read?.steps?.length ?? uc.scenarioStepCount ?? null,
      });
    }
    for (const s of uc.additionalScenarios ?? []) {
      items.push({
        id: s.id, key: s.entityKey ?? null, type: s.scenarioType ?? 'Alternative', primary: false,
        name: this.reading(s), steps: reads.get(s.id)?.scenario?.steps?.length ?? null,
      });
    }
    return items;
  });
  readonly selected = computed<ScenarioItem | null>(() => {
    const items = this.items();
    const asked = this.scenarioParam()?.toUpperCase();
    return items.find(s => asked && (s.key?.toUpperCase() === asked || String(s.id) === asked)) ?? items[0] ?? null;
  });
  private readonly selectedId = computed(() => this.selected()?.id ?? null);
  readonly scenario = computed(() => this.reads().get(this.selectedId() ?? -1)?.scenario ?? null);
  readonly readState = computed(() => this.reads().get(this.selectedId() ?? -1)?.state ?? 'loading');

  /** The scenario Save & return came back to. Its confirmation goes when another one is picked. */
  private readonly savedScenario = signal<{ useCase: number; scenario: number; step: string | null } | null>(null);
  readonly savedHere = computed(() => {
    const saved = this.savedScenario();
    return saved != null && saved.scenario === this.selectedId() && saved.useCase === this.useCase().id;
  });
  readonly savedStepIndex = computed(() => {
    const key = this.savedHere() ? this.savedScenario()?.step : null;
    return key ? (this.scenario()?.steps ?? []).findIndex(s => s.entityKey === key) : -1;
  });

  readonly fileStem = computed(() => {
    const uc = this.useCase();
    const s = this.selected();
    return (uc.entityKey ?? uc.name) + (s && !s.primary ? `-${s.key ?? s.id}` : '');
  });
  readonly linkSummary = computed(() => {
    const uc = this.useCase();
    return [
      count(uc.goals?.length ?? 0, 'goal', 'goals'),
      count(uc.stories?.length ?? 0, 'story', 'stories'),
      count(uc.relationships?.length ?? 0, 'model relationship', 'model relationships'),
    ].join(' · ');
  });

  constructor() {
    // Read the selected scenario, then the others for their step counts.
    let readFor: UseCaseDto | null = null;
    effect(() => {
      const uc = this.useCase();
      const id = this.selectedId();
      untracked(() => {
        const again = uc !== readFor;
        readFor = uc;
        void this.readAll(id, again);
      });
    });
    // Save & return: say so, and put the focus back where it was, once the steps are there.
    effect(() => {
      const saved = this.saved();
      const scenario = this.selectedId();
      if (!saved || scenario == null || (this.view() === 'steps' && this.readState() === 'loading')) return;
      untracked(() => {
        this.savedScenario.set({ useCase: this.useCase().id, scenario, step: saved.step });
        this.savedShown.emit();
        this.restoreFocus();
      });
    });
    effect(() => {
      if (this.savedScenario() && !this.savedHere()) this.savedScenario.set(null);
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.scenarioParam.set(params.get('scenario'));
      this.view.set(scenarioView(params.get('view')));
    });
  }

  private async readAll(selected: number | null, again: boolean): Promise<void> {
    if (selected != null && (again || !this.reads().has(selected))) await this.read(selected);
    const others = untracked(this.items).filter(s => s.id !== selected && (again || !this.reads().has(s.id)));
    await Promise.all(others.map(s => this.read(s.id, true)));
  }

  /**
   * @param quiet for the ones that aren't selected: a failure isn't shown, and the scenario is read
   *              again when it is picked
   */
  async read(id: number, quiet = false): Promise<void> {
    const before = this.reads().get(id)?.scenario ?? null;
    const mine: ScenarioRead = { scenario: before, state: 'loading' };
    this.put(id, mine);
    let answer: ScenarioRead | null;
    try {
      const scenario = await this.scenarioService.getScenario(this.projectName(), id);
      answer = { scenario, state: 'ready' };
    } catch {
      answer = quiet && this.selectedId() !== id ? null : { scenario: null, state: 'failed' };
    }
    // A later read of the same scenario has taken over.
    if (this.reads().get(id) === mine) this.put(id, answer);
  }

  private put(id: number, read: ScenarioRead | null): void {
    this.reads.update(reads => {
      const next = new Map(reads);
      if (read) next.set(id, read); else next.delete(id);
      return next;
    });
  }

  private restoreFocus(): void {
    const index = this.savedStepIndex();
    this.announcer.announce('Scenario saved.');
    afterNextRender(() => {
      const step = this.view() === 'steps' && index >= 0
        ? this.host.nativeElement.querySelector<HTMLElement>(`.step-edit[data-step-index="${index}"]`) : null;
      (step ?? this.heading()?.nativeElement)?.focus();
    }, { injector: this.injector });
  }

  /** A scenario was added: say so, and give the focus back to Add scenario, as the other lists do. */
  announceAdded(name: string): void {
    this.announcer.announce('Added ' + name);
    this.focusAfterRender(() => this.addButton());
  }

  /** A scenario was removed, with its button: the focus goes to the one shown in its place. */
  announceRemoved(name: string): void {
    this.announcer.announce('Removed ' + name);
    this.focusAfterRender(() => this.heading() ?? this.addButton());
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => target()?.nativeElement.focus(), { injector: this.injector });
  }

  showView(view: ScenarioView): void {
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { view: view === 'steps' ? null : view }, queryParamsHandling: 'merge',
      state: this.listState,
    });
  }

  /** The first scenario is the default and leaves the parameter off. */
  scenarioParams(s: ScenarioItem): Params {
    return { scenario: s.id === this.items()[0]?.id ? null : s.key ?? String(s.id) };
  }

  scenarioRoute(s: ScenarioItem): unknown[] {
    return ['/projects', this.projectName(), 'scenarios', s.key ?? s.id];
  }

  /** The place to come back to, and the step to start on. */
  editParams(step: StepDto | null): Params {
    const uc = this.useCase();
    return useCaseReturnParams({ useCase: uc.entityKey ?? uc.id, view: this.view(), step: step?.entityKey ?? null });
  }

  stepRoute(step: StepDto): unknown[] {
    return ['/projects', this.projectName(), step.isScenario ? 'scenarios' : 'steps', step.entityKey ?? step.id];
  }

  private reading(s: ScenarioDto): string {
    return readsAs(s.name, s, this.useCase().primaryActorName);
  }

  /** Who does the step in this use case; null when the wording says. */
  actorOf(step: StepDto): string | null {
    return step.actorRole ? readsAs('', step, this.useCase().primaryActorName) : null;
  }

  /** The step's action. With an actor it is written as "taps the card"; here it stands on its own. */
  actionOf(step: StepDto): string {
    const name = step.name.trim();
    return step.actorRole ? name.charAt(0).toUpperCase() + name.slice(1) : name;
  }

  tone(type: string): RqTone {
    return TYPE_TONES[type] ?? 'neutral';
  }

  stepCount(steps: number): string {
    return count(steps, 'step', 'steps');
  }

  issueTone(step: StepDto): RqTone {
    return issueSeverityTone(step.highestOpenSeverity);
  }

  issuesLabel(step: StepDto, index: number): string {
    const severity = step.highestOpenSeverity ? `, highest ${step.highestOpenSeverity}` : '';
    return `Step ${index + 1}: ${count(step.openIssues ?? 0, 'open issue', 'open issues')}${severity}`;
  }
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
