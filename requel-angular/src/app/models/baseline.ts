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

/** #500: what took a baseline. */
export type BaselineTrigger = 'MANUAL' | 'DAILY' | 'PRE_IMPORT';

/** #500: a stored copy of a project's XML export. */
export interface BaselineDto {
  id: number;
  /** Null for an automatic baseline nobody has named. */
  name: string | null;
  trigger: BaselineTrigger;
  /** Who took it; null for the daily job. */
  createdBy: string | null;
  createdAt: string;
  /** The Emit fingerprint (#275) of the project when it was taken. */
  contentFingerprint: string | null;
  /** The gzipped size of the stored export. */
  sizeBytes: number;
}

export interface BaselineRefDto {
  id: number;
  name: string | null;
  createdAt: string;
}

export type TextSegmentOp = 'EQUAL' | 'ADDED' | 'REMOVED';

export interface TextSegmentDto {
  op: TextSegmentOp;
  text: string;
}

export type EntityChange = 'ADDED' | 'REMOVED' | 'CHANGED';

export interface EntityChangeDto {
  type: string;
  id: number;
  name: string | null;
  /** #648: the entity's key, for the link to it. */
  entityKey?: string | null;
  change: EntityChange;
  nameDiff: TextSegmentDto[];
  textDiff: TextSegmentDto[];
  linksAdded: EntityReferenceDto[];
  linksRemoved: EntityReferenceDto[];
  reviewStatusFrom: string | null;
  reviewStatusTo: string | null;
}

export type IssueChange = 'OPENED' | 'RESOLVED' | 'REOPENED' | 'REMOVED';

export interface IssueChangeDto {
  id: number;
  text: string | null;
  change: IssueChange;
  on: EntityReferenceDto[];
}

/** #500: what changed from one baseline to another, or to now (`to` null). */
export interface BaselineDiffDto {
  from: BaselineRefDto;
  to: BaselineRefDto | null;
  entities: EntityChangeDto[];
  issues: IssueChangeDto[];
}

/** The entity types in the order a diff lists them, with how each reads as a heading. */
export const BASELINE_DIFF_TYPES: readonly { type: string; label: string }[] = [
  { type: 'Goal', label: 'Goals' },
  { type: 'Story', label: 'Stories' },
  { type: 'Actor', label: 'Actors' },
  { type: 'UseCase', label: 'Use cases' },
  { type: 'Scenario', label: 'Scenarios' },
  { type: 'Step', label: 'Steps' },
  { type: 'GlossaryTerm', label: 'Glossary terms' },
  { type: 'Stakeholder', label: 'Stakeholders' },
];

export const BASELINE_TRIGGER_LABELS: Readonly<Record<BaselineTrigger, string>> = {
  MANUAL: 'Manual',
  DAILY: 'Daily',
  PRE_IMPORT: 'Before import',
};

/** How a review status reads (#501's statuses). */
export const REVIEW_STATUS_LABELS: Readonly<Record<string, string>> = {
  Draft: 'Draft',
  InReview: 'In review',
  Approved: 'Approved',
};
