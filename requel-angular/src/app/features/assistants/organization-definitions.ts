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
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { definitionsPath } from '../../models/assistant-definition';
import { ListPageComponent } from '../../shared/list-page';
import { listCommands, openedFromList } from '../../shared/list-return';
import { DefinitionListComponent } from './definition-list';

/**
 * #370: an organization's AI definitions, at /organizations/:name/definitions: what every project in it
 * starts from. SystemAdmin only, by the route's guard.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-organization-definitions',
  standalone: true,
  imports: [ListPageComponent, DefinitionListComponent, RouterLink],
  template: `
    <app-list-page title="AI definitions" layout="open" [showSearch]="false">
      <a before class="rq-action-link back" [routerLink]="back.commands" [queryParams]="back.queryParams" [state]="{ returning: true }"
         data-testid="organization-definitions-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Organizations
      </a>
      <p summary class="rq-display-text" data-testid="definitions-organization">
        The definitions every project in {{ name() }} starts from. A project can still customize or switch off each one.
      </p>
      <a actions class="p-button" [routerLink]="newDefinition()" data-testid="definitions-new">
        <i class="pi pi-plus" aria-hidden="true"></i> New definition
      </a>
      @for (organization of [name()]; track organization) {
        <app-definition-list [scope]="{ kind: 'organization', name: organization }" />
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .back { margin-bottom: var(--rq-space-3); }
  `],
})
export class OrganizationDefinitionsComponent {
  readonly name = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('name') ?? '')), { initialValue: '' });
  /** #641: the organizations as they were filtered when this one was opened. */
  protected readonly back: { commands: string[]; queryParams?: Params } =
    openedFromList(inject(Router), '', 'organizations', '') ?? { commands: listCommands('', 'organizations', '') };
  readonly newDefinition = computed(() => [...definitionsPath({ kind: 'organization', name: this.name() }), 'new']);
}
