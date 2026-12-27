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
import { ReviewSummaryDto } from './review';
export interface ProjectDto {
  id: number;
  version: number;
  name: string;
  description: string | null;
  organizationName: string | null;
  createdBy: string | null;
  status: string | null;
  stakeholderCount: number;
  goalCount: number;
  storyCount: number;
  actorCount: number;
  useCaseCount: number;
  scenarioCount: number;
  /** Plain steps; scenarios used as steps are counted as scenarios (#505). */
  stepCount: number;
  glossaryTermCount: number;
  reportGeneratorCount: number;
  /** Words in the project's own dictionary (issue #319); installation words are not counted. */
  dictionaryWordCount: number;
  /** True when the current user holds Project[Delete] on this project (server-computed, #241). */
  canDelete: boolean;
  /** #501: review status counts; on the single-project read only. */
  reviewSummary?: ReviewSummaryDto | null;
  /** #584: the solution model's size; absent from older servers. */
  solutionElementCount?: number;
  modelRelationshipCount?: number;
  /** #678: when anyone last changed the project; on the reads, not on a command's result. */
  lastActivityAt?: string | null;
}

export interface ProjectPermissions {
  isStakeholder: boolean;
  canCreateProjects: boolean;
  permissions: Record<string, string[]>;
}

export interface ProjectTreeNode {
  id?: number;
  type: string;
  name: string;
  children?: ProjectTreeNode[];
  /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
  entityKey?: string | null;
}
