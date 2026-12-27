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
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ContentChild, ElementRef, EventEmitter, Injector, Input, Output, TemplateRef,
  ViewChild, afterNextRender, computed, effect, inject, signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { Menu, MenuModule } from '@openng/optimus-ui/menu';
import { PaginatorModule } from '@openng/optimus-ui/paginator';
import { Table, TableModule } from '@openng/optimus-ui/table';
import { AppTagComponent } from './app-tag';
import { EmptyStateComponent } from './empty-state';
import { ErrorStateComponent } from './error-state';
import { ListNoMatchComponent } from './list-no-match';
import { ListSort, ListState } from './list-state';
import { LoadingStateComponent } from './loading-state';

/**
 * Column descriptor for {@link AppDataTableComponent}. A column renders
 * `row[field]` as text by default; supply a {@link cellTemplate} for custom
 * content (tag chips, truncated previews, an `app-tag` status). Mark
 * {@link sortable} to add an Optimus UI sortable header.
 */
export interface DataTableColumn<T = unknown> {
  /** Property path on the row used for the value, sorting, and global filter. */
  field: string;
  /** Column header text. */
  header: string;
  /** Adds a sortable header when true. */
  sortable?: boolean;
  /** Custom cell renderer; receives the row as `$implicit`. */
  cellTemplate?: TemplateRef<{ $implicit: T }>;
  /** Optional class applied to the `<td>` (e.g. a width/truncation helper). */
  class?: string;
  /**
   * When present and it returns a non-null commands array, the default cell
   * renders `<a [routerLink]="link(row)">value</a>` (a real, right/middle-click
   * -able link); when it returns null/undefined it falls back to plain text.
   */
  link?: (row: T) => unknown[] | null | undefined;
  /** Navigation state the link carries. A `[list]` table's links carry the list's address instead. */
  linkState?: Record<string, unknown>;
  /** #632: an icon beside the value and a line beneath it, for the column that names the item. #631: or an icon for each row. */
  icon?: string | ((row: T) => string);
  description?: (row: T) => string | null | undefined;
  /** #633: a fact about the item under its description, with a link, such as an alternate name's preferred term. */
  related?: (row: T) => { label: string; text: string; link: unknown[] } | null | undefined;
  /** #630: a word about what the item is, as a tag beside its name, such as an actor's kind. */
  tag?: (row: T) => string | null | undefined;
  /** #635: keeps the header for assistive tech only, for a column that shows what it is, as a button does. */
  headerHidden?: boolean;
  /** #635: the rows always come in this column's order, which its header shows; it can't be changed. */
  ordered?: 'ascending' | 'descending';
}

/**
 * Declarative row action for the `⋯` menu. Passing a `rowActions` array
 * **replaces** the default Open/Edit/Delete set (replace, never merge — a page
 * either takes the default or fully owns its actions). For a fully custom menu,
 * project a `<ng-template #rowActions let-row>` instead.
 */
export interface RowAction<T = unknown> {
  label: string;
  icon?: string;
  command: (row: T) => void;
  /** When present and false for a row, the item is omitted for that row. */
  visible?: (row: T) => boolean;
  /** When present and true for a row, the item renders disabled. */
  disabled?: (row: T) => boolean;
}

/**
 * Shared data-table pattern (issue #157, N4). A standalone wrapper over Optimus UI
 * `Table` so list surfaces share one toolbar/sort/paginate/row-action shape and
 * can be reused outside the list-page shell (dialogs, editor sub-panels).
 *
 * Search ownership: the table owns its search box (issue #157). On a full list
 * page, host it inside `app-list-page` with `[showSearch]="false"` so there is a
 * single search input driving the table's global filter.
 *
 * Row actions (a11y #136/#137): the trailing `⋯` opens an Optimus UI popup menu of
 * real, labelled buttons. Precedence is projected template > `rowActions` input
 * > built-in Open/Edit/Delete. Whole-row click also emits `rowClick` as a
 * convenience affordance; the menu is the keyboard-accessible path.
 *
 * States (#131): empty rows fall through to `app-empty-state` (configurable via
 * the `empty*` inputs) unless an `[empty]` template is projected.
 *
 * Project lists (#632): `[list]` gives the table the list's URL state and the layout the project
 * lists share: one "Filter goals" box on the left with the page's own filters beside it, the rows in
 * a panel with the count under them, and separate empty, no-match and load-error states. The table
 * then filters, sorts and pages by that state instead of its own. Without `[list]` nothing changes.
 * A list can also put its rows under headings with `[rowGroup]`, a panel between the filters and the
 * rows in the `[filterPanel]` slot, and a line below the rows in the `[tableNote]` slot (#635).
 *
 * A row that opens in place (#622): project a `<ng-template #rowExpansion let-row>` and give the open
 * row, one of `value`'s own objects, as `[expandedRow]`. Its content shows in a row of its own under
 * that one, across every column. The page owns the button that opens it and which row is open; opening
 * and closing leave the ticked rows alone. Without the template nothing changes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-data-table',
  standalone: true,
  host: { '[class.dt-fill]': '!!scrollHeight', '[class.dt-list]': '!!list', '[class.dt-expandable]': '!!expansionTemplate' },
  imports: [
    TableModule, MenuModule, ButtonModule, InputText, IconField, InputIcon, FormsModule, PaginatorModule,
    NgTemplateOutlet, RouterLink, AppTagComponent, EmptyStateComponent, ErrorStateComponent, ListNoMatchComponent, LoadingStateComponent
  ],
  template: `
    @if (list; as state) {
      <div class="dt-filters">
        <p-iconfield class="dt-filter">
          <p-inputicon styleClass="pi pi-search" />
          <input #filterBox pInputText type="text" [value]="state.query()" [placeholder]="filterLabel"
                 [attr.aria-label]="filterLabel" autocomplete="off" data-testid="data-table-search"
                 (input)="state.setQuery($any($event.target).value)" />
          @if (state.query()) {
            <button type="button" class="dt-filter-clear" aria-label="Clear the filter"
                    data-testid="list-filter-clear" (click)="clearQuery()">
              <i class="pi pi-times" aria-hidden="true"></i>
            </button>
          }
        </p-iconfield>
        <ng-container [ngTemplateOutlet]="controls" />
      </div>
      <ng-content select="[filterPanel]" />
    } @else if (showToolbar) {
      <div class="dt-toolbar">
        @if (title) { <h2 class="rq-section-title dt-title">{{ title }}</h2> }
        <div class="dt-toolbar-right">
          <p-iconfield>
            <p-inputicon styleClass="pi pi-search" />
            <input pInputText type="text" [(ngModel)]="searchText"
                   [placeholder]="searchPlaceholder"
                   [attr.aria-label]="searchAriaLabel || searchPlaceholder"
                   data-testid="data-table-search"
                   (input)="onSearch($any($event.target).value)" />
          </p-iconfield>
          <ng-container [ngTemplateOutlet]="controls" />
        </div>
      </div>
    }
    <!-- One slot, so it can only be projected in one place. -->
    <ng-template #controls><ng-content select="[toolbarActions]" /></ng-template>

    @if (list && loadError) {
      <app-error-state [message]="loadError" [testid]="testid + '-error'" (retry)="retry.emit()" />
    } @else if (list && !loading && matches().length === 0) {
      <div class="rq-panel">
        @if (total() > 0) {
          <app-list-no-match [query]="list.query()" [noun]="noun" [projectName]="list.projectName()" [from]="list.url()"
                             [filtered]="list.filtered()" [testid]="testid + '-no-match'"
                             (clearText)="clearQuery()" (clearFilters)="clearFilters()" />
        } @else {
          <ng-container [ngTemplateOutlet]="emptyState" />
        }
      </div>
    } @else if (list && loading && value.length === 0) {
      <div class="rq-panel dt-loading"><app-loading-state [label]="'Loading ' + noun[1] + '…'" /></div>
    } @else {
    <div class="dt-body" [class.rq-panel]="!!list">
    <p-table #dt [value]="list ? pageRows() : value" [loading]="loading" [rowHover]="true"
             [paginator]="!list && paginator && value.length > rows" [rows]="rows"
             [customSort]="!!list" (onSort)="onSort()"
             [scrollable]="!!scrollHeight" [scrollHeight]="scrollHeight || undefined"
             [dataKey]="dataKey" [sortField]="list ? sort()?.field : sortField"
             [sortOrder]="list ? sort()?.order ?? 1 : sortOrder"
             [selectionMode]="null"
             [(selection)]="selection" (selectionChange)="onSelectionChange($event)"
             [selectionPageOnly]="selectionPageOnly" [expandedRowKeys]="expandedKeys()"
             [globalFilterFields]="filterFields"
             [showCurrentPageReport]="false"
             [paginatorPosition]="'bottom'"
             styleClass="rq-data-table">
      <ng-template #header>
        <tr>
          @if (selectable) {
            <th class="dt-select-col"><p-tableHeaderCheckbox [ariaLabel]="selectAllLabel" /></th>
          }
          @for (col of columns; track col.field) {
            @if (col.sortable) {
              <th [pSortableColumn]="col.field" [class]="col.class ?? ''">
                {{ col.header }} <p-sortIcon [field]="col.field" />
              </th>
            } @else {
              <th [class]="col.class ?? ''" [attr.aria-sort]="col.ordered">
                <span [class.rq-visually-hidden]="col.headerHidden">{{ col.header }}</span>
                @if (col.ordered; as order) {
                  <i class="dt-ordered pi" [class.pi-arrow-down]="order === 'descending'"
                     [class.pi-arrow-up]="order === 'ascending'" aria-hidden="true"></i>
                }
              </th>
            }
          }
          @if (hasRowActions) {
            <th class="dt-actions-col"><span class="rq-visually-hidden">Actions</span></th>
          }
        </tr>
      </ng-template>

      <ng-template #body let-row let-index="rowIndex">
        @if (headings()[index]; as heading) {
          <tr class="dt-group" [attr.data-testid]="testid + '-group'">
            <td [attr.colspan]="totalColumns"><h2 class="dt-group-heading">{{ heading }}</h2></td>
          </tr>
        }
        <tr class="dt-row" [class]="rowClass?.(row) ?? ''" [class.dt-row--clickable]="rowClickable"
            [class.dt-row--expanded]="!!expansionTemplate && row === expandedRow"
            [class.dt-row--selected]="!!expansionTemplate && isSelected(row)"
            [attr.data-testid]="rowTestid" (click)="rowClickable && rowClick.emit(row)">
          @if (selectable) {
            <td class="dt-select-col" (click)="$event.stopPropagation()">
              <p-tableCheckbox [value]="row" [ariaLabel]="selectRowLabel(row)" />
            </td>
          }
          @for (col of columns; track col.field) {
            <td [class]="col.class ?? ''" [class.dt-key]="col.field === 'entityKey'">
              @if (col.cellTemplate) {
                <ng-container [ngTemplateOutlet]="col.cellTemplate"
                              [ngTemplateOutletContext]="{ $implicit: row }" />
              } @else if (col.icon) {
                <div class="dt-item">
                  <span class="rq-icon-tile" aria-hidden="true"><i [class]="iconOf(row, col)"></i></span>
                  <div class="dt-item-text">
                    @if (col.link && col.link(row); as link) {
                      <a class="rq-item-link" [routerLink]="link" [state]="list ? list.linkState() : col.linkState"
                         [attr.aria-current]="currentRow != null && rowKey(row) === currentRow ? 'true' : null"
                         [attr.data-row]="rowKey(row)" (click)="$event.stopPropagation(); list?.remember(rowKey(row))">{{
                           getValue(row, col.field) }}</a>
                    } @else {
                      <span class="dt-item-name">{{ getValue(row, col.field) }}</span>
                    }
                    @if (col.tag?.(row); as tag) {
                      <app-tag class="dt-item-tag" tone="neutral" [label]="tag" />
                    }
                    @if (describe(row, col); as description) {
                      <p class="dt-item-description">{{ description }}</p>
                    }
                    @if (col.related?.(row); as related) {
                      <p class="dt-item-related">{{ related.label }}
                        <a [routerLink]="related.link" [state]="list ? list.linkState() : col.linkState"
                           [attr.data-testid]="testid + '-related'" (click)="$event.stopPropagation(); list?.remember(rowKey(row))">{{
                             related.text }} <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
                      </p>
                    }
                  </div>
                </div>
              } @else if (col.link && col.link(row); as link) {
                <a class="dt-link" [routerLink]="link" [state]="col.linkState"
                   (click)="$event.stopPropagation()">{{ getValue(row, col.field) }}</a>
              } @else {
                {{ getValue(row, col.field) }}
              }
            </td>
          }
          @if (hasRowActions) {
            <td class="dt-actions-col" (click)="$event.stopPropagation()">
              @if (rowActionsTemplate) {
                <ng-container [ngTemplateOutlet]="rowActionsTemplate"
                              [ngTemplateOutletContext]="{ $implicit: row }" />
              } @else {
                <p-button [icon]="list ? 'pi pi-ellipsis-h' : 'pi pi-ellipsis-v'" [text]="true" [rounded]="true"
                          severity="secondary" size="small"
                          [ariaLabel]="actionsLabel(row)"
                          data-testid="data-table-row-actions"
                          (onClick)="openRowMenu(row, $event, rowMenu)" />
              }
            </td>
          }
        </tr>
      </ng-template>

      @if (expansionTemplate; as expansion) {
        <ng-template #expandedrow let-row>
          <!-- Two rows can share a dataKey (an issue on two items), so it is this row and no other. -->
          @if (row === expandedRow) {
            <tr class="dt-expansion" [attr.data-testid]="testid + '-expansion'">
              <td [attr.colspan]="totalColumns">
                <div class="dt-expansion-body">
                  <ng-container [ngTemplateOutlet]="expansion" [ngTemplateOutletContext]="{ $implicit: row }" />
                </div>
              </td>
            </tr>
          }
        </ng-template>
      }

      <ng-template #emptymessage>
        <tr>
          <td [attr.colspan]="totalColumns"><ng-container [ngTemplateOutlet]="emptyState" /></td>
        </tr>
      </ng-template>
    </p-table>
    @if (list; as state) {
      <div class="dt-footer">
        <span role="status" [attr.data-testid]="testid + '-count'">{{ countText() }}</span>
        @if (matches().length > rows) {
          <p-paginator [first]="(page() - 1) * rows" [rows]="rows" [totalRecords]="matches().length"
                       (onPageChange)="goToPage(($event.page ?? 0) + 1)" />
        }
      </div>
    }
    </div>
    }
    @if (list) { <ng-content select="[tableNote]" /> }

    <ng-template #emptyState>
      @if (emptyTemplate) {
        <ng-container [ngTemplateOutlet]="emptyTemplate" />
      } @else {
        <app-empty-state [title]="emptyTitle" [message]="emptyMessage"
                         [icon]="emptyIcon" [actionLabel]="emptyActionLabel"
                         [actionIcon]="emptyActionIcon" [showAction]="showEmptyAction"
                         [testid]="testid + '-empty'" (action)="emptyAction.emit()" />
      }
    </ng-template>

    <p-menu #rowMenu [popup]="true" [model]="menuModel" appendTo="body" />
  `,
  styles: [`
    :host { display: block; }
    .dt-toolbar {
      display: flex; justify-content: space-between; align-items: center;
      gap: var(--rq-space-4); margin-bottom: var(--rq-space-4); flex-wrap: wrap;
    }
    .dt-title { margin: 0; }
    .dt-toolbar-right { display: flex; align-items: center; gap: var(--rq-space-2); }
    .dt-row--clickable { cursor: pointer; }
    .dt-row:has(.rq-item-link[aria-current]) > td { background: var(--rq-tint-bg); }
    .dt-row:has(.rq-item-link[aria-current]) > td:first-child { box-shadow: inset 3px 0 0 var(--p-primary-color); }
    .dt-link { color: var(--p-primary-color); text-decoration: underline; cursor: pointer; }
    .dt-link:hover { opacity: 0.8; }
    .dt-link:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; border-radius: var(--rq-radius-sm, 3px); }
    .dt-select-col { width: 3rem; text-align: center; }
    .dt-actions-col { width: 3rem; text-align: right; }
    /* Fill mode (#221): host + Optimus UI table flex to fill the bounded-height
       parent so scrollHeight="flex" scrolls the body between header/paginator. */
    :host.dt-fill { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
    :host.dt-fill ::ng-deep .p-datatable { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
    :host.dt-fill ::ng-deep .p-datatable-table-container { flex: 1 1 auto; min-height: 0; }
    /* Outside a project list the wrapper isn't a box, so the fill chain above is unbroken. */
    .dt-body { display: contents; }
    /* #632: a project list. The panel is as tall as its rows, and scrolls them once the page is full. */
    :host.dt-list { min-height: 22rem; }
    :host.dt-list .dt-body { display: flex; flex-direction: column; flex: 0 1 auto; min-height: 0; }
    .dt-key { white-space: nowrap; }
    :host.dt-list ::ng-deep .p-datatable, :host.dt-list ::ng-deep .p-datatable-table-container { flex: 0 1 auto; }
    :host.dt-list ::ng-deep .p-datatable-thead > tr > th { background: var(--rq-tint-bg); white-space: nowrap; }
    :host.dt-list ::ng-deep .p-datatable-tbody > tr:last-child > td { border-bottom: 0; }
    .dt-filters { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: var(--rq-space-3); margin-bottom: var(--rq-space-4); }
    .dt-filter { position: relative; flex: 0 1 23rem; min-width: 14rem; }
    .dt-filter input { width: 100%; padding-right: 2.5rem; }
    .dt-filter-clear { position: absolute; top: 0; right: 0; display: grid; place-items: center; width: 2.5rem;
      height: 100%; border: 0; background: none; color: var(--p-text-secondary-color); cursor: pointer; }
    .dt-item { display: flex; align-items: center; gap: var(--rq-space-3); min-width: 14rem; }
    .dt-item-text { min-width: 0; }
    .dt-item-name { font-weight: var(--rq-font-weight-semibold); }
    :is(.rq-item-link, .dt-item-name):has(+ .dt-item-tag) { margin-right: var(--rq-space-2); }
    .dt-item-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
      max-width: 60ch; margin: 2px 0 0; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .dt-item-related { margin: 2px 0 0; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .dt-item-related a { margin-left: var(--rq-space-1); color: var(--p-primary-color); font-weight: var(--rq-font-weight-semibold);
      text-decoration: none; }
    .dt-item-related a:hover { text-decoration: underline; }
    .dt-item-related .pi { font-size: 0.75em; }
    .dt-loading { padding: var(--rq-space-4); }
    .dt-ordered { margin-left: var(--rq-space-1); font-size: 0.75em; }
    :host ::ng-deep .p-datatable-tbody > tr.dt-group, :host ::ng-deep .p-datatable-tbody > tr.dt-group:hover {
      background: color-mix(in srgb, var(--p-primary-color) 3%, var(--rq-card-bg)); }
    .dt-group-heading { margin: 0; font-size: var(--rq-text-body-size); font-weight: var(--rq-font-weight-semibold);
      line-height: var(--rq-text-body-line); color: var(--p-text-secondary-color); }
    .dt-footer { display: flex; flex-wrap: wrap; flex: none; align-items: center; justify-content: space-between;
      gap: var(--rq-space-2); min-height: 2.75rem; padding: 0 var(--rq-space-4);
      border-top: 1px solid var(--rq-card-border); color: var(--p-text-secondary-color); }
    /* #622: a table whose rows open in place. */
    :host.dt-expandable .dt-body { container-type: inline-size; }
    /* The tint links stay readable on; the bar down the side tells the open row from a ticked one. */
    :host.dt-expandable .dt-row--selected > td, :host.dt-expandable .dt-row--expanded > td { background: var(--rq-tint-bg); }
    :host.dt-expandable .dt-row--expanded > td:first-child, .dt-expansion > td { box-shadow: inset 3px 0 0 var(--p-primary-color); }
    :host.dt-expandable ::ng-deep .p-datatable-tbody > tr.dt-expansion { background: var(--rq-tint-bg); }
    /* Scrolled to, the open row stops below the header that stays in view. */
    :host.dt-expandable .dt-row--expanded { scroll-margin-top: 3rem; }
    /* As wide as what shows of the table, and staying there while a narrow window scrolls the columns. */
    .dt-expansion-body { position: sticky; left: 0; box-sizing: border-box; width: calc(100cqw - 2 * var(--rq-space-4)); }
    @container (min-width: 48rem) {
      :host.dt-expandable .dt-select-col + th, :host.dt-expandable .dt-select-col + td { padding-left: 0; }
      .dt-expansion-body { padding-left: 2.2rem; }
    }
    /* The button that opens a row stays in view while the other columns scroll under it. */
    @container (max-width: 47.99rem) {
      :host.dt-expandable .dt-actions-col { position: sticky; right: 0; z-index: 1; }
      :host.dt-expandable .dt-row:not(.dt-row--expanded, .dt-row--selected) > .dt-actions-col { background: inherit; }
    }
  `]
})
export class AppDataTableComponent<T = Record<string, unknown>> {
  // Kept in signals behind their inputs, for the rows a project list works out from them (#632).
  private readonly valueInput = signal<T[]>([]);
  private readonly columnsInput = signal<DataTableColumn<T>[]>([]);
  private readonly loadingInput = signal(false);
  private readonly rowsInput = signal(20);
  private readonly totalInput = signal<number | null>(null);
  private readonly filterFieldsInput = signal<string[] | undefined>(undefined);
  private readonly listInput = signal<ListState | null>(null);
  private readonly rowGroupInput = signal<((row: T) => string) | null>(null);
  private readonly expandedInput = signal<T | null>(null);

  /** Rows to render (loaded client-side; search/sort/paginate are client-side). */
  @Input() set value(rows: T[]) { this.valueInput.set(rows); }
  get value(): T[] { return this.valueInput(); }
  /** Column configuration. */
  @Input() set columns(columns: DataTableColumn<T>[]) { this.columnsInput.set(columns); }
  get columns(): DataTableColumn<T>[] { return this.columnsInput(); }
  /** Drives the Optimus UI loading overlay. */
  @Input() set loading(loading: boolean) { this.loadingInput.set(loading); }
  get loading(): boolean { return this.loadingInput(); }

  /** #632: the project list's URL state; it turns on the lists' shared layout (see above). */
  @Input() set list(list: ListState | null) { this.listInput.set(list); }
  get list(): ListState | null { return this.listInput(); }
  /** #632: with `[list]`, how many items there are before any filter; defaults to `value`'s. */
  @Input() set totalRows(total: number | null) { this.totalInput.set(total); }
  /** #632: one item and several, as in "Filter goals" and "1 goal". */
  @Input() noun: readonly [string, string] = ['item', 'items'];
  /** #632: why the rows could not be loaded, shown in place of the table with a Retry. */
  @Input() loadError: string | null = null;
  @Output() retry = new EventEmitter<void>();

  /** Show the built-in paginator. It stays hidden while every row fits on one page (#519:
   *  an empty or one-page list showed page arrows with nothing to page through). */
  @Input() paginator = true;
  /** Page size. */
  @Input() set rows(rows: number) { this.rowsInput.set(rows); }
  get rows(): number { return this.rowsInput(); }
  /**
   * Opt-in scroll height for the table body. When set (e.g. "flex"), the table
   * becomes `scrollable` so the header row and paginator stay put and only the
   * data rows scroll between them. "flex" needs a bounded-height flex-column
   * ancestor chain (see app-card [fill] / list-page [fill]). Unset = today's
   * non-scrollable table, so dialog/sub-panel usages are unaffected. (#221)
   */
  @Input() scrollHeight?: string;
  /** Optional initial sort column. */
  @Input() sortField?: string;
  /** Initial sort direction (1 = ascending, -1 = descending). */
  @Input() sortOrder = 1;
  /** Render the leading checkbox multi-select column. */
  @Input() selectable = false;
  /** #507: the header checkbox selects the rows on the current page only, not every page. */
  @Input() selectionPageOnly = false;
  /** #507: the header checkbox's accessible name. */
  @Input() selectAllLabel = 'Select all rows on this page';
  /** #507: a row checkbox's accessible name; defaults to the row's position-free "Select row". */
  @Input() rowSelectLabel: ((row: T) => string) | null = null;
  /** #632: a row's name, for its actions; defaults to the first column's value. */
  @Input() rowLabel: ((row: T) => string) | null = null;
  /**
   * #635: with `[list]`, the heading a row comes under. Rows that share one must be next to each other;
   * the heading is shown above the first of them, and again at the top of each page.
   */
  @Input() set rowGroup(group: ((row: T) => string) | null) { this.rowGroupInput.set(group); }
  /** #635: a class for a row, such as one that marks it as chosen. */
  @Input() rowClass: ((row: T) => string) | null = null;
  /** Whether whole-row click opens (emits rowClick) and shows a pointer cursor. */
  @Input() rowClickable = true;
  /** Row identity key, required for stable selection. */
  @Input() dataKey = 'id';
  /** #621: the `dataKey` of the row the page has selected: its item link (a column with an `icon`) is the current one. */
  @Input() currentRow: unknown = null;
  /** Show the internal toolbar (title + search + [toolbarActions] slot). */
  @Input() showToolbar = true;
  /** Toolbar title. */
  @Input() title = '';
  /** Search placeholder. */
  @Input() searchPlaceholder = 'Search...';
  /** Accessible name for the toolbar search box; falls back to the placeholder.
   * Set a specific value (e.g. "Search goals") when a table enables its toolbar (#138). */
  @Input() searchAriaLabel = '';
  /** Fields the search box filters on; defaults to every column's field. */
  @Input() set globalFilterFields(fields: string[] | undefined) { this.filterFieldsInput.set(fields); }
  get globalFilterFields(): string[] | undefined { return this.filterFieldsInput(); }
  /** Accessible name for each row's `⋯` trigger. */
  @Input() actionsAriaLabel = 'Row actions';
  /** data-testid stem for the wrapper/empty state. */
  @Input() testid = 'data-table';
  /** Optional data-testid applied to every body `<tr>` (for e2e row targeting). */
  @Input() rowTestid?: string;

  /**
   * #622: the one row that is open, with a `#rowExpansion` template; null for none. `NoInfer`, so that
   * the tables without one still take their row type from `value` and `columns`.
   */
  @Input() set expandedRow(row: NoInfer<T> | null) { this.expandedInput.set(row); }
  get expandedRow(): NoInfer<T> | null { return this.expandedInput(); }

  /** Whether to render the built-in Open/Edit/Delete menu when no override is given. */
  @Input() defaultActions = true;
  /** Gate the built-in Edit item. */
  @Input() canEdit = true;
  /** Gate the built-in Delete item. */
  @Input() canDelete = true;
  /** Declarative row actions; when set, replaces the built-in menu. */
  @Input() rowActions?: RowAction<T>[];

  /** Empty-state passthroughs (used when no `[empty]` template is projected). */
  @Input() emptyTitle = 'Nothing here yet';
  @Input() emptyMessage = '';
  @Input() emptyIcon = '';
  @Input() emptyActionLabel = '';
  @Input() emptyActionIcon = 'pi pi-plus';
  @Input() showEmptyAction = false;

  /** Whole-row open affordance. */
  @Output() rowClick = new EventEmitter<T>();
  /** Every change to the search box's text (#505). */
  @Output() searchChange = new EventEmitter<string>();
  /** Emitted as the checkbox selection changes. */
  @Output() selectionChange = new EventEmitter<T[]>();
  /** Built-in menu outputs (used only when no `rowActions`/template override). */
  @Output() open = new EventEmitter<T>();
  @Output() edit = new EventEmitter<T>();
  @Output() delete = new EventEmitter<T>();
  /** Empty-state CTA. */
  @Output() emptyAction = new EventEmitter<void>();

  /** Full row-action override; when present it replaces the `⋯` menu entirely. */
  @ContentChild('rowActions') rowActionsTemplate?: TemplateRef<{ $implicit: T }>;
  /** Optional empty-state override. */
  @ContentChild('empty') emptyTemplate?: TemplateRef<unknown>;

  /** #622: what shows under the open row ({@link expandedRow}). */
  @ContentChild('rowExpansion') expansionTemplate?: TemplateRef<{ $implicit: T }>;

  selection: T[] = [];
  /** The search box's text; a page that keeps its search in the URL seeds it here (#505). */
  @Input() searchText = '';
  menuModel: MenuItem[] = [];

  /** The Optimus UI table instance, used to drive the global filter. */
  @ViewChild('dt') private dt?: Table;
  @ViewChild('filterBox') private filterBox?: ElementRef<HTMLInputElement>;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The open row's key, the way the Optimus UI table takes it. */
  readonly expandedKeys = computed<Record<string, boolean>>(() => {
    const row = this.expandedInput();
    return row == null ? {} : { [String(this.rowKey(row))]: true };
  });

  /** #632: the rows that match the filter text, sorted. */
  readonly matches = computed<T[]>(() => {
    const rows = this.valueInput().filter(row => this.matchesText(row));
    const sort = this.sort();
    return sort ? rows.sort((a, b) =>
      sort.order * compareValues(this.getValue(a, sort.field), this.getValue(b, sort.field))) : rows;
  });
  readonly total = computed(() => this.totalInput() ?? this.valueInput().length);
  /** The URL's page, or the last one when there are fewer now. */
  readonly page = computed(() =>
    Math.min(this.listInput()?.page() ?? 1, Math.max(1, Math.ceil(this.matches().length / this.rowsInput()))));
  readonly pageRows = computed(() =>
    this.matches().slice((this.page() - 1) * this.rowsInput(), this.page() * this.rowsInput()));
  /** #635: the heading above each row on the page, or null when it comes under the one before it. */
  readonly headings = computed<(string | null)[]>(() => {
    const group = this.rowGroupInput();
    if (!group || !this.listInput()) return [];
    const headings = this.pageRows().map(group);
    return headings.map((heading, i) => heading === headings[i - 1] ? null : heading);
  });
  /** The URL's sort when its column can be sorted by, else the list's own. */
  readonly sort = computed<ListSort | null>(() => {
    const sort = this.listInput()?.sort() ?? null;
    return sort && this.columnsInput().some(c => c.sortable && c.field === sort.field)
      ? sort : this.listInput()?.defaultSort ?? null;
  });
  readonly countText = computed(() => {
    const [shown, total] = [this.matches().length, this.total()];
    const noun = this.noun[total === 1 ? 0 : 1];
    return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
  });

  constructor() {
    // Back on the list (#632): the focus goes to the item it was left by, once the rows are there.
    effect(() => {
      if (!this.listInput() || this.loadingInput() || this.total() === 0) return;
      this.pageRows();
      const focus = this.listInput()!.takeFocus();
      if (focus) {
        afterNextRender(() => this.focusRow(focus.row), { injector: this.injector });
      }
    });
  }

  get filterLabel(): string {
    return `Filter ${this.noun[1]}`;
  }

  /** Fields used for the global filter (explicit list or every column field). */
  get filterFields(): string[] {
    return this.globalFilterFields ?? this.columns.map(c => c.field);
  }

  /** True when a `⋯` column should be shown at all. */
  get hasRowActions(): boolean {
    return !!this.rowActionsTemplate || !!this.rowActions || this.defaultActions;
  }

  /** Total rendered columns, for the empty-row `colspan`. */
  get totalColumns(): number {
    return this.columns.length + (this.selectable ? 1 : 0) + (this.hasRowActions ? 1 : 0);
  }

  /** Read a possibly dotted field path off a row for default text cells. */
  getValue(row: T, field: string): unknown {
    return field.split('.').reduce<unknown>(
      (acc, key) => (acc == null ? acc : (acc as Record<string, unknown>)[key]),
      row
    );
  }

  rowKey(row: T): unknown {
    return this.getValue(row, this.dataKey);
  }

  /** Whether a row has the list's filter text in it. */
  matchesText(row: T): boolean {
    const query = foldText(this.listInput()?.query().trim() ?? '');
    return !query || this.filterFields.some(f => foldText(this.getValue(row, f)).includes(query));
  }

  isSelected(row: T): boolean {
    return this.selection.some(selected => this.rowKey(selected) === this.rowKey(row));
  }

  /** #622: goes to the page a row is on, when the filters leave it in the list. */
  showRow(row: T): void {
    const index = this.matches().indexOf(row);
    if (index >= 0) this.list?.setPage(Math.floor(index / this.rows) + 1);
  }

  /** #622: puts the focus on the filter box, for when what had it is gone. */
  focusFilter(): void {
    this.filterBox?.nativeElement.focus();
  }

  iconOf(row: T, col: DataTableColumn<T>): string {
    return typeof col.icon === 'function' ? col.icon(row) : col.icon ?? '';
  }

  /** The start of a row's description on one line, or null without one. */
  describe(row: T, col: DataTableColumn<T>): string | null {
    const text = col.description?.(row)?.replace(/\s+/g, ' ').trim();
    return text ? (text.length > 200 ? `${text.slice(0, 200).trimEnd()}…` : text) : null;
  }

  /** The `⋯` trigger's accessible name; in a project list it says whose actions they are. */
  actionsLabel(row: T): string {
    return this.list ? `${this.actionsAriaLabel} for ${this.rowName(row)}` : this.actionsAriaLabel;
  }

  /** #632: a sort chosen in the table's header goes to the URL. */
  onSort(): void {
    // The table also reports a sort while it takes in a new field and direction, one at a time;
    // by the microtask it has both, and only a choice made in the header still differs.
    queueMicrotask(() => {
      const [list, current, field, order] = [this.list, this.sort(), this.dt?.sortField, this.dt?.sortOrder];
      if (list && field && (field !== current?.field || order !== current.order)) {
        list.setSort({ field, order: order === -1 ? -1 : 1 });
      }
    });
  }

  goToPage(page: number): void {
    this.list?.setPage(page);
    this.dt?.resetScrollTop();
  }

  clearQuery(): void {
    this.list?.setQuery('');
    this.focusFilter();
  }

  clearFilters(): void {
    this.list?.clearFilters();
    this.focusFilter();
  }

  /** The row's link, or the filter box when the row isn't on the page (or none was opened). */
  focusRow(row: unknown): void {
    const links = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('a[data-row]'));
    const link = row == null ? undefined : links.find(a => a.dataset['row'] === String(row));
    (link ?? this.filterBox?.nativeElement)?.focus();
  }

  private rowName(row: T): string {
    return this.rowLabel ? this.rowLabel(row) : String(this.getValue(row, this.columns[0]?.field ?? '') ?? '');
  }

  onSearch(value: string): void {
    this.dt?.filterGlobal(value, 'contains');
    this.searchChange.emit(value);
  }

  /**
   * #622: rows that share a key are ticked together, so the selection holds one of them. With both in
   * it, unticking would take out only one, and the other would stay selected behind an empty checkbox.
   */
  onSelectionChange(selection: T[]): void {
    const keys = new Set<unknown>();
    this.selection = selection.filter(row => {
      const key = this.rowKey(row);
      return key == null || (!keys.has(key) && !!keys.add(key));
    });
    this.selectionChange.emit(this.selection);
  }

  /** #507: empties the checkbox selection, as after a bulk action has run. */
  clearSelection(): void {
    this.onSelectionChange([]);
  }

  selectRowLabel(row: T): string {
    return this.rowSelectLabel ? this.rowSelectLabel(row) : 'Select row';
  }

  /** Build the row menu (respecting the input/override precedence) and open it. */
  openRowMenu(row: T, event: Event, menu: Menu): void {
    this.menuModel = this.buildMenu(row);
    menu.toggle(event);
  }

  /** Menu items for a row: `rowActions` input when provided, else the defaults. */
  private buildMenu(row: T): MenuItem[] {
    if (this.rowActions) {
      return this.rowActions
        .filter(a => (a.visible ? a.visible(row) : true))
        .map(a => ({
          label: a.label,
          icon: a.icon,
          disabled: a.disabled ? a.disabled(row) : false,
          command: () => a.command(row)
        }));
    }
    const items: MenuItem[] = [
      { label: 'Open', icon: 'pi pi-eye', command: () => this.open.emit(row) }
    ];
    if (this.canEdit) {
      items.push({ label: 'Edit', icon: 'pi pi-pencil', command: () => this.edit.emit(row) });
    }
    if (this.canDelete) {
      items.push({ label: 'Delete', icon: 'pi pi-trash', command: () => this.delete.emit(row) });
    }
    return items;
  }
}

/** Text to compare with a filter: lower case, without accents, and with a plain space for any other (#635). */
function foldText(value: unknown): string {
  return value == null ? '' : String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Blank first, then numbers by value and everything else as text. */
function compareValues(a: unknown, b: unknown): number {
  if (a == null || b == null) return a == null ? (b == null ? 0 : -1) : 1;
  return typeof a === 'number' && typeof b === 'number' ? a - b : COLLATOR.compare(String(a), String(b));
}
