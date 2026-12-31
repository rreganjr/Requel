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

/** Issue #266: how a consistency review compares. CANDIDATES scans the wording (no AI); ANALYSIS asks the AI. */
export type CorpusMode = 'CANDIDATES' | 'ANALYSIS';

/** Issue #266: what a consistency review covers. */
export type CorpusSetKind = 'PROJECT' | 'GOAL' | 'USE_CASE';

/** #639: what to review: a whole project, or what hangs from one of its goals or use cases. */
export interface CorpusSet {
  projectId: number;
  set: CorpusSetKind;
  /** The goal's or the use case's key or id; null for the whole project. */
  root: string | null;
}

/** #639: the items a review would compare, each once, by type and with the root first in its own. */
export interface CorpusScopeDto {
  set: CorpusSetKind;
  root: EntityReferenceDto;
  total: number;
  groups: { entityType: string; items: EntityReferenceDto[] }[];
}

/** An item of an issue: one that has been deleted since has no name. */
export type CorpusIssueItem = Omit<EntityReferenceDto, 'name'> & { name: string | null };

/** #639: an issue a review reported, as it is now. */
export interface CorpusIssueDto {
  id: number;
  findingType: string;
  severity: string | null;
  text: string;
  mustBeResolved: boolean;
  resolved: boolean;
  /** An item has changed since, so it may no longer apply (#270). */
  stale: boolean;
  items: CorpusIssueItem[];
}

/** #639: one run of a consistency review, with its issues. */
export interface CorpusRunDto {
  runId: string;
  set: CorpusSetKind;
  /** What was reviewed; a goal or use case that has been deleted since has no name. */
  root: CorpusIssueItem;
  mode: CorpusMode;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED' | 'CANCELLED';
  createdAt: string;
  completedAt: string | null;
  summary: string | null;
  /** Why it failed, was skipped or was cancelled, or which part of it failed. */
  reason: string | null;
  /** It finished, with part of it failed. */
  partial: boolean;
  /** It failed because there is too much for one AI review. */
  tooLarge: boolean;
  /** How many issues it reported, those deleted since included; null for an older run that didn't keep them. */
  issuesFound: number | null;
  openIssues: number;
  /** The issues that still exist, open ones first. */
  issues: CorpusIssueDto[];
}
