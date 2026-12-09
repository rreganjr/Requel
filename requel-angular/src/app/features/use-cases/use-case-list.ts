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
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { UseCaseDto } from '../../models/use-case';
import { UseCaseService } from '../../core/use-case.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { DiagramComponent } from '../../shared/app-diagram';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto } from '../../models/diagram';

/** #576: the list shows the table or the project's use case diagram (`?view=diagram`). */
export type UseCaseListView = 'table' | 'diagram';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule, SubmitErrorComponent,
            SelectButtonModule, FormsModule, DiagramComponent],
  template: `
    <app-list-page title="Use Cases" [fill]="true" [showSearch]="false">
      <p-selectbutton actions [options]="viewOptions" optionLabel="label" optionValue="value"
                      [ngModel]="view()" (ngModelChange)="chooseView($event)" [allowEmpty]="false"
                      aria-label="Show use cases as" data-testid="use-case-list-view">
        <ng-template #item let-option>
          <i [class]="option.icon" aria-hidden="true"></i><span>{{ option.label }}</span>
        </ng-template>
      </p-selectbutton>
      <app-submit-error [message]="errorMessage()" testid="use-case-list-error" />

      @if (view() === 'diagram') {
        <div class="uc-list-diagram">
          <app-diagram [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? 'Use case diagram'"
                       [loading]="diagramLoading()" [error]="diagramError()"
                       downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                       testid="use-case-list-diagram" />
        </div>
      } @else {
      <app-data-table scrollHeight="flex" [value]="reviewFiltered()" [columns]="columns" [loading]="loading()"
                      [rowActions]="rowActions" searchPlaceholder="Search use cases..."
                      [globalFilterFields]="['name', 'primaryActorName', 'createdBy', 'entityKey']"
                      testid="use-case-list" (rowClick)="onSelect({ data: $event })"
                      emptyTitle="No use cases yet"
                      emptyMessage="Capture the goals actors accomplish with this system."
                      emptyIcon="pi-directions" emptyActionLabel="New Use Case"
                      [showEmptyAction]="canEdit()" (emptyAction)="onCreate()">
        <div toolbarActions>
          <app-review-filter [(value)]="reviewFilter" />
          @if (canEdit()) {
            <p-button label="New Use Case" icon="pi pi-plus" (onClick)="onCreate()" />
          }
        </div>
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
    .uc-list-diagram { flex: 1 1 auto; min-height: 0; overflow: auto; }
    p-selectbutton i { margin-right: 0.375rem; }
  `]
})
export class UseCaseListComponent implements OnInit {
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

  /** #576: table or diagram, kept in the `view` query parameter. */
  readonly view = signal<UseCaseListView>('table');
  readonly viewOptions = [
    { label: 'Table', value: 'table', icon: 'pi pi-table' },
    { label: 'Diagram', value: 'diagram', icon: 'pi pi-sitemap' },
  ];
  readonly diagram = signal<DiagramDto | null>(null);
  readonly diagramLoading = signal(false);
  readonly diagramError = signal<string | null>(null);

  private readonly diagramService = inject(DiagramService);
  private readonly destroyRef = inject(DestroyRef);
  private projectName = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private useCaseService: UseCaseService,
    private permissionService: PermissionService
  ) {}

  async ngOnInit(): Promise<void> {
    this.columns = [
      { field: 'name', header: 'Name', sortable: true, link: uc => ['/projects', this.projectName, 'use-cases', uc.id] },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'review', header: 'Status', cellTemplate: this.reviewCell }, // #501
      { field: 'primaryActorName', header: 'Primary Actor', cellTemplate: this.primaryActorCell },
      { field: 'createdBy', header: 'Created By', sortable: true }
    ];
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const view: UseCaseListView = params.get('view') === 'diagram' ? 'diagram' : 'table';
      this.view.set(view);
      if (view === 'diagram' && !this.diagram() && !this.diagramLoading()) void this.loadDiagram();
    });
    await this.permissionService.loadForProject(this.projectName);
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
    if (uc) this.router.navigate(['/projects', this.projectName, 'use-cases', uc.id]);
  }

  chooseView(view: UseCaseListView): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'diagram' ? 'diagram' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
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
    this.router.navigate(['/projects', this.projectName, 'use-cases', 'new']);
  }
}
