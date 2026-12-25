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
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MIN_SEARCH_LENGTH } from '../models/project-search';

/**
 * #632: what a list shows when it has items but its filters match none of them. The text can be
 * cleared, or searched for in the whole project when it is long enough; without text, the page's
 * own filters can be cleared.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-list-no-match',
  standalone: true,
  imports: [ButtonModule, RouterLink],
  template: `
    <div class="no-match" role="status" [attr.data-testid]="testid()">
      <span class="rq-icon-tile no-match-icon" aria-hidden="true"><i class="pi pi-search"></i></span>
      <p class="rq-heading">{{ title() }}</p>
      <p class="no-match-message">{{ message() }}</p>
    </div>
    <div class="no-match-actions">
      @if (text()) {
        <p-button label="Clear filter" severity="secondary" [outlined]="true" data-testid="list-clear-filter"
                  (onClick)="clearText.emit()" />
      } @else {
        <p-button label="Clear filters" severity="secondary" [outlined]="true" data-testid="list-clear-filters"
                  (onClick)="clearFilters.emit()" />
      }
      @if (searchable()) {
        <a class="p-button no-match-search" [routerLink]="['/projects', projectName(), 'search']"
           [queryParams]="{ q: text(), from: from() }" data-testid="list-search-project">
          <i class="pi pi-search" aria-hidden="true"></i> Search project for “{{ text() }}”
        </a>
      }
    </div>
  `,
  styles: [`
    :host { display: block; padding: 3rem var(--rq-space-4); text-align: center; }
    .no-match-icon { width: 3rem; height: 3rem; margin-bottom: var(--rq-space-3); font-size: 1.25rem; }
    .rq-heading { overflow-wrap: anywhere; }
    .no-match-message { margin: var(--rq-space-2) 0 0; color: var(--p-text-secondary-color); }
    .no-match-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--rq-space-2);
      margin-top: var(--rq-space-4); }
    .no-match-search { overflow-wrap: anywhere; }
  `],
})
export class ListNoMatchComponent {
  /** The filter box's text; blank when only the page's own filters are set. */
  readonly query = input('');
  /** One item and several, such as `['goal', 'goals']`. */
  readonly noun = input.required<readonly [string, string]>();
  /** Blank for a list that isn't in a project, which has no project search to offer (#638). */
  readonly projectName = input.required<string>();
  /** The list's address with its state, for the search page's link back. */
  readonly from = input.required<string>();
  /** Whether the page's own filters are set as well as the text. */
  readonly filtered = input(false);
  readonly testid = input('list-no-match');

  readonly clearText = output<void>();
  readonly clearFilters = output<void>();

  readonly text = computed(() => this.query().trim());
  readonly searchable = computed(() => !!this.projectName() && this.text().length >= MIN_SEARCH_LENGTH);
  readonly title = computed(() => this.text()
    ? `No ${this.noun()[1]} match “${this.text()}”` : `No ${this.noun()[1]} match these filters`);
  readonly message = computed(() => {
    const list = `the ${this.noun()[0]} list`;
    if (!this.text()) return `Clear the filters to see ${list}.`;
    const clear = this.filtered() ? 'clear the text and keep the other filters' : `clear the filter to see ${list}`;
    if (!this.projectName()) return `${clear[0].toUpperCase()}${clear.slice(1)}.`;
    return this.searchable()
      ? `Search all of ${this.projectName()} for this term, or ${clear}.`
      : `${clear[0].toUpperCase()}${clear.slice(1)}. Project search needs at least ${MIN_SEARCH_LENGTH} characters.`;
  });
}
