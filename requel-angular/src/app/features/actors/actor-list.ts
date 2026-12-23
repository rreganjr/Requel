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
import { ACTOR_KIND_LABELS, ActorDto } from '../../models/actor';
import { ActorService } from '../../core/actor.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actor-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule],
  template: `
    <app-list-page title="Actors" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New actor" icon="pi pi-plus" data-testid="actor-list-new" (onClick)="onNewActor()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['actor', 'actors']"
                      [value]="reviewFiltered()" [totalRows]="actors().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadActors()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'text', 'createdBy', 'entityKey']"
                      testid="actor-list" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No actors yet"
                      emptyMessage="Add the actors that interact with this system."
                      emptyIcon="pi-user" emptyActionLabel="New actor"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewActor()">
        <app-review-filter toolbarActions [(value)]="reviewFilter" />
      </app-data-table>
    </app-list-page>

    <ng-template #kindCell let-a>{{ kindLabel(a) }}</ng-template>
    <ng-template #reviewCell let-a><app-review-cell [review]="a.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  `]
})
export class ActorListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('actors', { sort: 'name', filters: ['review'] });
  actors = signal<ActorDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Actor'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.actors().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: ActorDto }>;

  @ViewChild('kindCell', { static: true }) kindCell!: TemplateRef<{ $implicit: ActorDto }>;
  columns: DataTableColumn<ActorDto>[] = [];
  rowActions: RowAction<ActorDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: a => this.onRowSelect({ data: a }) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private actorService: ActorService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Actor', sortable: true, icon: ENTITY_ICONS['Actor'], description: a => a.text,
        link: a => this.linkTo(a) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'kind', header: 'Kind', sortable: true, cellTemplate: this.kindCell }, // #611
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
      { field: 'createdBy', header: 'Created by', sortable: true }
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        await this.permissionService.loadForProject(name);
        this.loadActors();
      }
    });
  }

  async loadActors(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.actors.set(await this.actorService.listActors(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load actors.');
    } finally {
      this.loading.set(false);
    }
  }

  onRowSelect(event: { data?: ActorDto | ActorDto[] }): void {
    const a = Array.isArray(event.data) ? event.data[0] : event.data;
    if (!a) return;
    this.list.open(this.linkTo(a), a.id);
  }

  kindLabel(actor: ActorDto): string {
    return ACTOR_KIND_LABELS[actor.kind ?? 'PERSON'];
  }

  onNewActor(): void {
    this.list.open(['/projects', this.projectName, 'actors', 'new']);
  }

  private linkTo(a: ActorDto): unknown[] {
    return ['/projects', this.projectName, 'actors', a.entityKey ?? a.id];
  }
}
