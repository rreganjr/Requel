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

/** #611: a person, or another system or organization the solution works with. */
export type ActorKind = 'PERSON' | 'SYSTEM';

export const ACTOR_KIND_LABELS: Record<ActorKind, string> = { PERSON: 'Person', SYSTEM: 'System' };

/** The icon for each kind; a system has the one the Model page gives systems. */
export const ACTOR_KIND_ICONS: Record<ActorKind, string> = { PERSON: 'pi pi-user', SYSTEM: 'pi pi-server' };

/** #630: a use case or story the actor is in. It can be both the primary actor and an additional one. */
export interface ActorUseDto {
  entityType: 'UseCase' | 'Story';
  id: number;
  name: string;
  entityKey: string | null;
  primary: boolean;
  additional: boolean;
}

export interface ActorDto {
  id: number;
  version: number;
  name: string;
  text: string | null;
  createdBy: string | null;
  goals: EntityReferenceDto[] | null;
  referencedByUseCases: EntityReferenceDto[] | null;
  referencedByStories: EntityReferenceDto[] | null;
  /** #501: the review status and approval. */
  review?: ReviewDto | null;
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
  /** #611: absent where a DTO is built without it; a person then. */
  kind?: ActorKind | null;
  /** #630: the use cases, then the stories, it is in, each by name; only on the detail read. */
  uses?: ActorUseDto[] | null;
  /** #630: how many use cases and stories that is, on the list and the detail read. */
  useCaseCount?: number | null;
  storyCount?: number | null;
}

/** #630: "2 use cases · 1 story", with a goal count in front when one is given; '' for none at all. */
export function actorUsage(useCases: number, stories: number, goals = 0): string {
  return [[goals, 'goal', 'goals'], [useCases, 'use case', 'use cases'], [stories, 'story', 'stories']]
    .filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(' · ');
}
