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
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppTagComponent } from '../../shared/app-tag';
import { entityRoute } from '../../shared/entity-routes';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GoalTraceDto, traceItemType } from '../../models/traceability';
import { goalStatus } from './goal-status';

/** What references one goal (#617): its use cases, the solution model behind them, and the rest. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability-goal-detail',
  standalone: true,
  imports: [RouterLink, AppTagComponent],
  template: `
    <article class="rq-panel" aria-labelledby="trace-goal-title" data-testid="trace-goal-detail">
      <header>
        <div class="goal">
          <app-tag [tone]="status().tone" [label]="status().label" data-testid="trace-goal-detail-status" />
          <h3 id="trace-goal-title" class="rq-heading" data-testid="trace-goal-title">{{ goal().name }}</h3>
          @if (goal().entityKey) {
            <code class="rq-key">{{ goal().entityKey }}</code>
          }
          <p class="meaning">{{ status().meaning }}</p>
        </div>
        <!-- #627: at the tab with the goal's own references, which links back here. -->
        <a class="rq-action-link" [routerLink]="goalLink()" [queryParams]="{ tab: 'traceability' }" data-testid="trace-open-goal">
          Open goal <i class="pi pi-arrow-right" aria-hidden="true"></i>
        </a>
      </header>
      @for (s of sections(); track s.title) {
        <section [attr.data-testid]="s.testid">
          <h4 class="rq-subheading">{{ s.title }}
            @if (s.refs.length) { <span class="count">{{ s.refs.length }}</span> }
          </h4>
          @if (s.refs.length) {
            <ul>
              @for (ref of s.refs; track ref.entityType + ref.id) {
                <li>
                  <span class="icon" aria-hidden="true"><i [class]="typeOf(ref)?.icon"></i></span>
                  <span class="ref">
                    <span class="ref-name">{{ ref.name }}</span>
                    @if (ref.entityKey) {
                      <code class="rq-key">{{ ref.entityKey }}</code>
                    }
                  </span>
                  @if (linkFor(ref); as link) {
                    <a class="rq-action-link" [routerLink]="link" data-testid="trace-detail-link"
                       [attr.aria-label]="'Open ' + typeOf(ref)?.singular + ': ' + ref.name">
                      Open {{ typeOf(ref)?.singular }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
                    </a>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="none">{{ s.none }}</p>
          }
        </section>
      }
    </article>
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: var(--rq-space-2) 0 0; padding: 0; }
    header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
      gap: var(--rq-space-2) var(--rq-space-3); }
    header, section { padding: var(--rq-space-4); }
    section { border-top: 1px solid var(--rq-card-border); }
    .goal { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; }
    h3 { margin-top: var(--rq-space-2); }
    .meaning, .none { margin: var(--rq-space-1) 0 0; color: var(--p-text-secondary-color); }
    .count { padding: 0 var(--rq-space-2); border-radius: var(--rq-radius-md); background: var(--rq-tag-neutral-bg);
      color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-sm); letter-spacing: normal; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-3);
      padding: var(--rq-space-2) 0; border-top: 1px solid var(--rq-card-border); }
    .icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 2.25rem; height: 2.25rem;
      border-radius: var(--rq-radius-md); background: var(--rq-tint-bg); color: var(--p-text-secondary-color); }
    .ref { flex: 1 1 10rem; min-width: 0; overflow-wrap: anywhere; }
    .ref-name { display: block; font-weight: var(--rq-font-weight-bold); }
  `],
})
export class TraceabilityGoalDetailComponent {
  readonly projectName = input.required<string>();
  readonly goal = input.required<GoalTraceDto>();
  /** Whether the project has a solution model; without one there is no Solution model section. */
  readonly modeled = input(false);

  readonly status = computed(() => goalStatus(this.goal()));
  readonly goalLink = computed(() => entityRoute(this.projectName(), 'Goal', this.goal().id, this.goal().entityKey));
  readonly sections = computed(() => {
    const g = this.goal();
    return [
      { title: 'Use cases', testid: 'trace-detail-use-cases', refs: g.useCases, none: 'No use cases reference this goal.' },
      ...(this.modeled() ? [{ title: 'Solution model', testid: 'trace-detail-model',
        refs: [...(g.elements ?? []), ...(g.relationships ?? [])],
        none: 'No model relationships are shown for this goal.' }] : []),
      { title: 'Other references', testid: 'trace-detail-other', refs: [...g.stories, ...g.stakeholders, ...g.actors],
        none: 'No stakeholders, actors, or stories directly reference this goal.' },
    ];
  });

  typeOf(ref: EntityReferenceDto) {
    return traceItemType(ref.entityType);
  }

  linkFor(ref: EntityReferenceDto): string[] | null {
    return entityRoute(this.projectName(), ref.entityType, ref.id ?? null, ref.entityKey);
  }
}
