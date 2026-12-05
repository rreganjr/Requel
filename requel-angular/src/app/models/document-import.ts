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

/** #503: where a document import stands. */
export type ImportStatus = 'EXTRACTING' | 'READY' | 'FAILED' | 'APPLIED';

export type ImportDecision = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** #511: EXTRACT reads requirements a document states; PROPOSE drafts them from a rough idea. */
export type ImportMode = 'EXTRACT' | 'PROPOSE';

/** The entity types an import creates, in the order they are applied. */
export const IMPORT_ENTITY_TYPES = ['Actor', 'GlossaryTerm', 'Goal', 'Story', 'UseCase'] as const;
export type ImportEntityType = typeof IMPORT_ENTITY_TYPES[number];

export const IMPORT_TYPE_LABELS: Record<string, string> = {
  Actor: 'Actors', GlossaryTerm: 'Glossary terms', Goal: 'Goals', Story: 'Stories', UseCase: 'Use cases',
};

export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  EXTRACTING: 'Extracting', READY: 'Ready for review', FAILED: 'Failed', APPLIED: 'Applied, conflicts left',
};

/** A use case step as extracted. */
export interface ImportStep {
  name: string;
  actorRole?: 'PRIMARY_ACTOR' | 'SYSTEM' | null;
}

/** What an import candidate creates: name, text, and the type's own fields. */
export interface ImportPayload {
  name: string;
  text?: string;
  storyType?: 'Success' | 'Failure';
  primaryActor?: string;
  steps?: ImportStep[];
  actors?: string[];
  goals?: string[];
  [key: string]: unknown;
}

export interface ImportCandidateDto {
  id: number;
  ordinal: number;
  entityType: string;
  name: string;
  payload: ImportPayload;
  /** The reviewer's edit, applied in place of the payload. */
  editedPayload: ImportPayload | null;
  fragment: string;
  sourceExcerpt: string | null;
  /** False when the excerpt isn't in the document: the model may have invented the candidate. */
  excerptFound: boolean;
  /** The existing entity the candidate updates (matched by name). */
  matchedEntityId: number | null;
  matchedEntityName: string | null;
  matchedEntityText: string | null;
  decision: ImportDecision;
  /** After an apply: CREATED, UPDATED, UNCHANGED, CONFLICT, AMBIGUOUS, REFUSED or FAILED. */
  applyStatus: string | null;
  applyMessage: string | null;
  appliedEntityId: number | null;
  /** #511: for an inferred proposal, the assumption the model made. */
  assumption?: string | null;
  /** #511: no words of the idea or document back the candidate; the model inferred it. */
  inferred?: boolean;
}

export interface ImportSessionDto {
  id: number;
  projectName: string;
  sourceTitle: string;
  fileName: string | null;
  mediaType: string;
  status: ImportStatus;
  errorSummary: string | null;
  createdBy: string | null;
  dateCreated: string;
  dateUpdated: string;
  candidateCount: number;
  accepted: number;
  rejected: number;
  pending: number;
  warnings: string[];
  candidates: ImportCandidateDto[];
  /** #511: EXTRACT for a document, PROPOSE for an idea. */
  mode?: ImportMode;
}

export interface ApplyDocumentImportResultDto {
  sessionId: number;
  /** Kept when a candidate is left in conflict or ambiguous. */
  sessionKept: boolean;
  created: number;
  updated: number;
  unchanged: number;
  conflicts: number;
  ambiguous: number;
  refused: number;
  failed: number;
  candidates: ImportCandidateDto[];
}

export interface ImportAvailabilityDto {
  available: boolean;
  reason: string | null;
  maxUploadBytes: number;
  maxTextChars: number;
  mediaTypes: string[];
}

/** What a candidate applies: the edit if there is one. */
export function effectivePayload(c: ImportCandidateDto): ImportPayload {
  return c.editedPayload ?? c.payload;
}
