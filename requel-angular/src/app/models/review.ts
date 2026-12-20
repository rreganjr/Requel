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

/** #501: where a reviewable stands. */
export type ReviewStatus = 'Draft' | 'InReview' | 'Approved';

/** The entity types that carry a review status, as the commands and permissions name them. */
export type ReviewableType = 'Goal' | 'Story' | 'UseCase' | 'Scenario' | 'Actor' | 'GlossaryTerm'
  | 'SolutionElement' | 'ModelRelationship';

export const REVIEWABLE_TYPES: readonly ReviewableType[] =
  ['Goal', 'Story', 'UseCase', 'Scenario', 'Actor', 'GlossaryTerm', 'SolutionElement', 'ModelRelationship'];

/** Display labels for a status. */
export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  Draft: 'Draft',
  InReview: 'In review',
  Approved: 'Approved',
};

/** An open must-resolve issue that blocks Approve, and what it is on (a scenario's step, say). */
export interface BlockingIssueDto {
  issueId: number;
  text: string;
  entityType: string;
  entityId: number;
  entityName: string;
}

/** #501: a goal's, story's, use case's, scenario's, actor's or term's review status and approval. */
export interface ReviewDto {
  status: ReviewStatus;
  /** The approver's display name; absent when not approved or the approver is unknown here. */
  approvedBy?: string | null;
  approvedAt?: string | null;
  changedSinceApproval: boolean;
  /** On the detail read only. */
  blockingIssues?: BlockingIssueDto[] | null;
}

/** #501: per reviewable type, how many are in each status, for the project overview. */
export interface ReviewTypeCountsDto {
  entityType: ReviewableType;
  draft: number;
  inReview: number;
  approved: number;
  changedSinceApproval: number;
}

export interface ReviewSummaryDto {
  types: ReviewTypeCountsDto[];
}

/** What the review commands return: the entity's own DTO, of which the editor needs these. */
export interface ReviewedEntity {
  id: number;
  version: number;
  review?: ReviewDto | null;
}
