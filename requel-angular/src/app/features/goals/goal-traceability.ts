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
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, viewChild } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AnnouncerService } from '../../core/announcer.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GoalDto } from '../../models/goal';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { ENTITY_ICONS, entityRoute } from '../../shared/entity-routes';
import { goalsParams, traceRoute } from '../traceability/trace-links';

/** What references a goal. Its project does as well, which the breadcrumb already says. */
export function goalReferences(goal: GoalDto | null): EntityReferenceDto[] {
  return (goal?.referencedBy ?? []).filter(r => r.entityType !== 'Project');
}

/** The type to show and to pick from: the server says which of the two kinds a stakeholder is. */
export function referenceType(r: EntityReferenceDto): string {
  return r.entityType.endsWith('Stakeholder') ? 'Stakeholder' : r.entityType;
}

/**
 * #627: a goal's Traceability tab: what references it, and the way to the same goal on the project's
 * Traceability page. That page is where realization is worked out; these are only the direct links.
 *
 * The page adds and removes the references, and then calls {@link announceAdded} or
 * {@link announceRemoved}, as it does for an `app-relationship-section`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-traceability',
  standalone: true,
  imports: [RouterLink, ButtonModule, RelationshipSectionComponent],
  template: `
    <div class="rq-item-sections" data-testid="goal-referenced-by">
      <div class="actions">
        <a class="p-button p-component p-button-outlined p-button-secondary p-button-sm" [routerLink]="projectTraceability()"
           [queryParams]="goalParams()" data-testid="goal-project-traceability">
          <i class="pi pi-external-link" aria-hidden="true"></i> Project traceability
        </a>
        @if (canEdit()) {
          <p-button #addButton label="Add reference" icon="pi pi-plus" size="small" severity="secondary"
                    [outlined]="true" data-testid="goal-add-referrer" (onClick)="add.emit()" />
        }
      </div>
      @if (total()) {
        @for (g of groups(); track g.title) {
          <app-relationship-section
            [title]="g.title" layout="rows" [items]="g.items" [canRemove]="canEdit()" [emptyText]="g.none"
            [testid]="g.testid" rowTestid="goal-referrer-row" linkTestid="goal-referrer-link" removeTestid="goal-remove-referrer"
            [rowIcon]="iconOf" [rowText]="nameOf" [rowLink]="linkOf" [rowMeta]="g.typed ? referenceType : noType"
            [removeAriaLabel]="removeLabel" [trackBy]="identity" (remove)="remove.emit($event)" />
        }
      } @else {
        <p class="rq-panel none" data-testid="goal-referenced-by-empty">
          No story, use case, actor or stakeholder references this goal yet.
        </p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--rq-space-2); }
    .none { margin: 0; padding: var(--rq-space-4); color: var(--p-text-muted-color); }
  `],
})
export class GoalTraceabilityComponent {
  private readonly announcer = inject(AnnouncerService);

  readonly projectName = input.required<string>();
  readonly goal = input.required<GoalDto>();
  readonly canEdit = input(false);

  readonly add = output<void>();
  readonly remove = output<EntityReferenceDto>();

  private readonly addButton = viewChild('addButton', { read: ElementRef<HTMLElement> });

  readonly total = computed(() => goalReferences(this.goal()).length);
  readonly groups = computed(() => {
    const refs = goalReferences(this.goal());
    const stories = refs.filter(r => r.entityType === 'Story');
    const useCases = refs.filter(r => r.entityType === 'UseCase');
    return [
      { title: 'Stories', testid: 'goal-stories', items: stories, typed: false, none: 'No story references this goal.' },
      { title: 'Use cases', testid: 'goal-use-cases', items: useCases, typed: false, none: 'No use case references this goal.' },
      { title: 'Other references', testid: 'goal-other-references', typed: true,
        items: refs.filter(r => !stories.includes(r) && !useCases.includes(r)), none: 'No actor or stakeholder references this goal.' },
    ];
  });

  readonly projectTraceability = computed(() => traceRoute(this.projectName()));
  readonly goalParams = computed<Params>(() => goalsParams(this.goal().entityKey ?? String(this.goal().id)));

  readonly referenceType = referenceType;
  readonly noType = () => null;
  readonly nameOf = (r: EntityReferenceDto) => r.name;
  readonly iconOf = (r: EntityReferenceDto) => ENTITY_ICONS[referenceType(r)] ?? '';
  readonly linkOf = (r: EntityReferenceDto) => entityRoute(this.projectName(), r.entityType, r.id, r.entityKey);
  readonly removeLabel = (r: EntityReferenceDto) => 'Remove reference from ' + r.name;
  /** Ids are per type: an actor and a stakeholder can have the same one. */
  readonly identity = (r: EntityReferenceDto) => r.entityType + ':' + r.id;

  announceAdded(name: string): void {
    this.announcer.announce('Added ' + name);
    this.focusAdd();
  }

  /** The row that had the focus is gone. */
  announceRemoved(name: string): void {
    this.announcer.announce('Removed ' + name);
    this.focusAdd();
  }

  private focusAdd(): void {
    this.addButton()?.nativeElement.querySelector('button')?.focus();
  }
}
