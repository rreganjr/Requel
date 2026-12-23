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
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal, viewChild } from '@angular/core';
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
    <!-- Enter submits by itself: the form's own way needs the button enabled, which it isn't yet right after a paste. -->
    <form class="search-box" [class.large]="large()" role="search" [attr.aria-label]="'Search ' + projectName()"
          (submit)="$event.preventDefault(); submit()">
      <span class="search-input">
        @if (large()) { <i class="pi pi-search search-icon" aria-hidden="true"></i> }
        <input #box pInputText type="search" [id]="inputId" [value]="text()" placeholder="Search this project"
               [attr.aria-label]="'Search ' + projectName()" [attr.aria-describedby]="hintShown() ? hintId : null"
               autocomplete="off" data-testid="project-search-input"
               (input)="text.set($any($event.target).value)"
               (keydown.enter)="$event.preventDefault(); submit()" />
        @if (large() && text()) {
          <button type="button" class="search-clear" aria-label="Clear the search text"
                  data-testid="project-search-clear" (click)="text.set(''); focus()">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </span>
      <p-button type="submit" icon="pi pi-search" [ariaLabel]="'Search'" [disabled]="!searchable()"
                [label]="large() ? 'Search' : undefined" [severity]="large() ? undefined : 'secondary'"
                data-testid="project-search-submit" />
      <span class="search-hint" [id]="hintId" [class.shown]="hintShown()" [attr.aria-hidden]="!hintShown()"
            data-testid="project-search-hint">Type at least {{ minLength }} characters.</span>
    </form>
  `,
  styles: [`
    :host { display: block; }
    /* #609: the hint sits under the input, out of the flow, so showing it moves nothing. */
    .search-box { position: relative; display: flex; align-items: center; gap: var(--rq-space-2); }
    .search-input { position: relative; display: flex; flex: 1 1 14rem; min-width: 10rem; }
    .search-input input { width: 100%; }
    /* The large box has its own icon and clear button (#632). */
    .large input { padding-left: 2.5rem; padding-right: 2.5rem; }
    .large input::-webkit-search-cancel-button { display: none; }
    .search-icon { position: absolute; top: 50%; left: var(--rq-space-3); translate: 0 -50%;
      color: var(--p-text-secondary-color); }
    .search-clear { position: absolute; top: 0; right: 0; display: grid; place-items: center; width: 2.5rem;
      height: 100%; border: 0; background: none; color: var(--p-text-secondary-color); cursor: pointer; }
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

  /** #632: the list the search started from, kept while searching so the page can link back to it. */
  readonly from = input<string | null>(null);
  /** The results page's own box: a labelled button, and a clear button in the input. */
  readonly large = input(false);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  readonly minLength = MIN_SEARCH_LENGTH;
  /** What is typed; reset to {@link query} whenever that changes. */
  readonly text = linkedSignal(() => this.query());
  readonly searchable = computed(() => this.text().trim().length >= MIN_SEARCH_LENGTH);
  /** Shown, and describing the input, while there is text too short to search. */
  readonly hintShown = computed(() => !!this.text() && !this.searchable());
  readonly inputId = `project-search-${++nextId}`;
  readonly hintId = `${this.inputId}-hint`;

  focus(): void {
    this.box().nativeElement.focus();
  }

  submit(): void {
    if (!this.searchable()) {
      return;
    }
    const queryParams: Record<string, string> = { q: this.text().trim() };
    if (this.type()) {
      queryParams['type'] = this.type()!;
    }
    if (this.from()) {
      queryParams['from'] = this.from()!;
    }
    void this.router.navigate(['/projects', this.projectName(), 'search'], { queryParams });
  }
}
