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
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { AppTagComponent } from '../../shared/app-tag';
import { EmptyStateComponent } from '../../shared/empty-state';
import { GoalTraceDto } from '../../models/traceability';
import { GOAL_STATUSES, GoalStatus, goalStatus } from './goal-status';
import { goalsParams, traceRoute } from './trace-links';
import { TraceabilityGoalDetailComponent } from './traceability-goal-detail';

const PAGE_SIZE = 8;

/**
 * Goal links (#617): the goals with their status, and beside them what references the selected one.
 * The selection is in the URL by the goal's key or id. On a narrow screen the selected goal takes the
 * list's place, with a link back to it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability-goals-view',
  standalone: true,
  imports: [RouterLink, FormsModule, ButtonModule, IconField, InputIcon, InputText, SelectModule, AppTagComponent,
    EmptyStateComponent, TraceabilityGoalDetailComponent],
  template: `
    <section aria-labelledby="trace-goals-title">
      <div class="head">
        <div>
          <h2 id="trace-goals-title" class="rq-heading">Goals</h2>
          <p class="intro" data-testid="trace-goals-count">{{ countText() }}</p>
        </div>
        @if (goals().length) {
          <a class="p-button p-button-outlined p-button-secondary matrix-link" [routerLink]="route()"
             [queryParams]="matrixParams()" data-testid="trace-open-matrix">
            <i class="pi pi-table" aria-hidden="true"></i> Open matrix
          </a>
        }
      </div>
      @if (!goals().length) {
        <app-empty-state icon="pi-flag" title="No goals yet" testid="trace-no-goals"
                         message="Add goals, then link stories and use cases to them." />
      } @else {
        <div class="columns" [class.has-selection]="selected()">
          <div class="rq-panel list">
            <div class="filters">
              <p-iconfield class="search">
                <p-inputicon styleClass="pi pi-search" />
                <input pInputText type="search" placeholder="Find a goal" aria-label="Find a goal by name or key"
                       [value]="search()" (input)="search.set($any($event.target).value)" data-testid="trace-goal-search" />
              </p-iconfield>
              <p-select [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="status()"
                        (ngModelChange)="status.set($event)" ariaLabel="Goal status" data-testid="trace-goal-status" />
            </div>
            @if (page().length) {
              <ul>
                @for (goal of page(); track goal.id) {
                  <li>
                    <a class="goal" [routerLink]="route()" [queryParams]="selectParams(goal)" [id]="'trace-goal-' + goal.id"
                       [attr.aria-current]="goal.id === selected()?.id ? 'true' : null" data-testid="trace-goal-item"
                       (click)="showDetail()">
                      <span class="goal-text">
                        <span class="goal-name">{{ goal.name }}</span>
                        @if (goal.entityKey) {
                          <code class="rq-key">{{ goal.entityKey }}</code>
                        }
                      </span>
                      <app-tag [tone]="statusOf(goal).tone" [label]="statusOf(goal).label" />
                      <i class="pi pi-chevron-right" aria-hidden="true"></i>
                    </a>
                  </li>
                }
              </ul>
            } @else {
              <app-empty-state icon="pi-filter-slash" title="No goals match" testid="trace-no-filtered-goals"
                               message="Try another name, key, or status." [showAction]="true"
                               actionLabel="Show all goals" actionIcon="pi pi-times" (action)="reset()" />
            }
            <div class="foot">
              <span role="status" data-testid="trace-goals-shown">{{ shownText() }}</span>
              @if (pages() > 1) {
                <span class="pager">
                  <p-button label="Previous" icon="pi pi-chevron-left" size="small" severity="secondary" [outlined]="true"
                            [disabled]="pageIndex() === 0" (onClick)="pageIndex.set(pageIndex() - 1)"
                            data-testid="trace-goals-previous" />
                  <p-button label="Next" icon="pi pi-chevron-right" iconPos="right" size="small" severity="secondary"
                            [outlined]="true" [disabled]="pageIndex() >= pages() - 1"
                            (onClick)="pageIndex.set(pageIndex() + 1)" data-testid="trace-goals-next" />
                </span>
              }
            </div>
          </div>
          <div class="detail">
            @if (selected(); as goal) {
              <a class="rq-action-link back" [routerLink]="route()" [queryParams]="listParams" data-testid="trace-back-to-goals"
                 (click)="showList(goal)">
                <i class="pi pi-arrow-left" aria-hidden="true"></i> All goals
              </a>
              <app-traceability-goal-detail [projectName]="projectName()" [goal]="goal" [modeled]="modeled()" />
            } @else {
              <p class="rq-panel choose" data-testid="trace-choose-goal">Choose a goal to see what references it.</p>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    .head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
      gap: var(--rq-space-3); margin-bottom: var(--rq-space-4); }
    .intro { margin: var(--rq-space-1) 0 0; color: var(--p-text-secondary-color); }
    .matrix-link { gap: var(--rq-space-2); background: var(--rq-card-bg); color: var(--p-text-color); text-decoration: none; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.06fr); align-items: start;
      gap: var(--rq-space-4); }
    .filters { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); }
    .search { flex: 1 1 10rem; }
    .search input { width: 100%; }
    li { border-top: 1px solid var(--rq-card-border); }
    .goal { display: flex; align-items: center; gap: var(--rq-space-3); min-height: 2.75rem;
      padding: var(--rq-space-2) var(--rq-space-4); border-left: 3px solid transparent; color: var(--p-text-color);
      text-decoration: none; }
    .goal:hover, .goal[aria-current] { background: var(--rq-tint-bg); }
    .goal:focus-visible { outline-offset: -2px; }
    .goal[aria-current] { border-left-color: var(--p-primary-color); }
    .goal[aria-current] .goal-name { color: var(--p-primary-color); }
    .goal-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .goal-name { display: block; font-weight: var(--rq-font-weight-bold); }
    .goal .pi { font-size: 0.75rem; color: var(--p-text-secondary-color); }
    .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2);
      padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border);
      color: var(--p-text-secondary-color); }
    .pager { display: inline-flex; gap: var(--rq-space-2); }
    .choose { margin: 0; padding: var(--rq-space-6) var(--rq-space-4); color: var(--p-text-secondary-color); }
    .back { display: none; margin-bottom: var(--rq-space-3); }

    @media (max-width: 64rem) {
      .columns { grid-template-columns: minmax(0, 1fr); }
      .has-selection .list, .columns:not(.has-selection) .detail { display: none; }
      .back { display: inline-flex; }
    }
  `],
})
export class TraceabilityGoalsViewComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projectName = input.required<string>();
  readonly goals = input.required<readonly GoalTraceDto[]>();
  readonly modeled = input(false);
  /** The goal to select: its key, in any case, or its id. Nothing is selected for one that isn't here. */
  readonly goalParam = input<string | null>(null);

  readonly search = signal('');
  readonly status = signal<GoalStatus['value'] | 'ALL'>('ALL');
  readonly statusOptions = [{ label: 'All statuses', value: 'ALL' as const }, ...GOAL_STATUSES];

  readonly route = computed(() => traceRoute(this.projectName()));
  readonly selected = computed(() => {
    const wanted = this.goalParam()?.toLowerCase();
    return wanted ? this.goals().find(g => g.entityKey?.toLowerCase() === wanted || String(g.id) === wanted) : undefined;
  });
  private readonly matching = computed(() => {
    const text = this.search().trim().toLowerCase();
    return this.goals().filter(g => (this.status() === 'ALL' || goalStatus(g).value === this.status())
      && (!text || g.name.toLowerCase().includes(text) || !!g.entityKey?.toLowerCase().includes(text)));
  });
  readonly pages = computed(() => Math.ceil(this.matching().length / PAGE_SIZE));
  /** Starts at the selected goal's page, so a link to a goal shows it in the list. */
  readonly pageIndex = linkedSignal(() => Math.floor(
    Math.max(0, this.matching().findIndex(g => g.id === this.selected()?.id)) / PAGE_SIZE));
  readonly page = computed(() => this.matching().slice(this.pageIndex() * PAGE_SIZE, (this.pageIndex() + 1) * PAGE_SIZE));

  readonly countText = computed(() => {
    const [all, gaps] = [this.goals().length, this.goals().filter(g => goalStatus(g).value === 'NOT_REALIZED').length];
    return `${all} ${all === 1 ? 'goal' : 'goals'} · ${gaps} with gaps`;
  });
  readonly shownText = computed(() => {
    const [from, count, found] = [this.pageIndex() * PAGE_SIZE, this.page().length, this.matching().length];
    return found <= PAGE_SIZE ? `Showing ${count} of ${this.goals().length} goals`
      : `Showing ${from + 1}–${from + count} of ${found} goals`;
  });

  readonly listParams = goalsParams();
  readonly matrixParams = computed(() => goalsParams(this.paramOf(this.selected()), true));

  selectParams(goal: GoalTraceDto) {
    return goalsParams(this.paramOf(goal));
  }

  private paramOf(goal: GoalTraceDto | undefined): string | null {
    return goal ? goal.entityKey ?? String(goal.id) : null;
  }

  statusOf(goal: GoalTraceDto): GoalStatus {
    return goalStatus(goal);
  }

  reset(): void {
    this.search.set('');
    this.status.set('ALL');
  }

  /** On a narrow screen the list goes away with the link just followed: the focus moves to the goal. */
  showDetail(): void {
    this.focusOnceShown('.back');
  }

  /** ...and back to the goal's place in the list. */
  showList(goal: GoalTraceDto): void {
    this.focusOnceShown('#trace-goal-' + goal.id);
  }

  private focusOnceShown(selector: string): void {
    setTimeout(() => {
      const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
      if (target?.offsetParent) target.focus();
    }, 50);
  }
}
