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
import { ReviewDto } from './review';
import { EntityReferenceDto } from './entity-reference';

export interface GoalDto {
  id: number;
  version: number;
  name: string;
  text: string;
  createdBy: string | null;
  relationsFromThisGoal: GoalRelationDto[] | null;
  relationsToThisGoal: GoalRelationDto[] | null;
  referencedBy: EntityReferenceDto[] | null;
  /** #501: the review status and approval. */
  review?: ReviewDto | null;
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
}

export interface GoalRelationDto {
  id: number;
  version: number;
  goalId: number;
  goalName: string;
  /** #648: the related goal's key, for the link to it. */
  goalKey?: string | null;
  /** A GoalRelationType name; its labels come from {@link GoalRelationTypeDto} (#257). */
  relationType: string;
}

/**
 * One goal relation type, served by GET /api/projects/goal-relation-types so the editor never
 * keeps its own copy of the vocabulary (#257).
 */
export interface GoalRelationTypeDto {
  /** The name sent as EditGoalRelation.relationType, e.g. 'DependsOn'. */
  value: string;
  /** Display name read from the from goal's side, e.g. 'Depends on'. */
  label: string;
  description: string;
  /** True when the relation holds in both directions. */
  symmetric: boolean;
  /** Display name read from the to goal's side, e.g. 'Required by'. */
  inverseLabel: string;
}
