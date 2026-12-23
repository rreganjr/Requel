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
import { EntityReferenceDto } from './entity-reference';

/** #497: one goal's row in the traceability matrix; each list is sorted by name. */
export interface GoalTraceDto {
  id: number;
  name: string;
  /** Whether a story or a use case references the goal. */
  realized: boolean;
  /** #609: REALIZED, THROUGH_REFINING_GOALS, CONSTRAINT or NOT_REALIZED (the only one that is a gap). */
  status?: 'REALIZED' | 'THROUGH_REFINING_GOALS' | 'CONSTRAINT' | 'NOT_REALIZED';
  stakeholders: EntityReferenceDto[];
  actors: EntityReferenceDto[];
  stories: EntityReferenceDto[];
  useCases: EntityReferenceDto[];
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
  /** #586: the solution elements at either end of a relationship citing one of the goal's use cases. */
  elements?: EntityReferenceDto[];
  /** #586: the relationships citing one of the goal's use cases. */
  relationships?: EntityReferenceDto[];
}

/** #497: one requirement nothing traces to or from. */
export interface TraceGapDto {
  kind: TraceGapKind;
  entity: EntityReferenceDto;
}

/** #497: every goal with what references it, and the gaps in kind order. */
export interface TraceabilityDto {
  goals: GoalTraceDto[];
  gaps: TraceGapDto[];
  /** #586: whether the project has any solution element. */
  modeled?: boolean;
}

/** #615: how much of one entity type traces; an entity with several gaps counts once. */
export interface TraceabilityCoverageDto {
  /** An entity type such as `Goal` or `SolutionElement`. */
  entityType: string;
  /** How many entities of the type the checks look at. */
  eligibleCount: number;
  /** How many of those have at least one gap. */
  withGapsCount: number;
}

/** The gap kinds in the order they are listed, with their headings. */
export const TRACE_GAP_KINDS = [
  { kind: 'GOAL_NOT_REALIZED', label: 'Goals no story or use case realizes' },
  { kind: 'ACTOR_NOT_USED', label: 'Actors nothing uses' },
  { kind: 'STORY_WITHOUT_GOAL', label: 'Stories with no goal' },
  { kind: 'STORY_NOT_IN_USE_CASE', label: 'Stories in no use case' },
  { kind: 'USE_CASE_WITHOUT_GOAL', label: 'Use cases with no goal' },
  { kind: 'SCENARIO_NOT_IN_USE_CASE', label: 'Scenarios no use case reaches' },
  { kind: 'STAKEHOLDER_WITHOUT_GOAL', label: 'Stakeholders with no goal' },
  { kind: 'USE_CASE_NOT_REALIZED', label: 'Use cases no relationship realizes' },
  { kind: 'ELEMENT_WITHOUT_USE_CASE', label: 'Solution elements that realize no use case' },
] as const;

export type TraceGapKind = typeof TRACE_GAP_KINDS[number]['kind'];
