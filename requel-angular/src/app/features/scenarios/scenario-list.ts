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
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ScenarioDto } from '../../models/scenario';
import { ScenarioService } from '../../core/scenario.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scenario-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule],
  template: `
    <app-list-page title="Scenarios" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New scenario" icon="pi pi-plus" data-testid="scenario-list-new" (onClick)="onNew()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['scenario', 'scenarios']"
                      [value]="reviewFiltered()" [totalRows]="scenarios().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadScenarios()" [rowActions]="rowActions" [rows]="15"
                      [globalFilterFields]="['displayName', 'name', 'text', 'scenarioType', 'createdBy', 'entityKey']"
                      testid="scenario-list" (rowClick)="onSelect({ data: $event })"
                      emptyTitle="No scenarios yet"
                      emptyMessage="Describe the flows this project needs to support."
                      emptyIcon="pi-list-check" emptyActionLabel="New scenario"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNew()">
        <app-review-filter toolbarActions [(value)]="reviewFilter" />
      </app-data-table>
    </app-list-page>
    <ng-template #reviewCell let-s><app-review-cell [review]="s.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  `]
})
export class ScenarioListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('scenarios', { sort: 'displayName', filters: ['review'] });
  scenarios = signal<ScenarioDto[]>([]);
  loading = signal(false);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Scenario'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.scenarios().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: ScenarioDto }>;

  columns: DataTableColumn<ScenarioDto>[] = [
    // #468: a scenario's name reads with its actor role filled in.
    { field: 'displayName', header: 'Scenario', sortable: true, icon: ENTITY_ICONS['Scenario'], description: s => s.text,
      link: s => this.linkTo(s) },
    { field: 'entityKey', header: 'Key', sortable: true }, // #542
    { field: 'scenarioType', header: 'Type', sortable: true },
    { field: 'createdBy', header: 'Created by', sortable: true }
  ];
  rowActions: RowAction<ScenarioDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: s => this.onSelect({ data: s }) }
  ];

  projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private scenarioService: ScenarioService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    // #501: the Status column's template exists only once the view is built.
    this.columns.splice(3, 0, { field: 'review', header: 'Review status', cellTemplate: this.reviewCell });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      await this.permissionService.loadForProject(this.projectName);
      this.loadScenarios();
    });
  }

  async loadScenarios(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      // #468: every row has the name as it reads (the stored name when the server sends none).
      this.scenarios.set((await this.scenarioService.listScenarios(this.projectName))
        .map(s => ({ ...s, displayName: s.displayName ?? s.name })));
    } catch {
      this.errorMessage.set('Failed to load scenarios.');
    } finally {
      this.loading.set(false);
    }
  }

  onNew(): void {
    this.list.open(['/projects', this.projectName, 'scenarios', 'new']);
  }

  onSelect(event: { data?: ScenarioDto | ScenarioDto[] }): void {
    const s = Array.isArray(event.data) ? event.data[0] : event.data;
    if (s) this.list.open(this.linkTo(s), s.id);
  }

  private linkTo(s: ScenarioDto): unknown[] {
    return ['/projects', this.projectName, 'scenarios', s.entityKey ?? s.id];
  }
}
