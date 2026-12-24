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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { EmptyStateComponent } from '../../shared/empty-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { ENTITY_ICONS, entityFragment, entityNotesParams, entityRoute } from '../../shared/entity-routes';
import { listReturn } from '../../shared/list-return';
import { AnnouncerService } from '../../core/announcer.service';
import { ProjectSearchService } from '../../core/project-search.service';
import {
  MIN_SEARCH_LENGTH, ProjectSearchResult, SEARCH_PAGE_SIZE, SEARCH_TYPES, searchTypeName,
} from '../../models/project-search';
import { ProjectSearchBoxComponent } from './project-search-box';

/** A snippet split around its match, for highlighting. */
interface SnippetParts { before: string; match: string; after: string }

/**
 * Project search results (#504), at `/projects/:name/search?q=&type=`. Grouped by type with
 * every match counted, the match highlighted in each snippet, 200 at a time with "Load more".
 * #632: a search started from a list brings the list's address in `from`, for a link back to it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-search',
  standalone: true,
  imports: [ListPageComponent, ProjectSearchBoxComponent, SubmitErrorComponent, EmptyStateComponent,
    LoadingStateComponent, AppTagComponent, RouterLink, ButtonModule, NgTemplateOutlet],
  template: `
    <app-list-page title="Search project" layout="open" [showSearch]="false">
      @if (back(); as list) {
        <a before class="rq-action-link search-back" [routerLink]="list.commands" [queryParams]="list.queryParams"
           [state]="{ returning: true }" data-testid="search-back">
          <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to {{ list.label }}
        </a>
      }
      <app-project-search-box [projectName]="projectName()" [query]="query()" [type]="type()" [from]="from()"
                              [large]="true" />

      <app-submit-error [message]="errorMessage()" testid="search-error" [retryable]="true" (retry)="load()" />

      @if (!searchable()) {
        <div class="rq-panel">
          <app-empty-state icon="pi-search" [title]="'Search ' + projectName()" testid="search-prompt"
                           [message]="'Type at least ' + minLength + ' characters to search names and text.'" />
        </div>
      } @else if (loading()) {
        <app-loading-state testid="search-loading" />
      } @else if (!errorMessage()) {
        @if (allTotal() > 0) {
          <nav class="type-filter" aria-label="Filter by type" data-testid="search-type-filter">
            <a [routerLink]="[]" [queryParams]="{ type: null }" queryParamsHandling="merge"
               [attr.aria-current]="type() ? null : 'page'"
               class="type-chip" [class.active]="!type()" data-testid="search-filter-all">
              All <span class="chip-count">{{ allTotal() }}</span>
            </a>
            @for (f of typeCounts(); track f.type) {
              <a [routerLink]="[]" [queryParams]="{ type: f.type }" queryParamsHandling="merge"
                 [attr.aria-current]="type() === f.type ? 'page' : null"
                 class="type-chip" [class.active]="type() === f.type" [attr.data-testid]="'search-filter-' + f.type">
                {{ f.label }} <span class="chip-count">{{ f.count }}</span>
              </a>
            }
          </nav>
        }

        @if (total() === 0) {
          <div class="rq-panel">
            <app-empty-state icon="pi-filter-slash" testid="search-empty"
                             [title]="'No matches for \u201c' + query() + '\u201d'"
                             [message]="type() ? 'Nothing of this type matches. Try All.'
                               : 'Nothing in ' + projectName() + ' matches. Try other words.'" />
          </div>
        } @else {
          <p class="search-summary" data-testid="search-summary">{{ summary() }}</p>
          @for (group of groups(); track group.type) {
            <section class="rq-panel result-group" [attr.aria-labelledby]="'search-group-' + group.type"
                     [attr.data-testid]="'search-group-' + group.type">
              <h2 class="rq-subheading group-title" [id]="'search-group-' + group.type">{{ group.label }}</h2>
              <ul class="result-list">
                @for (r of group.results; track r.entityType + r.id) {
                  <li class="result" data-testid="search-result">
                    <span class="rq-icon-tile" aria-hidden="true"><i [class]="icons[r.entityType]"></i></span>
                    <div class="result-text">
                      <div class="result-head">
                        @if (routeFor(r); as link) {
                          <a class="rq-item-link" [routerLink]="link" [fragment]="fragmentFor(r)" [queryParams]="notesParamsFor(r)"
                             data-testid="search-result-link"><ng-container [ngTemplateOutlet]="nameOf"
                               [ngTemplateOutletContext]="{ $implicit: r }" /></a>
                        } @else {
                          <span class="result-name"><ng-container [ngTemplateOutlet]="nameOf"
                            [ngTemplateOutletContext]="{ $implicit: r }" /></span>
                        }
                        @if (r.entityType === 'Issue') {
                          <app-tag [tone]="r.resolved ? 'neutral' : 'warning'" [label]="r.resolved ? 'Resolved' : 'Open'"
                                   data-testid="search-issue-state" />
                        }
                        @if (r.entityKey) {
                          <code class="rq-key" data-testid="search-result-key">
                            @if (r.matchedField === 'key') { <mark>{{ r.entityKey }}</mark> } @else { {{ r.entityKey }} }
                          </code>
                        }
                      </div>
                      @if (r.onEntityName) {
                        <p class="result-on" data-testid="search-result-on">
                          {{ typeName(r.onEntityType) }} · {{ r.onEntityName }}
                        </p>
                      }
                      @if (showsSnippet(r)) {
                        <p class="result-snippet" data-testid="search-result-snippet">
                          <ng-container [ngTemplateOutlet]="highlighted"
                                        [ngTemplateOutletContext]="{ $implicit: r }" />
                        </p>
                      }
                    </div>
                    @if (routeFor(r); as link) {
                      <!-- The name is the same link, so this one is left out for the keyboard and screen readers. -->
                      <a class="rq-action-link result-open" [routerLink]="link" [fragment]="fragmentFor(r)" [queryParams]="notesParamsFor(r)"
                         tabindex="-1" aria-hidden="true">
                        Open {{ openName(r) }} <i class="pi pi-arrow-right"></i>
                      </a>
                    }
                  </li>
                }
              </ul>
            </section>
          }
          @if (results().length < total()) {
            <div class="load-more">
              <p-button label="Load more" icon="pi pi-angle-down" severity="secondary" [outlined]="true"
                        [loading]="loadingMore()" data-testid="search-load-more" (onClick)="loadMore()" />
            </div>
          }
        }
      }
    </app-list-page>

    <ng-template #nameOf let-r>
      @if (matchesName(r)) {
        <ng-container [ngTemplateOutlet]="highlighted" [ngTemplateOutletContext]="{ $implicit: r }" />
      } @else {<ng-container>{{ r.name }}</ng-container>}
    </ng-template>
    <!-- The snippet as text, with the part that matched marked. No spaces around it: it can start mid-word. -->
    <ng-template #highlighted let-r>
      @if (parts(r); as p) {<ng-container>{{ p.before }}<mark>{{ p.match }}</mark>{{ p.after }}</ng-container>}
      @else {<ng-container>{{ r.snippet }}</ng-container>}
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    .search-back { margin-bottom: var(--rq-space-3); }
    app-project-search-box { margin-bottom: var(--rq-space-6); max-width: 41rem; }
    .type-filter { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-bottom: var(--rq-space-4); }
    .type-chip {
      display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: var(--rq-target-comfortable);
      padding: 0 var(--rq-space-3); border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md);
      background: var(--rq-card-bg); color: var(--p-text-color); font-weight: var(--rq-font-weight-semibold);
      text-decoration: none;
    }
    .type-chip:hover { border-color: var(--p-primary-color); }
    .type-chip.active { border-color: var(--p-primary-color); background: var(--rq-tint-bg); color: var(--p-primary-color); }
    .chip-count {
      padding: 0 var(--rq-space-2); border-radius: var(--rq-radius-sm); background: var(--rq-tag-neutral-bg);
      color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-sm);
    }
    .search-summary { color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-3); }
    .result-group + .result-group { margin-top: var(--rq-space-3); }
    .group-title { padding: var(--rq-space-3) var(--rq-space-4); border-bottom: 1px solid var(--rq-card-border); }
    .result-list { list-style: none; margin: 0; padding: 0; }
    .result { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4); }
    .result + .result { border-top: 1px solid var(--rq-card-border); }
    .result-text { flex: 1 1 auto; min-width: 0; }
    .result-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); }
    .result-name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .result-on, .result-snippet { margin: 2px 0 0; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .result-open { flex: none; }
    @media (max-width: 767.98px) { .result-open { display: none; } }
    mark { background: var(--rq-highlight-bg); color: var(--rq-highlight-fg); padding: 0 1px; border-radius: 2px; }
    .load-more { display: flex; justify-content: center; margin-top: var(--rq-space-4); }
  `],
})
export class ProjectSearchComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly searchService = inject(ProjectSearchService);
  private readonly announcer = inject(AnnouncerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly searchBox = viewChild.required(ProjectSearchBoxComponent);

  readonly minLength = MIN_SEARCH_LENGTH;
  readonly icons = ENTITY_ICONS;
  readonly projectName = signal('');
  readonly query = signal('');
  readonly type = signal<string | null>(null);
  readonly from = signal<string | null>(null);
  /** The list to go back to, when `from` names one of this project's. */
  readonly back = computed(() => listReturn(this.router, this.from(), this.projectName()));
  readonly results = signal<ProjectSearchResult[]>([]);
  readonly total = signal(0);
  /** Every match's count by type, unfiltered, so the filter keeps its counts while one type shows. */
  readonly allCounts = signal<Record<string, number>>({});
  readonly loading = signal(false);
  readonly loadingMore = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly searchable = computed(() => this.query().trim().length >= MIN_SEARCH_LENGTH);
  readonly allTotal = computed(() => Object.values(this.allCounts()).reduce((a, b) => a + b, 0));
  readonly summary = computed(() => {
    const matches = `${this.total()} ${this.total() === 1 ? 'match' : 'matches'} in ${this.projectName()}`;
    return this.results().length < this.total() ? `Showing ${this.results().length} of ${matches}` : matches;
  });
  readonly typeCounts = computed(() => SEARCH_TYPES
    .map(t => ({ ...t, count: this.allCounts()[t.type] ?? 0 }))
    .filter(t => t.count > 0));
  /** The loaded results by type, in the server's type order; each keeps the server's order. */
  readonly groups = computed(() => SEARCH_TYPES
    .map(t => ({ ...t, count: this.allCounts()[t.type] ?? 0,
      results: this.results().filter(r => r.entityType === t.type) }))
    .filter(g => g.results.length > 0));

  /** Bumped by every new search, so a slow older answer can't overwrite a newer one. */
  private generation = 0;

  constructor() {
    // Opened from a link in the app, the page takes over the focus the link had. Back and a first
    // load leave it to the browser.
    if (this.router.lastSuccessfulNavigation() && this.router.currentNavigation()?.trigger === 'imperative') {
      afterNextRender(() => this.searchBox().focus());
    }
  }

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query]) => {
        this.projectName.set(params.get('name') ?? '');
        this.query.set(query.get('q') ?? '');
        this.type.set(query.get('type') || null);
        this.from.set(query.get('from') || null);
        void this.load();
      });
  }

  async load(): Promise<void> {
    const generation = ++this.generation;
    this.loadingMore.set(false);
    this.errorMessage.set(null);
    this.results.set([]);
    this.total.set(0);
    if (!this.searchable()) {
      this.allCounts.set({});
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    const name = this.projectName();
    const q = this.query().trim();
    const type = this.type();
    try {
      // A filtered page only counts its own type; a one-result unfiltered search counts the rest.
      const [page, unfiltered] = await Promise.all([
        this.searchService.search(name, q, { type, limit: SEARCH_PAGE_SIZE }),
        type ? this.searchService.search(name, q, { limit: 1 }) : Promise.resolve(null),
      ]);
      if (generation !== this.generation) {
        return;
      }
      this.results.set(page.results);
      this.total.set(page.total);
      this.allCounts.set((unfiltered ?? page).countsByType);
      this.announcer.announce(page.total === 1 ? '1 match' : `${page.total} matches`);
    } catch (e) {
      if (generation === this.generation) {
        this.errorMessage.set(messageOf(e));
      }
    } finally {
      if (generation === this.generation) {
        this.loading.set(false);
      }
    }
  }

  async loadMore(): Promise<void> {
    const generation = this.generation;
    this.loadingMore.set(true);
    try {
      const page = await this.searchService.search(this.projectName(), this.query().trim(),
        { type: this.type(), offset: this.results().length, limit: SEARCH_PAGE_SIZE });
      if (generation !== this.generation) {
        return;
      }
      this.results.update(r => [...r, ...page.results]);
      this.total.set(page.total);
      this.announcer.announce(`Showing ${this.results().length} of ${page.total} matches`);
    } catch (e) {
      if (generation === this.generation) {
        this.errorMessage.set(messageOf(e));
      }
    } finally {
      if (generation === this.generation) {
        this.loadingMore.set(false);
      }
    }
  }

  /** The snippet around its highlighted match, or null when the match couldn't be placed. */
  parts(r: ProjectSearchResult): SnippetParts | null {
    if (r.matchStart < 0 || r.matchLength <= 0) {
      return null;
    }
    const end = r.matchStart + r.matchLength;
    return { before: r.snippet.slice(0, r.matchStart), match: r.snippet.slice(r.matchStart, end),
      after: r.snippet.slice(end) };
  }

  /** Whether the match can be marked in the name itself: the snippet is the whole name. */
  matchesName(r: ProjectSearchResult): boolean {
    return r.snippet === r.name && this.parts(r) != null;
  }

  /** The snippet adds nothing when it is the name, or the key beside it. */
  showsSnippet(r: ProjectSearchResult): boolean {
    return !!r.snippet && r.snippet !== r.name && r.matchedField !== 'key';
  }

  typeName(entityType: string | undefined): string {
    const name = searchTypeName(entityType ?? '');
    return name[0]?.toUpperCase() + name.slice(1);
  }

  /** What a result opens: itself, or for an issue the item it is on. */
  openName(r: ProjectSearchResult): string {
    return searchTypeName(r.entityType === 'Issue' ? r.onEntityType ?? '' : r.entityType);
  }

  /** Where a result opens: its own page, or for an issue the page of the entity it is on. */
  routeFor(r: ProjectSearchResult): (string | number)[] | null {
    const [type, id, key] = r.entityType === 'Issue' ? [r.onEntityType, r.onEntityId, r.onEntityKey]
      : [r.entityType, r.id, r.entityKey];
    return type ? entityRoute(this.projectName(), type, id ?? null, key) : null;
  }

  /** #609: an issue on the project opens the overview at its notes and issues. */
  fragmentFor(r: ProjectSearchResult): string | undefined {
    return r.entityType === 'Issue' && r.onEntityType ? entityFragment(r.onEntityType) : undefined;
  }

  /** #625: an issue on a use case opens its Notes & issues tab. */
  notesParamsFor(r: ProjectSearchResult): Params | undefined {
    return r.entityType === 'Issue' && r.onEntityType ? entityNotesParams(r.onEntityType) : undefined;
  }
}

/** The server's message for a refused search (400), or a generic one. */
function messageOf(e: unknown): string {
  if (e instanceof HttpErrorResponse && e.status === 400 && typeof e.error?.message === 'string') {
    return e.error.message;
  }
  return 'Search failed.';
}
