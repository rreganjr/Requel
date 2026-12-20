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
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { DOMAIN_ENTITY_GROUPS, DomainEntitiesDto } from '../../models/domain';
import { AppChipComponent } from '../../shared/app-chip';

/** #514: a domain's entities, grouped by type: its base set, or what one option adds. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-entities',
  standalone: true,
  imports: [AppChipComponent],
  template: `
    @for (group of groups; track group.key) {
      @if (entities[group.key].length > 0) {
        <div class="group" [attr.data-testid]="testid + '-' + group.key">
          <span class="group-label">{{ group.label }}</span>
          <ul>
            @for (e of entities[group.key]; track e.id) {
              <li [attr.data-testid]="testid + '-entity-' + e.id">
                <span class="entity-name">{{ e.name }}</span>
                @for (tag of e.tags; track tag) {
                  <app-chip [label]="tag" [tone]="tag === 'constraint' ? 'warning' : 'neutral'" />
                }
                @if (e.text) {
                  <span class="entity-text">{{ e.text }}</span>
                }
                @if (e.steps.length > 0) {
                  <ol class="steps">
                    @for (step of e.steps; track $index) {
                      <li>{{ step }}</li>
                    }
                  </ol>
                }
              </li>
            }
          </ul>
        </div>
      }
    }
  `,
  styles: [`
    .group { margin: 0 0 0.5rem; }
    .group-label { font-weight: 600; font-size: 0.875rem; }
    ul { margin: 0.25rem 0 0; padding-left: 1.25rem; }
    li { margin: 0 0 0.25rem; }
    .entity-name { margin-right: 0.5rem; }
    .entity-text { display: block; color: var(--p-text-muted-color); font-size: 0.875rem; }
    .steps { margin: 0.25rem 0 0; padding-left: 1.25rem; font-size: 0.875rem; }
  `]
})
export class DomainEntitiesComponent {
  @Input({ required: true }) entities!: DomainEntitiesDto;
  @Input() testid = 'domain-entities';
  readonly groups = DOMAIN_ENTITY_GROUPS;
}
