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

/**
 * The gap kinds in the order they are listed: the missing link as a heading, and what to do about it
 * (#617).
 */
export const TRACE_GAP_KINDS = [
  { kind: 'GOAL_NOT_REALIZED', label: 'Goals without a story or use case', missing: 'No story or use case',
    help: 'Link each goal to a story or use case that realizes it, or tag it as a constraint.' },
  { kind: 'ACTOR_NOT_USED', label: 'Actors that nothing uses', missing: 'Not used',
    help: 'Use each actor in a story, a use case, a scenario, or a step.' },
  { kind: 'STORY_WITHOUT_GOAL', label: 'Stories without a goal', missing: 'No goal',
    help: 'Link each story to a goal it supports.' },
  { kind: 'STORY_NOT_IN_USE_CASE', label: 'Stories without a use case', missing: 'No use case',
    help: 'Add each story to a use case.' },
  { kind: 'USE_CASE_WITHOUT_GOAL', label: 'Use cases without a goal', missing: 'No goal',
    help: 'Link each use case to a goal it realizes.' },
  { kind: 'SCENARIO_NOT_IN_USE_CASE', label: 'Scenarios without a use case', missing: 'No use case',
    help: 'Add each scenario to a use case, or as a step of a scenario that is in one.' },
  { kind: 'STAKEHOLDER_WITHOUT_GOAL', label: 'Stakeholders without a goal', missing: 'No goal',
    help: 'Link each stakeholder to a goal they hold.' },
  { kind: 'USE_CASE_NOT_REALIZED', label: 'Use cases without a model relationship', missing: 'No model relationship',
    help: 'Link each use case to the model relationship that realizes it.' },
  { kind: 'ELEMENT_WITHOUT_USE_CASE', label: 'Solution elements without a use case', missing: 'No use case',
    help: 'Add a relationship to or from each element that cites a use case.' },
] as const;

export type TraceGapKind = typeof TRACE_GAP_KINDS[number]['kind'];

export function isTraceGapKind(kind: string): kind is TraceGapKind {
  return TRACE_GAP_KINDS.some(k => k.kind === kind);
}

/** #617: an entity type the traceability checks look at, or one a goal is linked to. */
export interface TraceItemType {
  entityType: string;
  /** The type as a heading, such as "Use cases". */
  label: string;
  /** One of them, as in "Open use case". */
  singular: string;
  icon: string;
}

/** #617: a type the checks look at, with what they check and the gaps they can find. */
export interface TraceCheckedType extends TraceItemType {
  checks: string;
  kinds: TraceGapKind[];
}

/** #617: the checked types, in the order Coverage lists them (the server's, too). */
export const TRACE_CHECKED_TYPES: readonly TraceCheckedType[] = [
  { entityType: 'Goal', label: 'Goals', singular: 'goal', icon: 'pi pi-flag',
    checks: 'Realization by a story or use case', kinds: ['GOAL_NOT_REALIZED'] },
  { entityType: 'UseCase', label: 'Use cases', singular: 'use case', icon: 'pi pi-sitemap',
    checks: 'Goal links and model relationships', kinds: ['USE_CASE_WITHOUT_GOAL', 'USE_CASE_NOT_REALIZED'] },
  { entityType: 'SolutionElement', label: 'Solution elements', singular: 'solution element', icon: 'pi pi-box',
    checks: 'Use case links through model relationships', kinds: ['ELEMENT_WITHOUT_USE_CASE'] },
  { entityType: 'Stakeholder', label: 'Stakeholders', singular: 'stakeholder', icon: 'pi pi-users',
    checks: 'Goal links for non-assistant stakeholders', kinds: ['STAKEHOLDER_WITHOUT_GOAL'] },
  { entityType: 'Actor', label: 'Actors', singular: 'actor', icon: 'pi pi-user',
    checks: 'Used in project requirements', kinds: ['ACTOR_NOT_USED'] },
  { entityType: 'Scenario', label: 'Scenarios', singular: 'scenario', icon: 'pi pi-list-check',
    checks: 'Reached from a use case', kinds: ['SCENARIO_NOT_IN_USE_CASE'] },
  { entityType: 'Story', label: 'Stories', singular: 'story', icon: 'pi pi-book',
    checks: 'Goal and use case links', kinds: ['STORY_WITHOUT_GOAL', 'STORY_NOT_IN_USE_CASE'] },
];

const RELATIONSHIP_TYPE: TraceItemType = { entityType: 'ModelRelationship', label: 'Relationships',
  singular: 'relationship', icon: 'pi pi-share-alt' };

export function traceItemType(entityType: string): TraceItemType | undefined {
  return [...TRACE_CHECKED_TYPES, RELATIONSHIP_TYPE].find(t => t.entityType === entityType);
}

/** #617: one type's coverage as a page shows it: counted, nothing of the type to check, or not in the response. */
export interface CoverageRow {
  type: TraceCheckedType;
  state: 'counted' | 'none' | 'unknown';
  eligible: number;
  gaps: number;
}

/**
 * #615, #617: the summary's counts by type, in the order of {@link TRACE_CHECKED_TYPES}. Solution
 * elements are left out of a project that has none: there is no model to check.
 */
export function coverageRows(counts: readonly TraceabilityCoverageDto[]): CoverageRow[] {
  return TRACE_CHECKED_TYPES
    .map((type): CoverageRow => {
      const count = counts.find(c => c.entityType === type.entityType);
      return { type, eligible: count?.eligibleCount ?? 0, gaps: count?.withGapsCount ?? 0,
        state: !count ? 'unknown' : count.eligibleCount > 0 ? 'counted' : 'none' };
    })
    .filter(row => !(row.type.entityType === 'SolutionElement' && row.state === 'none'));
}
