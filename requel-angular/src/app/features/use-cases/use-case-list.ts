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
import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal, TemplateRef, untracked, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { UseCaseDto } from '../../models/use-case';
import { UseCaseService } from '../../core/use-case.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { DiagramComponent } from '../../shared/app-diagram';
import { ListViewOption, ListViewToggleComponent } from '../../shared/list-view-toggle';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto } from '../../models/diagram';


@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule,
            ListViewToggleComponent, DiagramComponent],
  template: `
    <app-list-page title="Use cases" layout="open" [fill]="true" [showSearch]="false">
      <app-list-view-toggle actions [options]="viewOptions" [(value)]="view"
                            ariaLabel="Show use cases as" testid="use-case-list-view" />
      @if (canEdit()) {
        <p-button actions label="New use case" icon="pi pi-plus" data-testid="use-case-list-new"
                  (onClick)="onCreate()" />
      }

      @if (view() === 'diagram') {
        <div class="rq-panel uc-list-diagram">
          <app-diagram [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? 'Use case diagram'"
                       [loading]="diagramLoading()" [error]="diagramError()"
                       downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                       testid="use-case-list-diagram" />
        </div>
      } @else {
      <app-data-table scrollHeight="flex" [list]="list" [noun]="['use case', 'use cases']"
                      [value]="reviewFiltered()" [totalRows]="useCases().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadUseCases()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'text', 'primaryActorName', 'createdBy', 'entityKey']"
                      testid="use-case-list" (rowClick)="onSelect({ data: $event })"
                      emptyTitle="No use cases yet"
                      emptyMessage="Capture the goals actors accomplish with this system."
                      emptyIcon="pi-sitemap" emptyActionLabel="New use case"
                      [showEmptyAction]="canEdit()" (emptyAction)="onCreate()">
        <app-review-filter toolbarActions [(value)]="reviewFilter" />
      </app-data-table>
      }
    </app-list-page>

    <ng-template #primaryActorCell let-uc>{{ uc.primaryActorName ?? '—' }}</ng-template>
    <ng-template #reviewCell let-uc><app-review-cell [review]="uc.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .uc-list-diagram { flex: 1 1 auto; min-height: 0; padding: var(--rq-space-4); overflow: auto; }
  `]
})
export class UseCaseListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('use-cases', { sort: 'name', filters: ['review'] });
  useCases = signal<UseCaseDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('UseCase'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.useCases().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: UseCaseDto }>;

  @ViewChild('primaryActorCell', { static: true }) primaryActorCell!: TemplateRef<{ $implicit: UseCaseDto }>;
  columns: DataTableColumn<UseCaseDto>[] = [];
  rowActions: RowAction<UseCaseDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: uc => this.onSelect({ data: uc }) }
  ];

  /** #576: table or diagram, kept in the `view` query parameter by the toggle. */
  readonly view = signal<string>('table');
  readonly viewOptions: ListViewOption[] = [
    { label: 'Table', value: 'table', icon: 'pi pi-table' },
    { label: 'Diagram', value: 'diagram', icon: 'pi pi-sitemap' },
  ];
  readonly diagram = signal<DiagramDto | null>(null);
  readonly diagramLoading = signal(false);
  readonly diagramError = signal<string | null>(null);

  private readonly diagramService = inject(DiagramService);
  private projectName = '';

  constructor(
    private route: ActivatedRoute,
    private useCaseService: UseCaseService,
    private permissionService: PermissionService
  ) {
    // #576: the diagram is fetched the first time the Diagram view is shown.
    effect(() => {
      if (this.view() === 'diagram') {
        untracked(() => {
          if (!this.diagram() && !this.diagramLoading()) void this.loadDiagram();
        });
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.columns = [
      { field: 'name', header: 'Use case', sortable: true, icon: ENTITY_ICONS['UseCase'], description: uc => uc.text,
        link: uc => this.linkTo(uc) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'primaryActorName', header: 'Primary actor', cellTemplate: this.primaryActorCell },
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
      { field: 'createdBy', header: 'Created by', sortable: true }
    ];
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    await this.permissionService.loadForProject(this.projectName);
    await this.loadUseCases();
  }

  async loadUseCases(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.useCases.set(await this.useCaseService.listUseCases(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load use cases.');
    } finally {
      this.loading.set(false);
    }
  }

  onSelect(event: { data?: UseCaseDto | UseCaseDto[] }): void {
    const uc = Array.isArray(event.data) ? event.data[0] : event.data;
    if (uc) this.list.open(this.linkTo(uc), uc.id);
  }

  private linkTo(uc: UseCaseDto): unknown[] {
    return ['/projects', this.projectName, 'use-cases', uc.entityKey ?? uc.id];
  }

  async loadDiagram(): Promise<void> {
    this.diagramLoading.set(true);
    this.diagramError.set(null);
    try {
      this.diagram.set(await this.diagramService.useCaseDiagram(this.projectName));
    } catch (e) {
      this.diagramError.set(DiagramService.errorMessage(e));
    } finally {
      this.diagramLoading.set(false);
    }
  }

  async downloadPlantUml(): Promise<void> {
    try {
      const dto = await this.diagramService.useCaseDiagram(this.projectName, 'plantuml');
      this.diagramService.download(dto, `${this.projectName}-usecases`);
    } catch (e) {
      this.diagramError.set(DiagramService.errorMessage(e));
    }
  }

  onCreate(): void {
    this.list.open(['/projects', this.projectName, 'use-cases', 'new']);
  }
}
