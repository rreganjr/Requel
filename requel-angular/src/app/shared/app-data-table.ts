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
import { Component, ContentChild, EventEmitter, Input, Output, TemplateRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { Menu, MenuModule } from '@openng/optimus-ui/menu';
import { Table, TableModule } from '@openng/optimus-ui/table';
import { EmptyStateComponent } from './empty-state';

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
  /** Navigation state the link carries (#505: the steps list tells the step page where Back goes). */
  linkState?: Record<string, unknown>;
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
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-data-table',
  standalone: true,
  host: { '[class.dt-fill]': '!!scrollHeight' },
  imports: [
    TableModule, MenuModule, ButtonModule, InputText, IconField, InputIcon, FormsModule,
    NgTemplateOutlet, RouterLink, EmptyStateComponent
  ],
  template: `
    @if (showToolbar) {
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
          <ng-content select="[toolbarActions]" />
        </div>
      </div>
    }

    <p-table #dt [value]="value" [loading]="loading" [rowHover]="true"
             [paginator]="paginator && value.length > rows" [rows]="rows"
             [scrollable]="!!scrollHeight" [scrollHeight]="scrollHeight || undefined"
             [dataKey]="dataKey" [sortField]="sortField" [sortOrder]="sortOrder"
             [selectionMode]="null"
             [(selection)]="selection" (selectionChange)="onSelectionChange($event)"
             [selectionPageOnly]="selectionPageOnly"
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
              <th [class]="col.class ?? ''">{{ col.header }}</th>
            }
          }
          @if (hasRowActions) {
            <th class="dt-actions-col"><span class="rq-visually-hidden">Actions</span></th>
          }
        </tr>
      </ng-template>

      <ng-template #body let-row>
        <tr class="dt-row" [class.dt-row--clickable]="rowClickable"
            [attr.data-testid]="rowTestid" (click)="rowClickable && rowClick.emit(row)">
          @if (selectable) {
            <td class="dt-select-col" (click)="$event.stopPropagation()">
              <p-tableCheckbox [value]="row" [ariaLabel]="selectRowLabel(row)" />
            </td>
          }
          @for (col of columns; track col.field) {
            <td [class]="col.class ?? ''">
              @if (col.cellTemplate) {
                <ng-container [ngTemplateOutlet]="col.cellTemplate"
                              [ngTemplateOutletContext]="{ $implicit: row }" />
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
                <p-button icon="pi pi-ellipsis-v" [text]="true" [rounded]="true"
                          severity="secondary" size="small"
                          [ariaLabel]="actionsAriaLabel"
                          data-testid="data-table-row-actions"
                          (onClick)="openRowMenu(row, $event, rowMenu)" />
              }
            </td>
          }
        </tr>
      </ng-template>

      <ng-template #emptymessage>
        <tr>
          <td [attr.colspan]="totalColumns">
            @if (emptyTemplate) {
              <ng-container [ngTemplateOutlet]="emptyTemplate" />
            } @else {
              <app-empty-state [title]="emptyTitle" [message]="emptyMessage"
                               [icon]="emptyIcon" [actionLabel]="emptyActionLabel"
                               [actionIcon]="emptyActionIcon" [showAction]="showEmptyAction"
                               [testid]="testid + '-empty'" (action)="emptyAction.emit()" />
            }
          </td>
        </tr>
      </ng-template>
    </p-table>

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
  `]
})
export class AppDataTableComponent<T = Record<string, unknown>> {
  /** Rows to render (loaded client-side; search/sort/paginate are client-side). */
  @Input() value: T[] = [];
  /** Column configuration. */
  @Input() columns: DataTableColumn<T>[] = [];
  /** Drives the Optimus UI loading overlay. */
  @Input() loading = false;
  /** Show the built-in paginator. It stays hidden while every row fits on one page (#519:
   *  an empty or one-page list showed page arrows with nothing to page through). */
  @Input() paginator = true;
  /** Page size. */
  @Input() rows = 20;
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
  /** Whether whole-row click opens (emits rowClick) and shows a pointer cursor. */
  @Input() rowClickable = true;
  /** Row identity key, required for stable selection. */
  @Input() dataKey = 'id';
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
  @Input() globalFilterFields?: string[];
  /** Accessible name for each row's `⋯` trigger. */
  @Input() actionsAriaLabel = 'Row actions';
  /** data-testid stem for the wrapper/empty state. */
  @Input() testid = 'data-table';
  /** Optional data-testid applied to every body `<tr>` (for e2e row targeting). */
  @Input() rowTestid?: string;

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

  selection: T[] = [];
  /** The search box's text; a page that keeps its search in the URL seeds it here (#505). */
  @Input() searchText = '';
  menuModel: MenuItem[] = [];

  /** The Optimus UI table instance, used to drive the global filter. */
  @ViewChild('dt') private dt?: Table;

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

  onSearch(value: string): void {
    this.dt?.filterGlobal(value, 'contains');
    this.searchChange.emit(value);
  }

  onSelectionChange(selection: T[]): void {
    this.selection = selection;
    this.selectionChange.emit(selection);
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
