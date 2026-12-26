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
import { Injectable, Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { map } from 'rxjs';
import { QueryPatch, QueryStateService } from '../core/query-state.service';
import { LIST_URL_STATE, listCommands } from './list-return';

const PROJECTS = '/projects';

/** What a list keeps in its URL besides the filter text, the sort and the page. */
export interface ListStateOptions {
  /** The sort without a `sort` parameter: a column's field, with a leading `-` for descending. */
  sort?: string;
  /** The page's own filter parameters, such as `review`; "Clear filters" removes them. */
  filters?: readonly string[];
  /** #638: where the list is, for one outside the projects, such as `/organizations`; '' for one with no owner, such as /users (#641). */
  base?: string;
}

/** A column to sort by and its direction (1 ascending, -1 descending). */
export interface ListSort { field: string; order: 1 | -1 }

/** Where the focus goes when a list is returned to: the item it left by, or its filter box. */
export interface ListFocus { row?: unknown }

/** The item last opened from each list, so coming back puts the focus on it. */
@Injectable({ providedIn: 'root' })
class OpenedRows {
  readonly byList = new Map<string, unknown>();
}

/**
 * #632: a project list's state, held in the URL: the filter text (`q`), the page's own filters, the
 * sort (`sort=name`, `sort=-name`) and the page (`page`). A reload, Back and a copied link all show
 * the same rows. Changing what is shown goes back to the first page; none of it adds history.
 *
 * Create it with {@link listState} and give it to `app-data-table` as `[list]`.
 */
export class ListState {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly queryState = inject(QueryStateService);
  private readonly opened = inject(OpenedRows);

  private readonly routeParams = toSignal(this.route.queryParamMap.pipe(map(params =>
    Object.fromEntries(params.keys.map(key => [key, params.get(key)])) as QueryPatch)), { requireSync: true });

  /** The query parameters as they are about to be: the URL's, with any write still on its way. */
  private readonly params = computed<QueryPatch>(() => ({ ...this.routeParams(), ...this.queryState.pending() }));

  private readonly owner: Signal<string> =
    toSignal(this.route.paramMap.pipe(map(params => params.get('name') ?? '')), { requireSync: true });
  /** The project the list is in; blank for a list outside the projects. */
  readonly projectName = computed(() => this.base === PROJECTS ? this.owner() : '');

  readonly query = computed(() => this.params()['q'] ?? '');
  readonly sort = computed(() => parseSort(this.params()['sort']) ?? this.defaultSort);
  readonly page = computed(() => Math.max(1, Math.trunc(Number(this.params()['page'])) || 1));
  /** Whether any of the page's own filters is set. */
  readonly filtered = computed(() => this.filters.some(name => !!this.params()[name]));

  /** This list's address with its state, for a link back to it. */
  readonly url = computed(() => this.router.serializeUrl(this.router.createUrlTree(
    listCommands(this.owner(), this.section, this.base.slice(1)), { queryParams: this.params() as Params })));

  /** The navigation state an item's link carries, so its page can come back here. */
  readonly linkState = computed(() => ({ [LIST_URL_STATE]: this.url() }));

  readonly defaultSort: ListSort | null;
  private readonly filters: readonly string[];
  private readonly base: string;
  private focus: ListFocus | null = null;

  constructor(readonly section: string, options: ListStateOptions = {}) {
    this.defaultSort = parseSort(options.sort);
    this.filters = options.filters ?? [];
    this.base = options.base ?? PROJECTS;
    const navigation = this.router.currentNavigation();
    const path = this.path();
    if (navigation?.trigger === 'popstate' || navigation?.extras.state?.['returning']) {
      this.focus = { row: this.opened.byList.get(path) };
    }
    this.opened.byList.delete(path);
  }

  /** One of the page's own parameters, or null. */
  param(name: string): string | null {
    return this.params()[name] ?? null;
  }

  /** Sets the page's own parameters (null removes one) and goes back to the first page. */
  set(patch: QueryPatch): void {
    void this.queryState.update(this.route, { ...patch, page: null });
  }

  setQuery(text: string): void {
    this.set({ q: text.trim() ? text : null });
  }

  setSort(sort: ListSort): void {
    const isDefault = sort.field === this.defaultSort?.field && sort.order === this.defaultSort.order;
    this.set({ sort: isDefault ? null : (sort.order < 0 ? '-' : '') + sort.field });
  }

  setPage(page: number): void {
    void this.queryState.update(this.route, { page: page > 1 ? String(page) : null });
  }

  /** Removes the page's own filters, keeping the text. */
  clearFilters(): void {
    this.set(Object.fromEntries(this.filters.map(name => [name, null])));
  }

  /** Opens an item, or the page for a new one, so that it comes back to this list as it is. */
  open(commands: unknown[], row?: unknown): void {
    this.remember(row);
    void this.router.navigate(commands, { state: this.linkState() });
  }

  /** Notes the item being opened, for the focus on return. */
  remember(row: unknown): void {
    this.opened.byList.set(this.path(), row);
  }

  /** Where to put the focus after returning here; only the first call gets an answer. */
  takeFocus(): ListFocus | null {
    const focus = this.focus;
    this.focus = null;
    return focus;
  }

  private path(): string {
    return `${this.base}/${this.owner()}/${this.section}`;
  }
}

/** The state of the list at `/projects/:name/<section>` (or under `base`); call it where `inject()` works. */
export function listState(section: string, options?: ListStateOptions): ListState {
  return new ListState(section, options);
}

function parseSort(value: string | null | undefined): ListSort | null {
  const field = value?.replace(/^-/, '');
  return field ? { field, order: value!.startsWith('-') ? -1 : 1 } : null;
}
