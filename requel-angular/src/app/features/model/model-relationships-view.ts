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
import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ModelRelationshipDto } from '../../models/model-relationship';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ModelItem, sameItem } from './model-items';
import { ModelWorkspace, focusOnArrival } from './model-workspace';

/** A relationship as the table filters and sorts it. */
interface RelationshipRow {
  id: number;
  name: string;
  from: string;
  to: string;
  technology: string;
  useCases: string;
  text: string;
  item: ModelItem;
  relationship: ModelRelationshipDto;
}

/**
 * #621: every relationship in the model (#583), to find by either end. An element's own relationships
 * come up with `at` in the URL; the selected one is marked in the list.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-relationships-view',
  standalone: true,
  imports: [RouterLink, ButtonModule, AppDataTableComponent, ReviewCellComponent],
  template: `
    <app-data-table [list]="model.list" [noun]="['relationship', 'relationships']" [value]="rows()" [columns]="columns()"
                    [totalRows]="model.relationships().length" [loading]="model.relationshipsState() === 'loading'"
                    [loadError]="model.relationshipsState() === 'failed' ? 'Failed to load the relationships.' : null"
                    [globalFilterFields]="['name', 'technology', 'useCases', 'text']" [rows]="maxRows" [rowClickable]="false"
                    [currentRow]="model.selected()?.relationship?.id ?? null" testid="model-relationships"
                    rowTestid="model-relationship-row" emptyIcon="pi-share-alt" emptyTitle="No relationships yet"
                    emptyMessage="A relationship says one end uses or talks to another, and which use cases that realizes."
                    emptyActionLabel="New relationship" [showEmptyAction]="model.canEditRelationships()"
                    (emptyAction)="model.newRelationship()" (retry)="model.load()">
      <ng-container toolbarActions>
        @if (at(); as end) {
          <span class="at" data-testid="model-relationships-at">At {{ end.ref.name }}
            <p-button icon="pi pi-times" severity="secondary" size="small" [text]="true" [rounded]="true"
                      ariaLabel="Show every relationship" (onClick)="model.list.set({ at: null })"
                      data-testid="model-relationships-at-clear" /></span>
        }
      </ng-container>
      <ng-template #rowActions let-row>
        @if (model.viewOf(row.item); as view) {
          <a class="show" [routerLink]="[]" [queryParams]="model.params({ tab: 'diagram', item: row.item, view })"
             (click)="model.follow($event, 'diagram')"
             [attr.aria-label]="'Show ' + row.name + ' in the diagram'" title="Show in diagram" data-testid="model-show-in-diagram">
            <i class="pi pi-eye" aria-hidden="true"></i></a>
        }
      </ng-template>
    </app-data-table>
    <ng-template #status let-row><app-review-cell [review]="row.relationship.review" /></ng-template>
  `,
  styles: [`
    :host { display: block; }
    .at { display: inline-flex; align-items: center; gap: var(--rq-space-1); padding-left: var(--rq-space-3); border-radius: 999px;
      background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg); font-weight: var(--rq-font-weight-semibold); }
    .show { display: inline-flex; align-items: center; justify-content: center; min-width: var(--rq-target-comfortable);
      min-height: var(--rq-target-comfortable); border-radius: var(--rq-radius-md); color: var(--p-primary-color); text-decoration: none; }
    .show:hover { background: var(--rq-tint-bg); }
  `],
})
export class ModelRelationshipsViewComponent {
  protected readonly model = inject(ModelWorkspace);
  /** All on one page, as the model's relationships always were, so the selected one is always there. */
  protected readonly maxRows = 100_000;
  private readonly status = viewChild<TemplateRef<{ $implicit: RelationshipRow }>>('status');

  /** The element or actor whose relationships are shown, or none for all of them. */
  readonly at = computed(() => this.model.index().named(this.model.list.param('at')) ?? null);
  readonly rows = computed<RelationshipRow[]>(() => {
    const at = this.at()?.ref;
    return this.model.index().items.flatMap(item => {
      const r = item.relationship;
      if (!r || (at && !sameItem(r.from, at) && !sameItem(r.to, at))) return [];
      return [{ id: r.id, name: item.ref.name, from: r.from.name, to: r.to.name, technology: r.technology ?? '',
        useCases: (r.useCases ?? []).map(u => u.name).join(', '), text: r.text ?? '', item, relationship: r }];
    });
  });
  readonly columns = computed<DataTableColumn<RelationshipRow>[]>(() => [
    { field: 'name', header: 'Relationship', sortable: true, icon: 'pi pi-share-alt',
      link: row => this.model.editorRoute(row.item), description: row => row.text },
    { field: 'technology', header: 'Technology', sortable: true },
    { field: 'useCases', header: 'Use cases', sortable: true },
    { field: 'status', header: 'Status', cellTemplate: this.status() },
  ]);

  constructor() {
    focusOnArrival('relationships', 'a[aria-current="true"], [data-testid="model-relationships-at-clear"] button');
  }
}
