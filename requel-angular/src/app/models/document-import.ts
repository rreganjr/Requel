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

/** #619: APPLIED is set by an apply that kept the session, never by a reviewer, and is final. */
export type ImportDecision = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'APPLIED';

/**
 * #511: EXTRACT reads requirements a document states; PROPOSE drafts them from a rough idea.
 * #587: MODEL proposes a C4 model from the project's requirements.
 */
export type ImportMode = 'EXTRACT' | 'PROPOSE' | 'MODEL';

/** The entity types an import creates, in the order they are applied. */
export const IMPORT_ENTITY_TYPES = ['Actor', 'GlossaryTerm', 'Goal', 'Story', 'UseCase',
  'SolutionElement', 'ModelRelationship'] as const;
export type ImportEntityType = typeof IMPORT_ENTITY_TYPES[number];

/** #587: the types a model proposal creates. */
export const MODEL_ENTITY_TYPES: readonly string[] = ['SolutionElement', 'ModelRelationship'];

export const IMPORT_TYPE_LABELS: Record<string, string> = {
  Actor: 'Actors', GlossaryTerm: 'Glossary terms', Goal: 'Goals', Story: 'Stories', UseCase: 'Use cases',
  SolutionElement: 'Solution elements', ModelRelationship: 'Relationships',
};

/** #587: a proposed relationship's end, by name. */
export interface ImportEnd {
  type: 'Actor' | 'SolutionElement';
  name: string;
}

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
  /** #587: an element's kind, SYSTEM or CONTAINER. */
  kind?: 'SYSTEM' | 'CONTAINER';
  /** #587: a container's system, by name. */
  parent?: string | null;
  technology?: string | null;
  external?: boolean;
  /** #587: a relationship's ends. */
  from?: ImportEnd;
  to?: ImportEnd;
  /** #587: the use cases a relationship realizes, by name. */
  useCases?: string[];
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
  /** #718: what that entity has besides its name and text: storyType, primaryActor and steps. */
  matchedPayload?: Partial<ImportPayload> | null;
  /** #718: an update leaves the use case's steps as they are. */
  stepsKept?: boolean;
  /** #718: what an update does with the use case's steps, and why; null unless both have some. */
  stepsNote?: string | null;
  decision: ImportDecision;
  /** After an apply: CREATED, UPDATED, UNCHANGED, CONFLICT, AMBIGUOUS, REFUSED or FAILED. */
  applyStatus: string | null;
  applyMessage: string | null;
  appliedEntityId: number | null;
  /** #511: for an inferred proposal, the assumption the model made. */
  assumption?: string | null;
  /** #511: no words of the idea or document back the candidate; the model inferred it. */
  inferred?: boolean;
  /** #587: why a proposed element or relationship is needed. */
  reason?: string | null;
  /** #587: the keys of the requirements it comes from. */
  sources?: string[];
  /** #587: false when a cited key isn't in the requirements the model was sent. */
  sourcesFound?: boolean;
  /** #587: what no requirement states: 'element', 'technology'. */
  invented?: string[];
  /** #609: it matches an entity this source already gave, from the same passage: applying changes nothing. */
  unchanged?: boolean;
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
  /** #511: EXTRACT for a document, PROPOSE for an idea; #587 MODEL for a proposed model. */
  mode?: ImportMode;
  /** #614: of the pending candidates, those that would change nothing (shown Unchanged). */
  unchangedPending?: number;
  /** #614: of the accepted candidates not applied yet, those that would change nothing. */
  unchangedAccepted?: number;
  /** #619: candidates an apply is done with; they aren't in {@code accepted}. */
  applied?: number;
  /** #619: of the accepted candidates, those an apply left in conflict, ambiguous, refused or failed. */
  unresolved?: number;
}

export interface ApplyDocumentImportResultDto {
  sessionId: number;
  /** Kept when a candidate is left in conflict or ambiguous, or (#619) with anything left to do. */
  sessionKept: boolean;
  /** #619: how many candidates of a kept session are left to review, apply again or resolve. */
  remaining?: number;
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

/** #619: what a session has left to do. An unchanged candidate (#614) waits on nothing. */
export interface ImportWork {
  toReview: number;
  /** Included and never applied. */
  toApply: number;
  /** Included, and the last apply left it in conflict, ambiguous, refused or failed. */
  toResolve: number;
}

export function importWork(s: ImportSessionDto): ImportWork {
  const toResolve = s.unresolved ?? 0;
  return {
    toReview: Math.max(0, s.pending - (s.unchangedPending ?? 0)),
    toApply: Math.max(0, s.accepted - (s.unchangedAccepted ?? 0) - toResolve),
    toResolve,
  };
}

/** #619: whether an apply is done with the candidate, so it isn't decided or applied again. */
export function isApplied(c: ImportCandidateDto): boolean {
  return c.decision === 'APPLIED' || c.applyStatus === 'CREATED' || c.applyStatus === 'UPDATED'
    || c.applyStatus === 'UNCHANGED';
}

/** What a candidate applies: the edit if there is one. */
export function effectivePayload(c: ImportCandidateDto): ImportPayload {
  return c.editedPayload ?? c.payload;
}
