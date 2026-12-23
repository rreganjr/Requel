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

/**
 * A two-part traceability coverage bar (#615, #617): the items with no reported gap, then the ones
 * with one, in proportion. Decoration for a count shown in words beside it, so it is hidden from
 * assistive technology.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-coverage-bar',
  standalone: true,
  host: { 'aria-hidden': 'true' },
  template: `
    @if (eligible() > gaps()) {
      <span class="seg-ok" [style.flex-grow]="eligible() - gaps()"></span>
    }
    @if (gaps() > 0) {
      <span class="seg-gap" [style.flex-grow]="gaps()"></span>
    }
  `,
  styles: [`
    :host { display: flex; gap: 2px; height: 6px; }
    span { flex: 1 1 0; min-width: 4px; border-radius: 2px; }
    .seg-ok { background: var(--rq-coverage-ok); }
    .seg-gap { background: var(--rq-coverage-gap); }
  `],
})
export class CoverageBarComponent {
  readonly eligible = input.required<number>();
  readonly gaps = input.required<number>();
}

/** What the two colours of {@link CoverageBarComponent} mean. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-coverage-legend',
  standalone: true,
  template: `
    <span><i class="swatch seg-ok" aria-hidden="true"></i> No reported gaps</span>
    <span><i class="swatch seg-gap" aria-hidden="true"></i> With gaps</span>
  `,
  styles: [`
    :host { display: inline-flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-3);
      color: var(--p-text-secondary-color); font-size: var(--rq-text-helper-size); }
    .swatch { display: inline-block; width: 0.65em; height: 0.65em; border-radius: 2px; }
    .seg-ok { background: var(--rq-coverage-ok); }
    .seg-gap { background: var(--rq-coverage-gap); }
  `],
})
export class CoverageLegendComponent {}
