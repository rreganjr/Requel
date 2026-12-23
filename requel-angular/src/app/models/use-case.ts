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
import { GoalDto } from './goal';
import { ActorDto } from './actor';
import { StoryDto } from './story';
import { ScenarioDto } from './scenario';
import { RelationshipSummaryDto } from './model-relationship';

export interface UseCaseDto {
  id: number;
  version: number;
  name: string;
  text: string | null;
  primaryActorName: string | null;
  createdBy: string | null;
  scenarioId: number | null;
  scenarioName: string | null;
  /** #648: the primary scenario's key, for the link to it. */
  scenarioKey?: string | null;
  scenarioStepCount: number | null;
  goals: GoalDto[] | null;
  actors: ActorDto[] | null;
  stories: StoryDto[] | null;
  additionalScenarios: ScenarioDto[] | null;
  /** #501: the review status and approval. */
  review?: ReviewDto | null;
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
  /** #583: the relationships that cite this use case as realized; absent when there are none. */
  relationships?: RelationshipSummaryDto[] | null;
}

export interface EditUseCaseInput {
  projectName: string;
  useCaseId: number | null;
  name: string;
  text: string | null;
  primaryActorName: string | null;
  version: number | null;
}
