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
import { StoryDto } from '../../models/story';
import { StoryService } from '../../core/story.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-story-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule, SubmitErrorComponent, SlicePipe],
  template: `
    <app-list-page title="Stories" [eyebrow]="projectContext()" [fill]="true" [showSearch]="false">
      <app-submit-error [message]="errorMessage()" testid="story-list-error" [retryable]="true" (retry)="loadStories()" />

      <app-data-table scrollHeight="flex" [value]="reviewFiltered()" [columns]="columns" [loading]="loading()"
                      [rowActions]="rowActions" searchPlaceholder="Search stories..."
                      [globalFilterFields]="['name', 'text', 'storyType', 'createdBy', 'entityKey']"
                      testid="story-list" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No stories yet"
                      emptyMessage="Capture the user stories this project needs to deliver."
                      emptyIcon="pi-book" emptyActionLabel="New Story"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewStory()">
        <div toolbarActions>
          <app-review-filter [(value)]="reviewFilter" />
          @if (canEdit()) {
            <p-button label="New Story" icon="pi pi-plus" (onClick)="onNewStory()" />
          }
        </div>
      </app-data-table>
    </app-list-page>

    <ng-template #textCell let-s>
      <span class="text-preview">{{ s.text | slice:0:80 }}{{ s.text?.length > 80 ? '...' : '' }}</span>
    </ng-template>
    <ng-template #reviewCell let-s><app-review-cell [review]="s.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .text-preview { display: inline-block; max-width: 400px; overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
  `]
})
export class StoryListComponent implements OnInit {
  stories = signal<StoryDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Story'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.stories().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: StoryDto }>;
  /** Project-name context shown as the page eyebrow (issue #127). */
  projectContext = signal('');

  @ViewChild('textCell', { static: true }) textCell!: TemplateRef<{ $implicit: StoryDto }>;
  columns: DataTableColumn<StoryDto>[] = [];
  rowActions: RowAction<StoryDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: s => this.onRowSelect({ data: s }) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private storyService: StoryService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Name', sortable: true, link: s => ['/projects', this.projectName, 'stories', s.entityKey ?? s.id] },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'review', header: 'Status', cellTemplate: this.reviewCell }, // #501
      { field: 'storyType', header: 'Type', sortable: true },
      { field: 'text', header: 'Text', cellTemplate: this.textCell },
      { field: 'createdBy', header: 'Created By', sortable: true }
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        this.projectContext.set(name);
        await this.permissionService.loadForProject(name);
        this.loadStories();
      }
    });
  }

  async loadStories(): Promise<void> {
    this.loading.set(true);
    try {
      this.stories.set(await this.storyService.listStories(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load stories.');
    } finally {
      this.loading.set(false);
    }
  }

  onRowSelect(event: { data?: StoryDto | StoryDto[] }): void {
    const s = Array.isArray(event.data) ? event.data[0] : event.data;
    if (!s) return;
    this.router.navigate(['/projects', this.projectName, 'stories', s.entityKey ?? s.id]);
  }

  onNewStory(): void {
    this.router.navigate(['/projects', this.projectName, 'stories', 'new']);
  }
}
