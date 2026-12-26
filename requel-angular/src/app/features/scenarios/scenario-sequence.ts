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
  ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, computed, effect, inject, input, model,
  output, signal, untracked,
} from '@angular/core';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Params, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Menu, MenuModule } from '@openng/optimus-ui/menu';
import { AnnouncerService } from '../../core/announcer.service';
import { ScenarioService } from '../../core/scenario.service';
import { ScenarioDto, ScenarioUseDto, StepDetailDto, StepDto, StepSummaryDto } from '../../models/scenario';
import { ActorRoleChoice, actionOf, actorOf } from '../../shared/actor-role';
import { AppTagComponent } from '../../shared/app-tag';
import { ErrorStateComponent } from '../../shared/error-state';
import { escapeHtml } from '../../shared/escape-html';
import { carriedListState } from '../../shared/list-return';
import { ScenarioRef, ScenarioSelectorDialogComponent } from '../../shared/scenario-selector-dialog';
import { RqTone, issueSeverityTone } from '../../shared/severity';
import { UseCaseReturn, scenarioReturnParams } from '../../shared/use-case-return';
import { AddStepDialogComponent } from './add-step-dialog';
import { CopyRequest, CopyStepDialogComponent, listed } from './copy-step-dialog';
import { EditStepDialogComponent } from './edit-step-dialog';
import {
  SequenceRow, StepContent, StepUsage, copyProblem, copyRow, insertAt, isEdited, mergeContent, moveRow, nameTaken, otherUses, replaceRow,
  rereadRow, roleOf, subScenarioRow,
} from './step-sequence';

/** Where a shared step is used, read when its row is opened. */
interface UseRead {
  state: 'loading' | 'ready' | 'failed';
  usedIn: ScenarioUseDto[];
}

/**
 * #628: a scenario's steps, in order. Everything done here changes the draft in {@link rows}, and Save
 * scenario applies it. A row says when other scenarios use its step, and what can be done about that:
 * edit the step for all of them on its own page, or use a copy of it here.
 *
 * Someone who can't edit reads the same list, without the actions.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scenario-sequence',
  standalone: true,
  imports: [RouterLink, DragDropModule, ButtonModule, MenuModule, AppTagComponent, ErrorStateComponent,
    ScenarioSelectorDialogComponent, AddStepDialogComponent, CopyStepDialogComponent, EditStepDialogComponent],
  template: `
    <section class="rq-panel sequence" [attr.aria-busy]="steps() === null && !usageFailed() ? true : null" [attr.aria-label]="heading() ? null : 'Step sequence'"
             [attr.aria-labelledby]="heading() ? 'step-sequence-title' : null" data-testid="scenario-sequence">
      @if (heading() || canEdit()) {
        <header class="sequence-head">
          @if (heading()) { <h2 id="step-sequence-title" class="rq-subheading">Step sequence</h2> }
          @if (canEdit()) {
            <div class="sequence-actions">
              <p-button label="Add sub-scenario" icon="pi pi-sitemap" severity="secondary" [outlined]="true"
                        data-testid="scenario-add-sub" (onClick)="addingScenario.set(true)" />
              <p-button label="Add step" icon="pi pi-plus" data-testid="scenario-add-step" (onClick)="startAdd(rows().length)" />
            </div>
          }
        </header>
      }
      @for (problem of problems(); track problem.row.uid) {
        <div class="problem" role="alert" data-testid="scenario-copy-problem">
          <p>
            @if (problem.why === 'gone') {
              Someone took <strong>{{ problem.original }}</strong> out of this scenario, so
              <strong>{{ actionOf(problem.row) }}</strong> can't take its place.
            } @else {
              No other scenario uses <strong>{{ problem.original }}</strong> any more, so using a copy here would delete it.
            }
          </p>
          <div class="problem-actions">
            <p-button [label]="problem.why === 'gone' ? 'Cancel the copy' : 'Keep ' + problem.original" size="small" severity="secondary"
                      [outlined]="true" data-testid="scenario-copy-cancel" (onClick)="cancelCopy(problem.row)" />
            <p-button label="Reload the scenario" size="small" severity="secondary" [outlined]="true"
                      data-testid="scenario-copy-reload" (onClick)="reload.emit()" />
          </div>
        </div>
      }
      @if (usageFailed()) {
        <app-error-state class="usage-error" severity="warn" message="Could not check where these steps are used." testid="scenario-usage-error"
                         (retry)="refreshUsage()" />
      }
      <div cdkDropList class="rows" role="list" aria-label="Steps" data-testid="scenario-step-list" [cdkDropListDisabled]="!canEdit()"
           (cdkDropListDropped)="onDrop($event)">
        @for (row of rows(); track row.uid; let i = $index) {
          <div cdkDrag role="listitem" class="row" tabindex="-1" data-testid="scenario-step-row" [attr.data-uid]="row.uid"
               [class.row-open]="isOpen(row) || isOpened(row)">
            <div class="row-line">
              @if (canEdit()) {
                <button type="button" cdkDragHandle class="handle" data-testid="scenario-step-drag-handle"
                        [attr.aria-label]="'Move step ' + (i + 1) + ', ' + actionOf(row) + ', with the arrow keys'"
                        (keydown.arrowUp)="$event.preventDefault(); move(row, -1, 'handle')"
                        (keydown.arrowDown)="$event.preventDefault(); move(row, 1, 'handle')">
                  <i class="pi pi-bars" aria-hidden="true"></i>
                </button>
              }
              <span class="number" aria-hidden="true">{{ i + 1 }}</span>
              <span class="text">
                @if (actor(row); as who) { <span class="actor" data-testid="scenario-step-actor">{{ who }}</span> }
                @if (row.isScenario) {
                  <a class="rq-item-link name" data-testid="scenario-step-link" [routerLink]="pageLink(row)" [state]="listState">
                    <i class="pi pi-sitemap" aria-hidden="true"></i> {{ actionOf(row) }}</a>
                } @else if (canEdit() && others(row) === 0) {
                  <button type="button" class="name name-button" data-testid="scenario-step-name" data-focus="name"
                          [attr.aria-label]="'Edit step ' + (i + 1) + ', ' + actionOf(row)" (click)="startEdit(row)">{{ actionOf(row) }}</button>
                } @else if (!canEdit() && row.stepId !== null) {
                  <a class="rq-item-link name" data-testid="scenario-step-name" data-focus="name" [routerLink]="pageLink(row)"
                     [queryParams]="stepParams()" [state]="listState">{{ actionOf(row) }}</a>
                } @else {
                  <span class="name" data-testid="scenario-step-name">{{ actionOf(row) }}</span>
                }
              </span>
              <span class="facts">
                @if (note(row); as label) { <app-tag tone="neutral" [label]="label" data-testid="scenario-step-note" /> }
                @if (row.isScenario) { <app-tag tone="neutral" [label]="row.content.type" /> }
                @if (row.key) { <code class="rq-key" data-testid="scenario-step-key">{{ row.key }}</code> }
                @if (issues(row); as step) {
                  <a [class]="'issues tone-' + tone(step)" data-testid="scenario-step-issues" [attr.data-severity]="step.highestOpenSeverity"
                     [routerLink]="pageLink(row)" [queryParams]="issueParams(row)" [state]="listState"
                     [attr.aria-label]="'Step ' + (i + 1) + ': ' + issuesLabel(step)" [title]="issuesLabel(step)">
                    <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                  </a>
                }
                @if (others(row); as n) {
                  <button type="button" class="shared" data-testid="scenario-step-shared" data-focus="shared" [attr.aria-expanded]="isOpen(row)"
                          [attr.aria-controls]="isOpen(row) ? 'step-use-' + row.uid : null"
                          [attr.aria-label]="'Step ' + (i + 1) + ', ' + actionOf(row) + ': shared, ' + (n + 1) + ' scenarios'"
                          (click)="toggle(row)">
                    <i class="pi pi-link" aria-hidden="true"></i> Shared · {{ n + 1 }} scenarios
                    <i [class]="isOpen(row) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
                  </button>
                }
              </span>
              @if (canEdit()) {
                <p-button icon="pi pi-ellipsis-h" severity="secondary" [outlined]="true" data-testid="scenario-step-menu" class="menu"
                          [ariaLabel]="'Actions for step ' + (i + 1) + ', ' + actionOf(row)"
                          (onClick)="openMenu(row, i, $event, rowMenu)" />
              }
            </div>
            @if (isOpen(row)) {
              <div class="use" [id]="'step-use-' + row.uid" data-testid="scenario-step-use">
                <div class="use-text">
                  <h3 class="use-title">Where it's used</h3>
                  @switch (use(row)?.state) {
                    @case ('ready') {
                      <p data-testid="scenario-step-used-in">
                        @for (s of usedIn(row); track s.name; let last = $last; let count = $count; let at = $index) {
                          @if (s.link) { <a class="rq-item-link" [routerLink]="s.link">{{ s.name }}</a> } @else { <span>{{ s.name }}</span> }{{
                            last ? '' : at === count - 2 ? ' and ' : ', ' }}
                        }
                      </p>
                    }
                    @case ('failed') {
                      <p>Could not load the scenarios that use it.
                        <button type="button" class="rq-action-link" data-testid="scenario-step-use-retry" (click)="readUse(row)">Try again</button></p>
                    }
                    @default { <p role="status">Loading…</p> }
                  }
                </div>
                @if (canEdit()) {
                  <div class="use-actions">
                    <p-button label="Use a copy here" icon="pi pi-copy" severity="secondary" [outlined]="true" data-testid="scenario-step-copy"
                              [disabled]="use(row)?.state !== 'ready'" (onClick)="startCopy(row)" />
                    <a class="p-button p-component" [routerLink]="pageLink(row)" [queryParams]="stepParams()" [state]="listState"
                       data-testid="scenario-step-edit-shared">
                      <i class="pi pi-pencil" aria-hidden="true"></i> Edit shared step</a>
                  </div>
                }
              </div>
            }
            <div *cdkDragPlaceholder class="placeholder"></div>
          </div>
        } @empty {
          <p class="empty" data-testid="scenario-no-steps">No steps yet.</p>
        }
      </div>
      @if (dirty()) {
        <p class="unsaved" role="status" data-testid="scenario-steps-unsaved">
          {{ heading() ? 'The steps have unsaved changes. Save the scenario to apply them.' : 'Press Done to save these steps.' }}
        </p>
      }
    </section>

    <p-menu #rowMenu [popup]="true" [model]="menuItems" appendTo="body" />

    <app-add-step-dialog [at]="addAt()" [rows]="rows()" [steps]="steps()" [failed]="usageFailed()" [scenarios]="scenarios()"
                         [roleChoices]="roleChoices()" [primaryActorName]="primaryActorName()" [defaultType]="defaultType()"
                         (added)="onAdded($event.row, $event.another)" (closed)="closeAdd()" (retry)="refreshUsage()" />
    <app-edit-step-dialog [row]="editing()" [roleChoices]="roleChoices()" [checkName]="checkName" [blocked]="editBlocked()"
                          (applied)="onEdited($event)" (closed)="closeEdit()" />
    <app-copy-step-dialog [request]="copying()" [scenarioName]="scenarioName()" [checkName]="checkName" [blocked]="copyBlocked()"
                          (applied)="onCopied($event)" (closed)="closeCopy()" />
    <app-scenario-selector-dialog [visible]="addingScenario()" [projectName]="projectName()" [excludeIds]="scenarioIds()"
                                  (selected)="onSubScenario($event)" (closed)="addingScenario.set(false)" />
  `,
  styles: [`
    :host { display: block; }
    .sequence-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3);
      padding: var(--rq-space-4); border-bottom: 1px solid var(--rq-card-border); }
    .sequence-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-left: auto; }
    .row { background: var(--rq-card-bg); border-left: 3px solid transparent; }
    .row:not(:last-child) { border-bottom: 1px solid var(--rq-card-border); }
    .row:focus { outline: none; }
    .row:focus-visible { outline: 2px solid var(--p-focus-ring-color); outline-offset: -2px; }
    .row-open { background: var(--rq-tint-bg); border-left-color: var(--p-primary-color); }
    .row-line { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4) var(--rq-space-3) var(--rq-space-3); }
    .handle { display: inline-flex; align-items: center; justify-content: center; flex: none; min-width: var(--rq-target-min);
      min-height: var(--rq-target-min); padding: 0; border: 0; border-radius: var(--rq-radius-sm); background: none;
      color: var(--p-text-secondary-color); cursor: grab; touch-action: none; }
    .handle:active { cursor: grabbing; }
    .handle:focus-visible, .name-button:focus-visible, .shared:focus-visible { outline: 2px solid var(--p-focus-ring-color); outline-offset: 2px; }
    .number { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 50%;
      background: var(--rq-tag-neutral-bg); color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-bold); }
    .text { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
    .actor { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .name-button { padding: 0; border: 0; border-radius: var(--rq-radius-sm); background: none; font: inherit; font-weight: var(--rq-font-weight-semibold);
      color: inherit; text-align: left; cursor: pointer; }
    .name-button:hover { color: var(--p-primary-color); text-decoration: underline; }
    .facts { display: flex; align-items: center; justify-content: flex-end; gap: var(--rq-space-2); }
    .issues { display: inline-flex; align-items: center; justify-content: center; min-width: var(--rq-target-min); min-height: var(--rq-target-min); }
    .issues.tone-danger { color: var(--rq-tag-danger-fg); }
    .issues.tone-warning { color: var(--rq-tag-warning-fg); }
    .issues.tone-info, .issues.tone-neutral { color: var(--rq-tag-info-fg); }
    .shared { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: 2.25rem; padding: 0 var(--rq-space-3);
      border: 1px solid var(--rq-tag-info-border); border-radius: var(--rq-radius-md); background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg);
      font: inherit; font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); white-space: nowrap; cursor: pointer; }
    .shared .pi { font-size: 0.9em; }
    .use { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3);
      padding: var(--rq-space-3) var(--rq-space-4) var(--rq-space-4) 5.6rem; border-top: 1px solid var(--rq-card-border); }
    .use-text { flex: 1 1 16rem; min-width: 0; }
    .use-title { margin: 0 0 var(--rq-space-1); font-size: var(--rq-text-body-size); font-weight: var(--rq-font-weight-semibold); }
    .use p { margin: 0; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    /* The secondary grey is under AA on the open row's tint. */
    .use-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); --p-button-outlined-secondary-color: var(--p-text-color); }
    .problem { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3);
      padding: var(--rq-space-3) var(--rq-space-4); background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg); }
    .problem p { flex: 1 1 18rem; margin: 0; overflow-wrap: anywhere; }
    .problem-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .usage-error { display: block; margin: var(--rq-space-3) var(--rq-space-4); }
    .empty { margin: 0; padding: var(--rq-space-6) var(--rq-space-4); color: var(--p-text-secondary-color); }
    .unsaved { margin: 0; padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); font-size: var(--rq-font-size-sm);
      color: var(--p-text-secondary-color); }
    .placeholder { height: 4rem; border: 2px dashed var(--rq-drop-target-border); background: var(--rq-drop-target-bg); }
    .row.cdk-drag-animating, .rows.cdk-drop-list-dragging .row:not(.cdk-drag-placeholder) { transition: transform 200ms cubic-bezier(0, 0, 0.2, 1); }
    /* A button takes the notice's own colour: the secondary grey is under AA on it. */
    .problem { --p-button-outlined-secondary-color: currentColor; --p-button-outlined-secondary-border-color: currentColor; }
    /* On a narrow window what is known about the step goes under its name. The key is on the step's page. */
    @media (max-width: 48rem) {
      .row-line { flex-wrap: wrap; row-gap: 0; }
      .facts { order: 1; flex: 1 0 100%; flex-wrap: wrap; justify-content: flex-start; padding-left: 5rem; }
      .facts > :not(.rq-key) { margin-top: var(--rq-space-2); }
      .facts .rq-key { display: none; }
      .use { padding-left: var(--rq-space-4); }
    }
  `],
})
export class ScenarioSequenceComponent implements OnInit {
  private readonly scenarioService = inject(ScenarioService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly announcer = inject(AnnouncerService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projectName = input.required<string>();
  readonly scenarioName = input('');
  /** The scenario as it was last read; null before it is first saved. */
  readonly scenario = input<ScenarioDto | null>(null);
  /** The draft. */
  readonly rows = model.required<readonly SequenceRow[]>();
  readonly dirty = input(false);
  readonly canEdit = input(false);
  readonly roleChoices = input<ActorRoleChoice[]>([]);
  /** The type a new step starts with. */
  readonly defaultType = input('Primary');
  /** The step to start on, by key. */
  readonly opened = input<string | null>(null);
  /** The use case the scenario was opened from, for a step's page to bring back. */
  readonly from = input<UseCaseReturn | null>(null);
  /** Off in the wizard, whose panel has the heading. */
  readonly heading = input(true);
  readonly reload = output<void>();

  protected readonly listState = carriedListState();
  readonly addAt = signal<number | null>(null);
  readonly addingScenario = signal(false);
  readonly editing = signal<SequenceRow | null>(null);
  readonly copying = signal<CopyRequest | null>(null);
  menuItems: MenuItem[] = [];

  /** The project's plain steps and where they are used; null until they are read. */
  readonly steps = signal<StepSummaryDto[] | null>(null);
  readonly usageFailed = signal(false);
  readonly scenarios = signal<ScenarioDto[]>([]);
  private readonly usage = computed<StepUsage>(() => {
    const steps = this.steps();
    return steps && new Map(steps.map(s => [s.id, s]));
  });
  private readonly savedIds = computed(() =>
    new Set((this.scenario()?.steps ?? []).filter(s => !s.isScenario).map(s => s.id)));
  private readonly open = signal<ReadonlySet<number>>(new Set());
  private readonly uses = signal<ReadonlyMap<number, UseRead>>(new Map());
  readonly primaryActorName = computed(() => this.scenario()?.primaryActorName ?? null);

  readonly problems = computed(() => this.rows().flatMap(row => {
    const why = copyProblem(row, this.rows(), this.savedIds(), this.usage());
    return why ? [{ row, why, original: row.copyOf!.name }] : [];
  }));

  /** Someone else can change the scenario, or use the step, while a dialog is open. */
  readonly editBlocked = computed(() => {
    const row = this.editing();
    if (!row) return null;
    const now = this.current(row);
    return !now ? 'Someone took this step out of the scenario, so it can\'t be edited here.'
      : this.others(now) ? 'Another scenario uses this step now. Cancel, then use Edit shared step to change it in all of them.' : null;
  });
  readonly copyBlocked = computed(() => {
    const row = this.copying()?.row;
    if (!row) return null;
    const now = this.current(row);
    return !now ? 'Someone took this step out of the scenario, so a copy can\'t take its place.'
      : this.others(now) === 0 ? 'No other scenario uses this step any more. Cancel, then edit it here.' : null;
  });

  /** The row that Add step was asked for on; null for the button. */
  private addFrom: SequenceRow | null = null;
  /** Reads go up by one each time, so an answer from before the last save is dropped. */
  private reads = 0;
  private lastRead: Promise<void> = Promise.resolve();
  private started = false;

  constructor() {
    // The step the page was opened at: where it is used, if others use it, and the focus.
    effect(() => {
      const key = this.opened();
      if (this.started || !key || (!this.usage() && !this.usageFailed())) return;
      const row = this.rows().find(r => r.key === key);
      if (!row) return;
      this.started = true;
      untracked(() => {
        if (this.others(row)) this.toggle(row);
        this.focusRow(row, 'name', true);
      });
    });
  }

  ngOnInit(): void {
    void this.refreshUsage();
  }

  /** Reads where the project's steps are used, and the scenarios' names, as they are now. */
  refreshUsage(): Promise<void> {
    return this.lastRead = this.readUsage(++this.reads);
  }

  private async readUsage(read: number): Promise<void> {
    this.usageFailed.set(false);
    const scenarios = this.canEdit() ? this.readScenarios(read) : null;
    try {
      const steps = await this.scenarioService.listSteps(this.projectName());
      if (read !== this.reads) return this.lastRead;
      this.steps.set(steps);
    } catch {
      if (read !== this.reads) return this.lastRead;
      this.usageFailed.set(true);
      return;
    }
    // One that isn't shared any more has nothing to show.
    const open = this.rows().filter(row => this.isOpen(row) && this.others(row));
    this.open.set(new Set(open.map(row => row.uid)));
    this.uses.update(uses => new Map([...uses].filter(([id]) => open.some(row => row.stepId === id))));
    open.forEach(row => void this.readUse(row));
    await scenarios;
  }

  /**
   * Why the server refused to save the steps, in words for this page: a name that is taken, or a step
   * that someone deleted. Null when it is neither.
   */
  async whyRefused(): Promise<string | null> {
    await this.refreshUsage();
    const usage = this.usage();
    if (!usage) return null;
    for (const row of this.rows()) {
      const named = row.stepId == null || row.content.name !== row.read?.name;
      const problem = named && !row.isScenario ? this.checkName(row.content.name, row) : null;
      if (problem) return problem;
      const gone = row.stepId != null && (row.isScenario ? this.scenarios().length > 0 && !this.scenarios().some(s => s.id === row.stepId)
        : !usage.has(row.stepId));
      if (gone) return `${this.actionOf(row)} is no longer in the project. Remove it from the steps, then save again.`;
    }
    return null;
  }

  /** Only to say early that a name is taken; the server says so too. */
  private async readScenarios(read: number): Promise<void> {
    try {
      const scenarios = await this.scenarioService.listScenarios(this.projectName());
      if (read === this.reads) this.scenarios.set(scenarios);
    } catch {
      // The save is refused then, with the server's words.
    }
  }

  // ---- what a row says -------------------------------------------------------------------------

  actionOf(row: SequenceRow): string {
    return actionOf(row.content.name, roleOf(row));
  }

  actor(row: SequenceRow): string | null {
    return actorOf(roleOf(row), this.primaryActorName());
  }

  /** How many other scenarios use the row's step; null while that isn't known. */
  others(row: SequenceRow): number | null {
    return otherUses(row, this.savedIds(), this.usage());
  }

  note(row: SequenceRow): string | null {
    return row.copyOf ? 'Copy' : row.stepId == null ? 'New' : isEdited(row) ? 'Edited' : null;
  }

  /** The row's step or sub-scenario as it was last read, when it has open issues. */
  issues(row: SequenceRow): StepDto | null {
    const step = row.stepId == null ? null : (this.scenario()?.steps ?? []).find(s => s.id === row.stepId);
    return step && (step.openIssues ?? 0) > 0 ? step : null;
  }

  issuesLabel(step: StepDto): string {
    const n = step.openIssues ?? 0;
    return `${n} open issue${n === 1 ? '' : 's'}${step.highestOpenSeverity ? `, highest ${step.highestOpenSeverity}` : ''}`;
  }

  tone(step: StepDto): RqTone {
    return issueSeverityTone(step.highestOpenSeverity);
  }

  // ---- links -----------------------------------------------------------------------------------

  pageLink(row: SequenceRow): unknown[] {
    return ['/projects', this.projectName(), row.isScenario ? 'scenarios' : 'steps', row.key ?? row.stepId];
  }

  /** What a step's page needs to come back to this row. */
  stepParams(): Params {
    const s = this.scenario();
    return s ? scenarioReturnParams(s.entityKey ?? s.id, this.from()) : {};
  }

  issueParams(row: SequenceRow): Params {
    return { ...(row.isScenario ? {} : this.stepParams()), tab: 'notes' };
  }

  // ---- where a shared step is used ---------------------------------------------------------------

  isOpen(row: SequenceRow): boolean {
    return this.open().has(row.uid);
  }

  isOpened(row: SequenceRow): boolean {
    return row.key != null && row.key === this.opened();
  }

  toggle(row: SequenceRow): void {
    const open = new Set(this.open());
    if (open.delete(row.uid)) {
      this.open.set(open);
      return;
    }
    this.open.set(open.add(row.uid));
    if (this.use(row)?.state !== 'ready') void this.readUse(row);
  }

  use(row: SequenceRow): UseRead | null {
    return row.stepId == null ? null : this.uses().get(row.stepId) ?? null;
  }

  /** Reads the row's step; what is shown of it stays until the answer. Null when it can't be read. */
  async readUse(row: SequenceRow): Promise<StepDetailDto | null> {
    const id = row.stepId;
    if (id == null) return null;
    const read = this.reads;
    if (this.use(row)?.state !== 'ready') this.putUse(id, { state: 'loading', usedIn: [] });
    const step = await this.scenarioService.getStep(this.projectName(), id).catch(() => null);
    if (read === this.reads) this.putUse(id, step ? { state: 'ready', usedIn: step.usedIn ?? [] } : { state: 'failed', usedIn: [] });
    return step;
  }

  private putUse(id: number, use: UseRead): void {
    this.uses.update(uses => new Map(uses).set(id, use));
  }

  private otherScenarios(row: SequenceRow): ScenarioUseDto[] {
    return (this.use(row)?.usedIn ?? []).filter(s => s.id !== this.scenario()?.id);
  }

  /** This scenario, which has the step at least in the draft, and the others, each with its page. */
  usedIn(row: SequenceRow): { name: string; link: unknown[] | null }[] {
    return [{ name: this.scenarioName() || 'This scenario', link: null }, ...this.otherScenarios(row).map(s => ({
      name: s.name, link: ['/projects', this.projectName(), 'scenarios', s.entityKey ?? s.id] }))];
  }

  // ---- the menu ----------------------------------------------------------------------------------

  openMenu(row: SequenceRow, index: number, event: Event, menu: Menu): void {
    this.menuItems = this.itemsFor(row, index);
    menu.toggle(event);
  }

  private itemsFor(row: SequenceRow, index: number): MenuItem[] {
    const others = this.others(row);
    const page = (label: string, icon: string): MenuItem => ({ label, icon, command: () => void this.router.navigate(this.pageLink(row),
      { queryParams: row.isScenario ? {} : this.stepParams(), state: this.listState }) });
    const items: MenuItem[] = [];
    if (row.isScenario) {
      items.push(page('Open scenario', 'pi pi-arrow-right'));
    } else if (others) {
      items.push(page('Edit shared step', 'pi pi-pencil'),
        { label: 'Use a copy here', icon: 'pi pi-copy', command: () => void this.startCopy(row) });
    } else {
      if (others === 0) {
        items.push({ label: 'Edit step', icon: 'pi pi-pencil', command: () => this.startEdit(row) });
      }
      if (row.stepId != null) items.push(page('Open step page', 'pi pi-arrow-right'));
    }
    if (index === 0) items.push({ label: 'Add step above', icon: 'pi pi-plus', command: () => this.startAdd(0, row) });
    items.push(
      { label: 'Add step below', icon: 'pi pi-plus', command: () => this.startAdd(this.indexOf(row) + 1, row) },
      { separator: true },
      { label: 'Move up', icon: 'pi pi-arrow-up', disabled: index === 0, command: () => this.move(row, -1) },
      { label: 'Move down', icon: 'pi pi-arrow-down', disabled: index === this.rows().length - 1, command: () => this.move(row, 1) },
      { separator: true },
      row.copyOf ? { label: 'Cancel the copy', icon: 'pi pi-undo', command: () => this.cancelCopy(row) }
        : { label: 'Remove from scenario', icon: 'pi pi-times', command: () => void this.remove(row) });
    return items;
  }

  // ---- changes to the draft ------------------------------------------------------------------------

  private indexOf(row: SequenceRow): number {
    return this.rows().findIndex(r => r.uid === row.uid);
  }

  /** The row as it is now: a save, or a change made elsewhere, replaces it while a dialog has it. */
  private current(row: SequenceRow): SequenceRow | null {
    return this.rows().find(r => r.uid === row.uid) ?? null;
  }

  onDrop(event: CdkDragDrop<unknown>): void {
    this.rows.set(moveRow(this.rows(), event.previousIndex, event.currentIndex));
  }

  move(row: SequenceRow, by: -1 | 1, focus: 'handle' | 'menu' = 'menu'): void {
    const from = this.indexOf(row);
    const to = from + by;
    if (to < 0 || to >= this.rows().length) return;
    this.rows.set(moveRow(this.rows(), from, to));
    this.announcer.announce(`Moved ${this.actionOf(row)} to step ${to + 1}.`);
    // Moving the row in the page takes the focus off it.
    this.focusRow(row, focus);
  }

  startAdd(at: number, from: SequenceRow | null = null): void {
    this.addFrom = from;
    this.addAt.set(at);
  }

  onAdded(row: SequenceRow, another: boolean): void {
    const at = this.addAt() ?? this.rows().length;
    // The list leaves out the steps that are here; this is for a second click on its way.
    if (row.stepId != null && this.rows().some(r => r.stepId === row.stepId)) return;
    this.rows.set(insertAt(this.rows(), at, row));
    this.announcer.announce(`Added ${this.actionOf(row)} as step ${at + 1}.`);
    this.addAt.set(another ? at + 1 : null);
    if (!another) this.focusRow(row, 'menu');
  }

  /** Nothing was added: back to the row it was asked for on, or to Add step. */
  closeAdd(): void {
    if (this.addAt() === null) return;
    this.addAt.set(null);
    if (this.addFrom && this.current(this.addFrom)) this.focusRow(this.addFrom, 'menu');
    else this.focusOn('[data-testid="scenario-add-step"] button');
  }

  /** The dialog opens at once, and says so when the step turns out to be shared by now. */
  startEdit(row: SequenceRow): void {
    this.editing.set(row);
    void this.refreshUsage();
  }

  closeEdit(): void {
    const row = this.editing();
    this.editing.set(null);
    if (row) this.focusRow(row, 'name');
  }

  closeCopy(): void {
    const row = this.copying()?.row;
    this.copying.set(null);
    if (row) this.focusRow(row, 'name');
  }

  onSubScenario(ref: ScenarioRef): void {
    this.addingScenario.set(false);
    if (this.scenarioIds().includes(ref.id)) return;
    const row = subScenarioRow(ref);
    this.rows.set([...this.rows(), row]);
    this.announcer.announce(`Added ${ref.name} as step ${this.rows().length}.`);
    this.focusRow(row, 'menu');
  }

  /** The scenarios that can't be added: this one, and the ones it has. */
  scenarioIds(): number[] {
    const own = this.scenario()?.id;
    return [...(own == null ? [] : [own]), ...this.rows().flatMap(r => r.isScenario && r.stepId != null ? [r.stepId] : [])];
  }

  readonly checkName = (name: string, row: SequenceRow | null = null): string | null =>
    nameTaken(name, this.rows(), this.steps() ?? [], this.scenarios(), row)?.message ?? null;

  onEdited(content: StepContent): void {
    const opened = this.editing();
    const row = opened && this.current(opened);
    if (!row) return;
    this.editing.set(null);
    this.rows.set(replaceRow(this.rows(), row.uid, { ...row, content: mergeContent(opened.content, content, row.content) }));
    this.focusRow(row, 'name');
  }

  /** Reads the step first: the copy starts from what it says now, and the dialog names who uses it now. */
  async startCopy(from: SequenceRow): Promise<void> {
    const step = await this.readUse(from);
    const current = this.current(from);
    if (!current) return;
    if (!step) {
      this.usageFailed.set(true);
      return;
    }
    const row = rereadRow(current, step);
    this.rows.set(replaceRow(this.rows(), row.uid, row));
    const others = (step.usedIn ?? []).filter(s => s.id !== this.scenario()?.id).map(s => s.name);
    if (others.length) {
      this.copying.set({ row, position: this.indexOf(row) + 1, others });
      return;
    }
    // Nobody else uses it any more, so it can be edited here.
    await this.refreshUsage();
    this.announcer.announce(`Only this scenario uses ${this.actionOf(row)} now.`);
  }

  onCopied(name: string): void {
    const row = this.current(this.copying()!.row);
    if (!row) return;
    this.copying.set(null);
    const copy = copyRow(row, name, this.savedIds());
    this.rows.set(replaceRow(this.rows(), row.uid, copy));
    this.focusRow(copy, 'name');
  }

  /** Puts the shared step back in the copy's place, unless it is here already or isn't this scenario's any more. */
  cancelCopy(row: SequenceRow): void {
    const original = row.copyOf;
    if (!original) return;
    const step = this.scenario()?.steps?.find(s => s.id === original.id);
    const putBack = step && !this.rows().some(r => r.stepId === original.id) ? rereadRow(original.row, step) : null;
    const at = this.indexOf(row);
    this.rows.set(replaceRow(this.rows(), row.uid, putBack));
    this.announcer.announce(putBack ? `Put ${this.actionOf(putBack)} back.` : 'Cancelled the copy.');
    if (putBack) this.focusRow(putBack, 'menu');
    else this.focusNear(at);
  }

  /**
   * Says what a removal does to the step itself: it stays for the others, or is deleted with its last use.
   * It asks who uses the step now, since that can have changed since the page was opened.
   */
  async remove(from: SequenceRow): Promise<void> {
    const saved = from.stepId != null && (this.scenario()?.steps ?? []).some(s => s.id === from.stepId);
    if (!saved) {
      this.removeRow(from);
      return;
    }
    if (!from.isScenario) await this.refreshUsage();
    const row = this.current(from);
    if (!row) return;
    const others = this.usageFailed() ? null : this.others(row);
    this.confirmation.confirm({
      header: 'Remove from this scenario?',
      message: escapeHtml(this.removalText(row, others)),
      acceptLabel: others === 0 && !row.isScenario ? 'Remove and delete' : 'Remove',
      rejectLabel: 'Cancel',
      accept: () => this.removeRow(row),
    });
  }

  private removalText(row: SequenceRow, others: number | null): string {
    const name = this.actionOf(row);
    if (row.isScenario) return `${name} stays in the project as a scenario. When you save, it is no longer a step here.`;
    if (others === 0) {
      return `No other scenario uses ${name}. When you save, the step is deleted, with its issues and annotations.`;
    }
    if (others) {
      const names = this.otherNames(row);
      return `${name} stays in ${names.length === others ? listed(names) : others === 1 ? 'the other scenario that uses it'
        : `the ${others} other scenarios that use it`}. When you save, it is no longer a step here.`;
    }
    return `When you save, ${name} is no longer a step here. If no other scenario uses it, it is deleted, with its issues and annotations.`;
  }

  /** The names of the other scenarios that use the row's step, as they were last read. */
  private otherNames(row: SequenceRow): string[] {
    const names = [...this.steps()?.find(s => s.id === row.stepId)?.usedInNames ?? []];
    const own = names.indexOf(this.scenario()?.name ?? '');
    if (own >= 0) names.splice(own, 1);
    return names;
  }

  private removeRow(row: SequenceRow): void {
    const at = this.indexOf(row);
    this.rows.set(replaceRow(this.rows(), row.uid, null));
    this.announcer.announce(`Removed ${this.actionOf(row)}.`);
    this.focusNear(at);
  }

  /** The row that is at the place of one that is gone, or Add step when there is none. */
  private focusNear(at: number): void {
    const next = this.rows()[Math.min(at, this.rows().length - 1)];
    if (next) this.focusRow(next, 'menu');
    else this.focusOn('[data-testid="scenario-add-step"] button');
  }

  private focusOn(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }

  /**
   * Puts the focus on a row's control: its name, or its Shared button when the name isn't one; or on the
   * row itself.
   */
  private focusRow(row: SequenceRow, control: 'name' | 'menu' | 'handle', scroll = false): void {
    afterNextRender(() => {
      const element = this.host.nativeElement.querySelector<HTMLElement>(`[data-uid="${row.uid}"]`);
      const target = control === 'menu' ? element?.querySelector<HTMLElement>('.menu button')
        : control === 'handle' ? element?.querySelector<HTMLElement>('.handle')
        : element?.querySelector<HTMLElement>('[data-focus="name"], [data-focus="shared"]');
      (target ?? element)?.focus();
      if (scroll) element?.scrollIntoView?.({ block: 'center' });
    }, { injector: this.injector });
  }
}
