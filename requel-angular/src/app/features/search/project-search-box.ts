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
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { MIN_SEARCH_LENGTH } from '../../models/project-search';

let nextId = 0;

/**
 * The project search box (#504): Enter or the button opens the results page for the text. Under
 * 2 characters the button is disabled and the hint says why, the same rule the server enforces.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-search-box',
  standalone: true,
  imports: [ButtonModule, InputText],
  template: `
    <form class="search-box" role="search" [attr.aria-label]="'Search ' + projectName()"
          (submit)="$event.preventDefault(); submit()">
      <input pInputText type="search" [id]="inputId" [value]="text()" placeholder="Search this project"
             [attr.aria-label]="'Search ' + projectName()" [attr.aria-describedby]="hintShown() ? hintId : null"
             autocomplete="off" data-testid="project-search-input"
             (input)="text.set($any($event.target).value)" />
      <p-button type="submit" icon="pi pi-search" [ariaLabel]="'Search'" [disabled]="!searchable()"
                severity="secondary" data-testid="project-search-submit" />
      <span class="search-hint" [id]="hintId" [class.shown]="hintShown()" [attr.aria-hidden]="!hintShown()"
            data-testid="project-search-hint">Type at least {{ minLength }} characters.</span>
    </form>
  `,
  styles: [`
    :host { display: block; }
    /* #609: the hint sits under the input, out of the flow, so showing it moves nothing. */
    .search-box { position: relative; display: flex; align-items: center; gap: var(--rq-space-2); }
    .search-box input { flex: 1 1 14rem; min-width: 10rem; }
    .search-hint { position: absolute; top: 100%; left: 0; margin-top: 2px; white-space: nowrap;
      visibility: hidden; color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .search-hint.shown { visibility: visible; }
  `],
})
export class ProjectSearchBoxComponent {
  private readonly router = inject(Router);

  readonly projectName = input.required<string>();
  /** The text the box starts with (the results page passes its query). */
  readonly query = input('');
  /** The type filter to carry over, if any. */
  readonly type = input<string | null>(null);

  readonly minLength = MIN_SEARCH_LENGTH;
  /** What is typed; reset to {@link query} whenever that changes. */
  readonly text = linkedSignal(() => this.query());
  readonly searchable = computed(() => this.text().trim().length >= MIN_SEARCH_LENGTH);
  /** Shown, and describing the input, while there is text too short to search. */
  readonly hintShown = computed(() => !!this.text() && !this.searchable());
  readonly inputId = `project-search-${++nextId}`;
  readonly hintId = `${this.inputId}-hint`;

  submit(): void {
    if (!this.searchable()) {
      return;
    }
    const queryParams: Record<string, string> = { q: this.text().trim() };
    if (this.type()) {
      queryParams['type'] = this.type()!;
    }
    void this.router.navigate(['/projects', this.projectName(), 'search'], { queryParams });
  }
}
