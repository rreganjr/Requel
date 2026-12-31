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
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * #641: the tabs of Admin's Tags page. Each tab is at the address it had when it was a page of its own,
 * /global-tags and /tag-categories.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tags-tabs',
  standalone: true,
  imports: [RouterLink],
  template: `
    <nav class="rq-tabs" aria-label="Tags views" data-testid="tags-tabs">
      <a routerLink="/global-tags" [attr.aria-current]="tab() === 'tags' ? 'page' : null" data-testid="tags-tab-tags">Global tags</a>
      <a routerLink="/tag-categories" [attr.aria-current]="tab() === 'categories' ? 'page' : null"
         data-testid="tags-tab-categories">Tag categories</a>
    </nav>
  `,
  styles: [`.rq-tabs { margin-top: 0; }`],
})
export class TagsTabsComponent {
  readonly tab = input.required<'tags' | 'categories'>();
}

/** The line under the title on both tabs. */
export const TAGS_DESCRIPTION = 'Manage tags and category rules shared across projects.';
