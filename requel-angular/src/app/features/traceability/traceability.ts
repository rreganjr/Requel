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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MultiSelectModule } from '@openng/optimus-ui/multiselect';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { EmptyStateComponent } from '../../shared/empty-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { entityRoute } from '../../shared/entity-routes';
import { TraceabilityService } from '../../core/traceability.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GoalTraceDto, TRACE_GAP_KINDS, TraceGapDto, TraceGapKind } from '../../models/traceability';

const KIND_NAMES: readonly string[] = TRACE_GAP_KINDS.map(k => k.kind);

/**
 * #497: what references each goal, and the requirements nothing traces to or from. Gaps are
 * shown here, not raised as issues. #586: a project with a solution model gets its elements and
 * relationships per goal and the model gaps; the gaps can be filtered by kind, kept in the
 * `kinds` query parameter.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, SubmitErrorComponent, EmptyStateComponent,
    LoadingStateComponent, AppTagComponent, RouterLink, NgTemplateOutlet, MultiSelectModule, FormsModule],
  template: `
    <app-list-page title="Traceability" [eyebrow]="projectName" [showSearch]="false">
      <app-submit-error [message]="errorMessage()" testid="traceability-error" [retryable]="true" (retry)="load()" />

      @if (loading()) {
        <app-loading-state testid="traceability-loading" />
      } @else if (!errorMessage()) {
        <section class="trace-section" aria-labelledby="trace-goals-title">
          <h2 id="trace-goals-title" class="section-title">Goals and what references them</h2>
          @if (goals().length) {
            <app-data-table [value]="goals()" [columns]="tableColumns()" [showToolbar]="false"
                            [paginator]="false" testid="trace-matrix" rowTestid="trace-goal-row" />
          } @else {
            <app-empty-state icon="pi-flag" title="No goals yet" testid="trace-no-goals"
                             message="Add goals, then link stories and use cases to them." />
          }
        </section>

        <section class="trace-section" aria-labelledby="trace-gaps-title">
          <div class="gaps-header">
            <h2 id="trace-gaps-title" class="section-title">
              Gaps <span class="count" data-testid="trace-gaps-count">{{ filtering() ? filteredCount() + ' of ' + gapCount() : gapCount() }}</span>
            </h2>
            @if (gapCount()) {
              <p-multiselect [options]="kindOptions()" [ngModel]="selectedKinds()" (ngModelChange)="chooseKinds($event)"
                             optionLabel="label" optionValue="value" placeholder="All kinds"
                             [showToggleAll]="false" [filter]="false" [showClear]="true"
                             ariaLabel="Filter gaps by kind" data-testid="trace-kind-filter" class="kind-filter" />
            }
          </div>
          @if (gapGroups().length) {
            @for (group of gapGroups(); track group.kind) {
              <section class="gap-group" [attr.aria-labelledby]="'gap-' + group.kind"
                       [attr.data-testid]="'trace-gap-' + group.kind">
                <h3 class="gap-title" [id]="'gap-' + group.kind">
                  {{ group.label }} <span class="count">{{ group.gaps.length }}</span>
                </h3>
                <ul class="gap-list">
                  @for (gap of group.gaps; track gap.entity.entityType + gap.entity.id) {
                    <li>
                      @if (gap.entity.entityKey) {
                        <code class="trace-key" data-testid="trace-gap-key">{{ gap.entity.entityKey }}</code>
                      }
                      @if (linkFor(gap.entity); as link) {
                        <a [routerLink]="link" data-testid="trace-gap-link">{{ gap.entity.name }}</a>
                      } @else {
                        {{ gap.entity.name }}
                      }
                    </li>
                  }
                </ul>
              </section>
            }
          } @else if (gapCount()) {
            <app-empty-state icon="pi-filter-slash" title="No gaps of these kinds" testid="trace-no-filtered-gaps"
                             message="Clear the filter to see every gap." />
          } @else {
            <app-empty-state icon="pi-check-circle" title="No gaps" testid="trace-no-gaps"
                             message="Every requirement traces to and from something." />
          }
        </section>
      }
    </app-list-page>

    <ng-template #goalCell let-goal>
      <span class="goal-cell">
        @if (goal.entityKey) {
          <code class="trace-key" data-testid="trace-goal-key">{{ goal.entityKey }}</code>
        }
        <a [routerLink]="linkFor({ entityType: 'Goal', id: goal.id, name: goal.name })"
           data-testid="trace-goal-link">{{ goal.name }}</a>
        @if (goal.status === 'CONSTRAINT') {
          <app-tag tone="neutral" icon="pi pi-lock" label="Constraint" data-testid="trace-constraint"
                   title="Tagged constraint: it holds for the whole system rather than being realized by a story or use case." />
        } @else if (goal.status === 'THROUGH_REFINING_GOALS') {
          <app-tag tone="info" icon="pi pi-sitemap" label="Through refining goals" data-testid="trace-through-refining"
                   title="No story or use case of its own; a goal that refines it is realized." />
        } @else if (!goal.realized) {
          <app-tag tone="warning" icon="pi pi-exclamation-triangle" label="Not realized"
                   data-testid="trace-not-realized" />
        }
      </span>
    </ng-template>
    <ng-template #stakeholdersCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.stakeholders }" /></ng-template>
    <ng-template #actorsCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.actors }" /></ng-template>
    <ng-template #storiesCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.stories }" /></ng-template>
    <ng-template #useCasesCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.useCases }" /></ng-template>
    <ng-template #elementsCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.elements ?? [] }" /></ng-template>
    <ng-template #relationshipsCell let-goal><ng-container *ngTemplateOutlet="refsList; context: { \$implicit: goal.relationships ?? [] }" /></ng-template>
    <ng-template #refsList let-refs>
      @if (refs.length) {
        <ul class="refs">
          @for (ref of refs; track ref.entityType + ref.id) {
            <li>
              @if (ref.entityKey) {
                <code class="trace-key" data-testid="trace-ref-key">{{ ref.entityKey }}</code>
              }
              <a [routerLink]="linkFor(ref)" data-testid="trace-ref-link">{{ ref.name }}</a>
            </li>
          }
        </ul>
      } @else {
        <span class="none" aria-label="None">&mdash;</span>
      }
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    .trace-section + .trace-section { margin-top: var(--rq-space-6, 2rem); }
    .section-title { font-size: var(--rq-font-size-lg); margin: 0 0 var(--rq-space-3); }
    .gaps-header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--rq-space-3); }
    .kind-filter { min-width: 260px; max-width: 100%; }
    .gap-title { font-size: var(--rq-font-size-base, 1rem); margin: var(--rq-space-3) 0 var(--rq-space-2); }
    .count { color: var(--p-text-secondary-color); font-weight: normal; }
    /* #542 */
    .trace-key {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--rq-font-size-xs); color: var(--rq-text-muted-color); margin-right: var(--rq-space-1);
    }
    .gap-list, .refs { margin: 0; padding-left: var(--rq-space-4); }
    .refs { list-style: none; padding: 0; display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .goal-cell { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .none { color: var(--p-text-secondary-color); }
  `],
})
export class TraceabilityComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(TraceabilityService);

  projectName = '';
  readonly goals = signal<GoalTraceDto[]>([]);
  readonly gaps = signal<TraceGapDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** #586: whether the project has a solution element; the model columns show only then. */
  readonly modeled = signal(false);
  /** #586: the gap kinds chosen; none chosen shows every kind. */
  readonly selectedKinds = signal<TraceGapKind[]>([]);

  readonly gapCount = computed(() => this.gaps().length);
  readonly filtering = computed(() => this.selectedKinds().length > 0);
  private readonly filteredGaps = computed(() => {
    const kinds = this.selectedKinds();
    return kinds.length ? this.gaps().filter(g => kinds.includes(g.kind)) : this.gaps();
  });
  readonly filteredCount = computed(() => this.filteredGaps().length);
  /** The gaps by kind, in the server's kind order, kinds without gaps left out. */
  readonly gapGroups = computed(() => TRACE_GAP_KINDS
    .map(k => ({ ...k, gaps: this.filteredGaps().filter(g => g.kind === k.kind) }))
    .filter(g => g.gaps.length > 0));
  /** #586: the kinds that have gaps, with their counts, and any chosen kind that has none. */
  readonly kindOptions = computed(() => TRACE_GAP_KINDS
    .map(k => ({ kind: k.kind, label: k.label, count: this.gaps().filter(g => g.kind === k.kind).length }))
    .filter(k => k.count > 0 || this.selectedKinds().includes(k.kind))
    .map(k => ({ label: `${k.label} (${k.count})`, value: k.kind })));

  @ViewChild('goalCell', { static: true }) goalCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('stakeholdersCell', { static: true }) stakeholdersCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('actorsCell', { static: true }) actorsCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('storiesCell', { static: true }) storiesCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('useCasesCell', { static: true }) useCasesCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('elementsCell', { static: true }) elementsCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  @ViewChild('relationshipsCell', { static: true }) relationshipsCell!: TemplateRef<{ $implicit: GoalTraceDto }>;
  columns: DataTableColumn<GoalTraceDto>[] = [];
  private modelColumns: DataTableColumn<GoalTraceDto>[] = [];
  /** #586: the #497 columns, then the model columns when the project has a model. */
  readonly tableColumns = computed(() => this.modeled() ? [...this.columns, ...this.modelColumns] : this.columns);

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.columns = [
      { field: 'name', header: 'Goal', cellTemplate: this.goalCell },
      { field: 'stakeholders', header: 'Stakeholders', cellTemplate: this.stakeholdersCell },
      { field: 'actors', header: 'Actors', cellTemplate: this.actorsCell },
      { field: 'stories', header: 'Stories', cellTemplate: this.storiesCell },
      { field: 'useCases', header: 'Use cases', cellTemplate: this.useCasesCell },
    ];
    this.modelColumns = [
      { field: 'elements', header: 'Solution elements', cellTemplate: this.elementsCell },
      { field: 'relationships', header: 'Relationships', cellTemplate: this.relationshipsCell },
    ];
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const kinds = (params.get('kinds') ?? '').split(',').map(k => k.trim())
        .filter((k): k is TraceGapKind => KIND_NAMES.includes(k));
      this.selectedKinds.set(TRACE_GAP_KINDS.map(k => k.kind).filter(k => kinds.includes(k)));
    });
    void this.load();
  }

  /** #586: keep the chosen kinds in the URL, so a reload or a link keeps the filter. */
  chooseKinds(kinds: TraceGapKind[] | null): void {
    const chosen = TRACE_GAP_KINDS.map(k => k.kind).filter(k => (kinds ?? []).includes(k));
    this.selectedKinds.set(chosen);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { kinds: chosen.length ? chosen.join(',') : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const trace = await this.service.getTraceability(this.projectName);
      this.goals.set(trace.goals);
      this.gaps.set(trace.gaps);
      this.modeled.set(!!trace.modeled);
    } catch {
      this.errorMessage.set('Failed to load traceability.');
    } finally {
      this.loading.set(false);
    }
  }

  linkFor(ref: EntityReferenceDto): string[] | null {
    return entityRoute(this.projectName, ref.entityType, ref.id ?? null);
  }
}
