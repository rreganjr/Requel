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
import { ReviewDto } from './review';

/**
 * #583: a relationship as a use case lists it: from and to are an actor or a solution element
 * (entityType "Actor" or "SolutionElement").
 */
export interface RelationshipSummaryDto {
  id: number;
  entityKey?: string | null;
  from: EntityReferenceDto;
  to: EntityReferenceDto;
  technology?: string | null;
}

/** #583, #584: a relationship as its own read returns it. */
export interface ModelRelationshipDto {
  id: number;
  version: number;
  entityKey?: string | null;
  /** The ends' label, "Customer → Web App". */
  name: string;
  text?: string | null;
  from: EntityReferenceDto;
  to: EntityReferenceDto;
  technology?: string | null;
  useCases?: EntityReferenceDto[] | null;
  createdBy?: string | null;
  review?: ReviewDto | null;
}
