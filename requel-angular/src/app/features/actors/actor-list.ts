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
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { SlicePipe } from '@angular/common';
import { ACTOR_KIND_LABELS, ActorDto } from '../../models/actor';
import { ActorService } from '../../core/actor.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actor-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule, SubmitErrorComponent, SlicePipe],
  template: `
    <app-list-page title="Actors" [fill]="true" [showSearch]="false">
      <app-submit-error [message]="errorMessage()" testid="actor-list-error" [retryable]="true" (retry)="loadActors()" />

      <app-data-table scrollHeight="flex" [value]="reviewFiltered()" [columns]="columns" [loading]="loading()"
                      [rowActions]="rowActions" searchPlaceholder="Search actors..."
                      [globalFilterFields]="['name', 'text', 'createdBy', 'entityKey']"
                      testid="actor-list" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No actors yet"
                      emptyMessage="Add the actors that interact with this system."
                      emptyIcon="pi-user" emptyActionLabel="New Actor"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewActor()">
        <div toolbarActions>
          <app-review-filter [(value)]="reviewFilter" />
          @if (canEdit()) {
            <p-button label="New Actor" icon="pi pi-plus" (onClick)="onNewActor()" />
          }
        </div>
      </app-data-table>
    </app-list-page>

    <ng-template #textCell let-a>
      <span class="text-preview">{{ a.text | slice:0:80 }}{{ (a.text?.length ?? 0) > 80 ? '...' : '' }}</span>
    </ng-template>
    <ng-template #kindCell let-a>{{ kindLabel(a) }}</ng-template>
    <ng-template #reviewCell let-a><app-review-cell [review]="a.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .text-preview { display: inline-block; max-width: 400px; overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
  `]
})
export class ActorListComponent implements OnInit {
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
  @ViewChild('textCell', { static: true }) textCell!: TemplateRef<{ $implicit: ActorDto }>;
  columns: DataTableColumn<ActorDto>[] = [];
  rowActions: RowAction<ActorDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: a => this.onRowSelect({ data: a }) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private actorService: ActorService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Name', sortable: true, link: a => ['/projects', this.projectName, 'actors', a.entityKey ?? a.id] },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'kind', header: 'Kind', sortable: true, cellTemplate: this.kindCell }, // #611
      { field: 'review', header: 'Status', cellTemplate: this.reviewCell }, // #501
      { field: 'text', header: 'Description', cellTemplate: this.textCell },
      { field: 'createdBy', header: 'Created By', sortable: true }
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
    this.router.navigate(['/projects', this.projectName, 'actors', a.entityKey ?? a.id]);
  }

  kindLabel(actor: ActorDto): string {
    return ACTOR_KIND_LABELS[actor.kind ?? 'PERSON'];
  }

  onNewActor(): void {
    this.router.navigate(['/projects', this.projectName, 'actors', 'new']);
  }
}
