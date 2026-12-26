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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ACTOR_KIND_ICONS, ACTOR_KIND_LABELS, ActorDto, actorUsage } from '../../models/actor';
import { ActorService } from '../../core/actor.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';

/** A row: the actor, with what the Used in column shows and sorts by. */
interface ActorRow extends ActorDto { usedIn: number; usage: string }

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actor-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule, RouterLink],
  template: `
    <app-list-page title="Actors" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New actor" icon="pi pi-plus" data-testid="actor-list-new" (onClick)="onNewActor()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['actor', 'actors']"
                      [value]="reviewFiltered()" [totalRows]="actors().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadActors()"
                      [globalFilterFields]="['name', 'text', 'createdBy', 'entityKey']"
                      testid="actor-list" (rowClick)="onRowSelect($event)"
                      emptyTitle="No actors yet"
                      emptyMessage="Add the actors that interact with this system."
                      emptyIcon="pi-user" emptyActionLabel="New actor"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewActor()">
        <app-review-filter toolbarActions [(value)]="reviewFilter" />
        <ng-template #rowActions let-a>
          <a class="rq-action-link open" [routerLink]="linkTo(a)" [state]="list.linkState()" (click)="list.remember(a.id)"
             [attr.aria-label]="'Open actor: ' + a.name" data-testid="actor-open">
            <span class="open-text">Open actor</span> <i class="pi pi-arrow-right" aria-hidden="true"></i>
          </a>
        </ng-template>
      </app-data-table>
    </app-list-page>

    <ng-template #usageCell let-a>
      <span class="usage" [class.unused]="!a.usedIn" data-testid="actor-usage">{{ a.usage || 'No use cases or stories' }}</span>
    </ng-template>
    <ng-template #reviewCell let-a><app-review-cell [review]="a.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    app-data-table { container-type: inline-size; }
    .usage { white-space: nowrap; }
    .unused { color: var(--p-text-muted-color); }
    .open { white-space: nowrap; }
    /* The arrow alone, once the words would be cut off. */
    @container (max-width: 64rem) {
      .open { justify-content: center; min-width: var(--rq-target-comfortable); min-height: var(--rq-target-comfortable); }
      .open-text { display: none; }
    }
  `]
})
export class ActorListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('actors', { sort: 'name', filters: ['review'] });
  private readonly loaded = signal<ActorDto[]>([]);
  readonly actors = computed<ActorRow[]>(() => this.loaded().map(a => {
    const [useCases, stories] = [a.useCaseCount ?? 0, a.storyCount ?? 0];
    return { ...a, usedIn: useCases + stories, usage: actorUsage(useCases, stories) };
  }));
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Actor'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.actors().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: ActorRow }>;
  @ViewChild('usageCell', { static: true }) usageCell!: TemplateRef<{ $implicit: ActorRow }>;
  columns: DataTableColumn<ActorRow>[] = [];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private actorService: ActorService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Actor', sortable: true, icon: a => ACTOR_KIND_ICONS[a.kind ?? 'PERSON'],
        tag: a => ACTOR_KIND_LABELS[a.kind ?? 'PERSON'], description: a => a.text, link: a => this.linkTo(a) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'usedIn', header: 'Used in', sortable: true, cellTemplate: this.usageCell }, // #630
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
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
      this.loaded.set(await this.actorService.listActors(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load actors.');
    } finally {
      this.loading.set(false);
    }
  }

  onRowSelect(a: ActorRow): void {
    this.list.open(this.linkTo(a), a.id);
  }

  onNewActor(): void {
    this.list.open(['/projects', this.projectName, 'actors', 'new']);
  }

  linkTo(a: ActorDto): unknown[] {
    return ['/projects', this.projectName, 'actors', a.entityKey ?? a.id];
  }
}
