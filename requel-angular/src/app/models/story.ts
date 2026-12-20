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

export interface StoryDto {
  id: number;
  version: number;
  name: string;
  text: string;
  storyType: 'Success' | 'Exception';
  createdBy: string | null;
  primaryActorName: string | null;
  goals: EntityReferenceDto[] | null;
  actors: EntityReferenceDto[] | null;
  referencedBy: EntityReferenceDto[] | null;
  /** #578: the scenarios that realize the story, its acceptance criteria, in order. */
  scenarios?: EntityReferenceDto[] | null;
  /** #501: the review status and approval. */
  review?: ReviewDto | null;
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
}
