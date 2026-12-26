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
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SelectModule } from '@openng/optimus-ui/select';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { scenarioTypeTone } from '../../shared/scenario-type';
import { issueSeverityIcon, issueSeverityTone } from '../../shared/severity';
import { PRIMARY_ACTOR_LABEL, actionOf } from '../../shared/actor-role';
import { severityLabel } from '../../models/annotation';
import { StepSummaryDto } from '../../models/scenario';
import { ScenarioService } from '../../core/scenario.service';

/**
 * A project's plain steps (#505, #628), each once: who does it, how many scenarios use it and its open
 * issues, filtered by name, type, open issues and shared.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-step-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, FormsModule, RouterLink,
    SelectModule, CheckboxModule],
  template: `
    <app-list-page title="Steps" layout="open" [fill]="true" [showSearch]="false">
      @if (steps().length) { <p summary class="rq-display-text" data-testid="step-list-summary">{{ summary() }}</p> }
      <app-data-table scrollHeight="flex" [list]="list" [noun]="['step', 'steps']"
                      [value]="visible()" [totalRows]="steps().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="load()"
                      [globalFilterFields]="['name', 'displayName', 'actorName', 'entityKey']"
                      testid="step-list" rowTestid="step-row" (rowClick)="open($event)"
                      emptyTitle="No steps yet" emptyMessage="Steps are added in a scenario."
                      emptyIcon="pi-step-forward">
        <div toolbarActions class="step-filters">
          <span class="filter-check">
            <p-checkbox inputId="step-filter-shared" [binary]="true" [ngModel]="shared()"
                        (ngModelChange)="setShared($event)" data-testid="step-filter-shared" />
            <label for="step-filter-shared">Shared only</label>
          </span>
          <span class="filter-check">
            <p-checkbox inputId="step-filter-issues" [binary]="true" [ngModel]="withIssues()"
                        (ngModelChange)="setWithIssues($event)" data-testid="step-filter-issues" />
            <label for="step-filter-issues">Has open issues</label>
          </span>
          <p-select [options]="typeOptions()" [ngModel]="type()" (ngModelChange)="setType($event)"
                    placeholder="All types" [showClear]="true" ariaLabel="Filter by type"
                    data-testid="step-type-filter" class="type-filter" />
        </div>
        <ng-template #rowActions let-step>
          <a class="rq-action-link open-step" [routerLink]="linkTo(step)" [state]="list.linkState()" (click)="list.remember(step.id)"
             [attr.aria-label]="'Open step ' + step.name" data-testid="step-open">
            Open step <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
        </ng-template>
      </app-data-table>
    </app-list-page>

    <ng-template #whoCell let-step>{{ who(step) }}</ng-template>
    <ng-template #typeCell let-step>
      @if (step.scenarioType) { <app-tag [tone]="typeTone(step.scenarioType)" [label]="step.scenarioType" /> }
    </ng-template>
    <!-- The rest of the row opens the step; a shared one's count goes to where it is used. -->
    <ng-template #usedInCell let-step>
      @if (step.usedIn > 1) {
        <a class="used-in" [routerLink]="linkTo(step)" fragment="used-in" [state]="list.linkState()" data-testid="step-shared"
           (click)="$event.stopPropagation(); list.remember(step.id)">
          <i class="pi pi-link" aria-hidden="true"></i> {{ step.usedIn }} scenarios</a>
      } @else {
        <span class="none">1 scenario</span>
      }
    </ng-template>
    <ng-template #issuesCell let-step>
      @if (step.openIssues > 0) {
        <app-tag [tone]="tone(step.highestOpenSeverity)" [icon]="icon(step.highestOpenSeverity)" [label]="issuesLabel(step)"
                 data-testid="step-open-issues" />
      } @else {
        <span class="none" data-testid="step-open-issues">0</span>
      }
    </ng-template>
  `,
  styles: [`
    /* Fill mode (#221), as the other list pages. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .step-filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); }
    .type-filter { min-width: 10rem; }
    .filter-check { display: inline-flex; align-items: center; gap: var(--rq-space-2); }
    .none { color: var(--p-text-secondary-color); }
    .open-step { white-space: nowrap; }
    .used-in { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: var(--rq-target-min); padding: 0 var(--rq-space-2);
      border: 1px solid var(--rq-tag-info-border); border-radius: var(--rq-radius-md); background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg);
      font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); text-decoration: none; white-space: nowrap; }
    .used-in:hover { text-decoration: underline; }
  `],
})
export class StepListComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly scenarioService = inject(ScenarioService);

  readonly steps = signal<StepSummaryDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** #505, #632: the filter text, the filters below, the sort and the page, kept in the URL. */
  readonly list = listState('steps', { sort: 'name', filters: ['type', 'issues', 'shared'] });
  readonly type = computed(() => this.list.param('type') || null);
  readonly withIssues = computed(() => this.list.param('issues') === '1');
  readonly shared = computed(() => this.list.param('shared') === '1');

  /** The types the project's steps have, for the type filter. */
  readonly typeOptions = computed(() =>
    [...new Set(this.steps().map(s => s.scenarioType).filter((t): t is string => !!t))].sort());

  /** The steps the type, open issues and shared filters leave; the table applies the text. */
  readonly visible = computed(() => this.steps().filter(s =>
    (!this.type() || s.scenarioType === this.type())
    && (!this.withIssues() || s.openIssues > 0)
    && (!this.shared() || s.usedIn > 1)));

  readonly summary = computed(() => {
    const [steps, shared] = [this.steps().length, this.steps().filter(s => s.usedIn > 1).length];
    return `${steps} ${steps === 1 ? 'step' : 'steps'} · ${shared || 'none'} shared across scenarios`;
  });

  @ViewChild('whoCell', { static: true }) whoCell!: TemplateRef<{ $implicit: StepSummaryDto }>;
  @ViewChild('issuesCell', { static: true }) issuesCell!: TemplateRef<{ $implicit: StepSummaryDto }>;
  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<{ $implicit: StepSummaryDto }>;
  @ViewChild('usedInCell', { static: true }) usedInCell!: TemplateRef<{ $implicit: StepSummaryDto }>;
  columns: DataTableColumn<StepSummaryDto>[] = [];

  private projectName = '';

  async ngOnInit(): Promise<void> {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.columns = [
      { field: 'name', header: 'Step', sortable: true, icon: ENTITY_ICONS['Step'], link: step => this.linkTo(step) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'actorName', header: 'Who', cellTemplate: this.whoCell },
      { field: 'scenarioType', header: 'Type', sortable: true, cellTemplate: this.typeCell },
      { field: 'usedIn', header: 'Used in', sortable: true, cellTemplate: this.usedInCell },
      { field: 'openIssues', header: 'Open issues', sortable: true, cellTemplate: this.issuesCell },
    ];
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      // Named as on a scenario's page, where the actor is apart from the action too.
      const steps = await this.scenarioService.listSteps(this.projectName);
      this.steps.set(steps.map(step => ({ ...step, name: actionOf(step.name, step) })));
    } catch {
      this.errorMessage.set('Failed to load steps.');
    } finally {
      this.loading.set(false);
    }
  }

  open(step: StepSummaryDto): void {
    this.list.open(this.linkTo(step), step.id);
  }

  linkTo(step: StepSummaryDto): unknown[] {
    return ['/projects', this.projectName, 'steps', step.entityKey ?? step.id];
  }

  /** Who does the step: the primary actor, the system, the named actor, or nobody said. */
  who(step: StepSummaryDto): string {
    switch (step.actorRole) {
      case 'PRIMARY_ACTOR': return PRIMARY_ACTOR_LABEL;
      case 'SYSTEM': return 'System';
      case 'NAMED': return step.actorName ?? '';
      default: return '';
    }
  }

  tone = issueSeverityTone;
  icon = issueSeverityIcon;
  typeTone = scenarioTypeTone;

  issuesLabel(step: StepSummaryDto): string {
    const severity = step.highestOpenSeverity ? `, ${severityLabel(step.highestOpenSeverity)}` : '';
    return `${step.openIssues} open${severity}`;
  }

  setType(value: string | null): void { this.list.set({ type: value || null }); }
  setWithIssues(value: boolean): void { this.list.set({ issues: value ? '1' : null }); }
  setShared(value: boolean): void { this.list.set({ shared: value ? '1' : null }); }
}
