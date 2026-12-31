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
import { GoalDto, GoalRelationDto, GoalRelationTypeDto } from '../../models/goal';

/** #627: a goal related to the one on the page, and how, as read from that one's side. */
export interface RelatedGoal {
  relation: GoalRelationDto;
  /** "Refines" for the relation this goal has, "Refined by" for the one the other goal has. */
  label: string;
  /** This goal has the relation, so it can be removed here; otherwise the other goal has it. */
  own: boolean;
}

/**
 * The relations a goal has, then the ones other goals have to it. A symmetric type holds both ways, so
 * two goals that each state it are one relation: this goal's own. A type the vocabulary doesn't have
 * shows its name.
 */
export function relatedGoals(goal: GoalDto | null, types: readonly GoalRelationTypeDto[]): RelatedGoal[] {
  const typeOf = (r: GoalRelationDto) => types.find(t => t.value === r.relationType);
  const pair = (r: GoalRelationDto) => `${r.relationType}:${r.goalId}`;
  const own = goal?.relationsFromThisGoal ?? [];
  const stated = new Set(own.map(pair));
  return [
    ...own.map(r => ({ relation: r, label: typeOf(r)?.label ?? r.relationType, own: true })),
    ...(goal?.relationsToThisGoal ?? [])
      .filter(r => !(typeOf(r)?.symmetric && stated.has(pair(r))))
      .map(r => ({ relation: r, label: typeOf(r)?.inverseLabel ?? r.relationType, own: false })),
  ];
}
