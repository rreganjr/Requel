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
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AddDomainResultDto } from '../../models/domain';

function count(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

/**
 * #644: what adding or updating a domain did, with the way to its questions. It takes the focus, since
 * the button that did it is gone.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-outcome',
  standalone: true,
  imports: [RouterLink],
  host: { tabindex: '-1', role: 'status', 'data-testid': 'domain-outcome' },
  template: `
    <p class="title">{{ title() }}</p>
    @if (result().outcome !== 'UNCHANGED') { <p data-testid="domain-outcome-counts">{{ counts() }}</p> }
    <a class="rq-action-link" [routerLink]="['/projects', projectName(), 'open-issues']" data-testid="domain-outcome-issues">
      {{ result().questionsRaised > 0 ? 'Answer them in Open Issues' : 'View Open Issues' }}
      <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
  `,
  styles: [`
    :host { display: block; margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4);
      border-radius: var(--rq-radius-md); background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg);
      overflow-wrap: anywhere; }
    :host(:focus-visible) { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color);
      outline-offset: var(--rq-focus-ring-offset); }
    p { margin: 0; }
    .title { font-weight: var(--rq-font-weight-bold); }
    .rq-action-link { color: inherit; text-decoration: underline; }
  `],
})
export class DomainOutcomeComponent {
  readonly projectName = input.required<string>();
  readonly result = input.required<AddDomainResultDto>();

  readonly title = computed(() => {
    const r = this.result();
    return r.outcome === 'ADDED' ? `Added ${r.name} version ${r.version}.`
      : r.outcome === 'UPDATED' ? `Updated ${r.name} from version ${r.previousVersion} to version ${r.version}.`
      : `This project already has ${r.name} version ${r.version}.`;
  });
  readonly counts = computed(() => {
    const r = this.result();
    return `${count(r.created, 'new item')}, ${count(r.linked, 'item')} matched to what the project had, and `
      + `${count(r.questionsRaised, 'new question')}.`;
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => host.nativeElement.focus());
  }
}
