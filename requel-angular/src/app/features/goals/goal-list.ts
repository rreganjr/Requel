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
import { Component, OnInit, TemplateRef, ViewChild, computed, signal, ChangeDetectionStrategy, inject, DestroyRef, effect, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { GoalDto } from '../../models/goal';
import { TagDto, tagLabel } from '../../models/tag';
import { GoalService } from '../../core/goal.service';
import { TagService } from '../../core/tag.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppChipComponent } from '../../shared/app-chip';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { DiagramComponent } from '../../shared/app-diagram';
import { ListViewOption, ListViewToggleComponent } from '../../shared/list-view-toggle';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto } from '../../models/diagram';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule, SelectModule, FormsModule, AppChipComponent,
            ListViewToggleComponent, DiagramComponent],
  template: `
    <app-list-page title="Goals" layout="open" [fill]="true" [showSearch]="false">
      <app-list-view-toggle actions [options]="viewOptions" [(value)]="view"
                            ariaLabel="Show goals as" testid="goal-list-view" />
      @if (canEdit()) {
        <p-button actions label="New goal" icon="pi pi-plus" data-testid="goal-list-new" (onClick)="onNewGoal()" />
      }

      @if (view() === 'graph') {
        <!-- #577: every goal and its relations; a refining goal sits beneath the goal it refines. -->
        <div class="rq-panel goal-list-graph">
          <app-diagram [text]="graph()?.text ?? null" [title]="graph()?.title ?? 'Goal graph'"
                       [loading]="graphLoading()" [error]="graphError()"
                       downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                       testid="goal-list-graph" />
        </div>
      } @else {
      <app-data-table scrollHeight="flex" [list]="list" [noun]="['goal', 'goals']"
                      [value]="reviewFiltered()" [totalRows]="goals().length" [columns]="columns"
                      [loading]="loading() || waitingForTags()"
                      [loadError]="errorMessage()" (retry)="loadGoals()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'text', 'createdBy', 'entityKey']" testid="goal-list"
                      (rowClick)="openGoal($event)"
                      emptyTitle="No goals yet" emptyMessage="Capture the objectives this project needs to meet."
                      emptyIcon="pi-flag" emptyActionLabel="New goal" [showEmptyAction]="canEdit()"
                      (emptyAction)="onNewGoal()">
        <div toolbarActions class="goal-toolbar-actions">
          <app-review-filter [(value)]="reviewFilter" />
          <p-select [options]="tagFilterOptions()" [ngModel]="selectedTagId()"
                    (ngModelChange)="chooseTag($event)"
                    optionLabel="label" optionValue="value" placeholder="All tags" ariaLabel="Filter by tag"
                    data-testid="goal-tag-filter" [showClear]="true" class="tag-filter" />
        </div>
      </app-data-table>
      }
    </app-list-page>

    <ng-template #tagsCell let-g>
      <span class="chips" data-testid="goal-row-tags">
        @for (t of tagsForGoal(g.id); track t.id) {
          <app-chip [label]="label(t)" [tone]="'primary'" [attr.data-tag]="label(t)" />
        }
      </span>
    </ng-template>
    <ng-template #reviewCell let-g><app-review-cell [review]="g.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .goal-toolbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .tag-filter { min-width: 10rem; }
    .chips { display: inline-flex; flex-wrap: wrap; gap: 0.3rem; }
    .goal-list-graph { flex: 1 1 auto; min-height: 0; padding: var(--rq-space-4); overflow: auto; }
  `]
})
export class GoalListComponent implements OnInit {
  /** #632: the filter text, tag, sort and page, kept in the URL. */
  readonly list = listState('goals', { sort: 'name', filters: ['review', 'tag'] });
  goals = signal<GoalDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Goal'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.displayedGoals().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: GoalDto }>;
  /** goalId -> tags assigned to it (built from the project's tags). */
  tagsByGoal = signal<Map<number, TagDto[]>>(new Map());
  /** Options for the tag filter dropdown. */
  tagFilterOptions = signal<{ label: string; value: number | null }[]>([]);
  selectedTagId = computed(() => Number(this.list.param('tag')) || null);
  private readonly tagsLoaded = signal(false);
  /** A tag from the URL can't be matched until the goals' tags are here. */
  waitingForTags = computed(() => this.selectedTagId() != null && !this.tagsLoaded());

  /** Goals narrowed to the selected tag filter (or all when none selected). */
  displayedGoals = computed(() => {
    const tagId = this.selectedTagId();
    if (tagId == null) {
      return this.goals();
    }
    const byGoal = this.tagsByGoal();
    return this.goals().filter(g => (byGoal.get(g.id) ?? []).some(t => t.id === tagId));
  });

  /** Custom cell renderers (static — declared at the top level of the view). */
  @ViewChild('tagsCell', { static: true }) tagsCell!: TemplateRef<{ $implicit: GoalDto }>;

  /** #577: table or graph, kept in the `view` query parameter by the toggle. */
  readonly view = signal('table');
  readonly viewOptions: ListViewOption[] = [
    { label: 'Table', value: 'table', icon: 'pi pi-table' },
    { label: 'Graph', value: 'graph', icon: 'pi pi-sitemap' },
  ];
  readonly graph = signal<DiagramDto | null>(null);
  readonly graphLoading = signal(false);
  readonly graphError = signal<string | null>(null);
  private readonly diagramService = inject(DiagramService);
  /** The project the graph was loaded for, so a project switch refetches it. */
  private graphProject: string | null = null;

  /** Data-table column config, wired to the cell templates in ngOnInit. */
  columns: DataTableColumn<GoalDto>[] = [];

  /**
   * Row `⋯` menu. Goals expose only Open from the list (edit/delete live in the
   * editor), so we replace the default menu with a single Open action; whole-row
   * click opens too.
   */
  rowActions: RowAction<GoalDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: g => this.openGoal(g) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private goalService: GoalService,
    private tagService: TagService,
    private permissionService: PermissionService
  ) {
    // #577: the graph is fetched the first time the Graph view is shown for a project.
    effect(() => {
      if (this.view() === 'graph') untracked(() => this.loadGraphIfNeeded());
    });
  }

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Goal', sortable: true, icon: ENTITY_ICONS['Goal'], description: g => g.text,
        link: g => this.linkTo(g) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'tags', header: 'Tags', cellTemplate: this.tagsCell },
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
      { field: 'createdBy', header: 'Created by', sortable: true }
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        if (this.view() === 'graph') this.loadGraphIfNeeded();
        await this.permissionService.loadForProject(name);
        await this.loadGoals();
        await this.loadTags();
      }
    });
  }

  private loadGraphIfNeeded(): void {
    if (this.projectName && this.graphProject !== this.projectName && !this.graphLoading()) {
      void this.loadGraph();
    }
  }

  async loadGraph(): Promise<void> {
    const project = this.projectName;
    this.graphProject = project;
    this.graph.set(null);
    this.graphLoading.set(true);
    this.graphError.set(null);
    try {
      const dto = await this.diagramService.goalGraph(project);
      if (project === this.projectName) this.graph.set(dto);
    } catch (e) {
      if (project === this.projectName) this.graphError.set(DiagramService.errorMessage(e));
    } finally {
      this.graphLoading.set(false);
    }
  }

  async downloadPlantUml(): Promise<void> {
    try {
      const dto = await this.diagramService.goalGraph(this.projectName, 'plantuml');
      this.diagramService.download(dto, `${this.projectName}-goals`);
    } catch (e) {
      this.graphError.set(DiagramService.errorMessage(e));
    }
  }

  async loadGoals(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.goals.set(await this.goalService.listGoals(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load goals.');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Build the goalId -> tags map and the filter options from the project's tags. One request
   * per tag definition (entities-with-tag), independent of the number of goals.
   */
  async loadTags(): Promise<void> {
    try {
      const projectTags = await this.tagService.getTagsForProject(this.projectName);
      this.tagFilterOptions.set([
        ...projectTags.map(t => ({ label: tagLabel(t), value: t.id as number | null })),
      ]);
      const map = new Map<number, TagDto[]>();
      await Promise.all(projectTags.map(async tag => {
        const refs = await this.tagService.getEntitiesWithTag(tag.id);
        for (const ref of refs) {
          if (ref.entityType === 'Goal') {
            const list = map.get(ref.entityId) ?? [];
            list.push(tag);
            map.set(ref.entityId, list);
          }
        }
      }));
      this.tagsByGoal.set(map);
    } catch {
      // Tags are supplemental — leave the map empty on failure.
    } finally {
      this.tagsLoaded.set(true);
    }
  }

  tagsForGoal(goalId: number): TagDto[] {
    return this.tagsByGoal().get(goalId) ?? [];
  }

  label(tag: TagDto): string {
    return tagLabel(tag);
  }

  openGoal(g: GoalDto): void {
    this.list.open(this.linkTo(g), g.id);
  }

  chooseTag(tagId: number | null): void {
    this.list.set({ tag: tagId ? String(tagId) : null });
  }

  private linkTo(g: GoalDto): unknown[] {
    return ['/projects', this.projectName, 'goals', g.entityKey ?? g.id];
  }

  onNewGoal(): void {
    this.list.open(['/projects', this.projectName, 'goals', 'new']);
  }
}
