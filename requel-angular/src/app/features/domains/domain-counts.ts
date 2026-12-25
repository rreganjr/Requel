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
import { DomainSummaryDto } from '../../models/domain';

/** #644: how much a domain brings at first: its starter items and the questions it asks. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-counts',
  standalone: true,
  template: `
    <span><strong>{{ domain().starterItemCount }}</strong> starter {{ domain().starterItemCount === 1 ? 'item' : 'items' }}</span>
    <span><strong>{{ domain().initialQuestionCount }}</strong> initial {{ domain().initialQuestionCount === 1 ? 'question' : 'questions' }}</span>
  `,
  styles: [`
    :host { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-4); color: var(--p-text-secondary-color); }
    strong { color: var(--p-text-color); }
  `],
})
export class DomainCountsComponent {
  readonly domain = input.required<DomainSummaryDto>();
}
