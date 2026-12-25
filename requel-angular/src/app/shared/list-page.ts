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
import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { InputText } from '@openng/optimus-ui/inputtext';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { PageHeaderComponent } from './page-header';
import { AppCardComponent } from './app-card';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-list-page',
  standalone: true,
  host: { '[class.lp-fill]': 'fill', '[class.lp-open]': "layout === 'open'" },
  imports: [NgTemplateOutlet, PageHeaderComponent, InputText, IconField, InputIcon, AppCardComponent],
  template: `
    <div class="list-page-wrap">
      <ng-content select="[before]" />
      <div class="page-header">
        <div [class.rq-display]="layout === 'open'">
          <app-page-header [title]="title" [eyebrow]="eyebrow" />
          @if (description) { <p class="rq-display-text">{{ description }}</p> }
          <ng-content select="[summary]" />
        </div>
        <div class="page-actions">
          <ng-content select="[actions]" />
        </div>
      </div>
      @if (showSearch) {
        <div class="list-toolbar">
          <p-iconfield>
            <p-inputicon styleClass="pi pi-search" />
            <input pInputText [value]="searchText" [placeholder]="searchPlaceholder"
                   [attr.aria-label]="searchAriaLabel || searchPlaceholder"
                   (input)="search.emit($any($event.target).value)" />
          </p-iconfield>
        </div>
      }
      @if (layout === 'open') {
        <ng-container [ngTemplateOutlet]="body" />
      } @else {
        <app-card [fill]="fill"><ng-container [ngTemplateOutlet]="body" /></app-card>
      }
      <ng-template #body><ng-content /></ng-template>
    </div>
  `,
  // Compact, consistent list-page toolbar (issue #127): the title/actions row
  // and the search toolbar share the same token-driven spacing so density and
  // action placement match across migrated list pages (Goals, Stories, …).
  styles: [`
    .page-header {
      display: flex; justify-content: space-between; align-items: center;
      gap: var(--rq-space-4); margin-bottom: var(--rq-space-4);
    }
    .page-actions { display: flex; align-items: center; gap: var(--rq-space-2); }
    .list-toolbar {
      display: flex; align-items: center; gap: var(--rq-space-2);
      margin-bottom: var(--rq-space-4);
    }
    /* #632: the project pages' layout, with a large title and the content on the page itself. */
    :host.lp-open .page-header { flex-wrap: wrap; margin-bottom: var(--rq-space-6); }
    :host.lp-open .page-actions { flex-wrap: wrap; }
    /* Fill mode (#221): page + wrap flex-column so the card can claim height. */
    :host.lp-fill { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
    :host.lp-fill .list-page-wrap { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
  `]
})
export class ListPageComponent {
  @Input() title = '';
  /** Optional context line (project name / artifact type) shown above the title. */
  @Input() eyebrow = '';
  /** A line or two under the title (#632). */
  @Input() description = '';
  /**
   * #632: `open` is the layout the project lists and project search share: a large title with the
   * view switch and the main action beside it, and the content straight on the page rather than in
   * one card. A `[before]` slot takes a link above the title, and `[summary]` a line of facts under it.
   */
  @Input() layout: 'card' | 'open' = 'card';
  @Input() showSearch = true;
  /**
   * Opt-in fill mode (#221): make the page a bounded-height flex column so the
   * card (and a scrollable table inside it) fills the viewport and scrolls its
   * own body. Forwarded to app-card. Default false = normal auto-height page.
   */
  @Input() fill = false;
  @Input() searchText = '';
  @Input() searchPlaceholder = 'Search...';
  /** Accessible name for the search box; falls back to the placeholder. Set a
   * page-specific value (e.g. "Search goals") when a list enables search (#138). */
  @Input() searchAriaLabel = '';
  @Output() search = new EventEmitter<string>();
}
