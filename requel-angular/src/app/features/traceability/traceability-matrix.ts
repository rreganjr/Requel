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
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppCardComponent } from '../../shared/app-card';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { entityRoute } from '../../shared/entity-routes';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GoalTraceDto } from '../../models/traceability';
import { goalsParams, traceRoute } from './trace-links';

/**
 * The goal matrix (#497): every goal with what references it, a column per type. #586: a project with
 * a solution model gets its elements and relationships too. #617: opened from Goal links.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability-matrix',
  standalone: true,
  imports: [AppCardComponent, AppDataTableComponent, AppTagComponent, RouterLink, NgTemplateOutlet],
  template: `
    <section aria-labelledby="trace-matrix-title">
      <a class="rq-action-link" [routerLink]="route()" [queryParams]="backParams()" data-testid="trace-close-matrix">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to goals
      </a>
      <h2 id="trace-matrix-title" class="rq-heading">Goal matrix</h2>
      <app-card>
        <app-data-table [value]="goals()" [columns]="tableColumns()" [showToolbar]="false"
                        [paginator]="false" testid="trace-matrix" rowTestid="trace-goal-row" />
      </app-card>
    </section>

    <ng-template #goalCell let-goal>
      <span class="goal-cell">
        @if (goal.entityKey) {
          <code class="rq-key" data-testid="trace-goal-key">{{ goal.entityKey }}</code>
        }
        <a [routerLink]="linkFor({ entityType: 'Goal', id: goal.id, name: goal.name, entityKey: goal.entityKey })"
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
                <code class="rq-key" data-testid="trace-ref-key">{{ ref.entityKey }}</code>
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
    .rq-heading { margin: var(--rq-space-2) 0 var(--rq-space-4); }
    .rq-key { margin-right: var(--rq-space-1); }
    .refs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .goal-cell { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .none { color: var(--p-text-secondary-color); }
  `],
})
export class TraceabilityMatrixComponent implements OnInit {
  readonly projectName = input.required<string>();
  readonly goals = input.required<GoalTraceDto[]>();
  /** #586: whether the project has a solution element; the model columns show only then. */
  readonly modeled = input(false);
  /** The goal selected in the list, to go back to. */
  readonly goalParam = input<string | null>(null);

  readonly route = computed(() => traceRoute(this.projectName()));
  readonly backParams = computed(() => goalsParams(this.goalParam()));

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
  }

  linkFor(ref: EntityReferenceDto): string[] | null {
    return entityRoute(this.projectName(), ref.entityType, ref.id ?? null, ref.entityKey);
  }
}
