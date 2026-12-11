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
/** A finding type an assistant definition may report (issue #264). */
export interface DefinitionVocabulary {
  type: string;
  description: string | null;
  /** `quality` (the default) or `extraction`. */
  category: string | null;
}

export type DefinitionKind = 'REVIEW' | 'POLICY' | 'CORPUS' | 'EXTRACT' | 'PROPOSE';

/** #503/#511: the kinds that run on an import session (a document or an idea). */
export function isImportKind(kind: DefinitionKind): boolean {
  return kind === 'EXTRACT' || kind === 'PROPOSE';
}

/** One of a project's assistant definitions, as GET /api/projects/{name}/definitions lists it. */
export interface ProjectDefinitionDto {
  key: string;
  displayName: string;
  kind: DefinitionKind;
  taskType: string;
  scope: string[];
  contextProviders: string[];
  contextBudgets: Record<string, number>;
  instructions: string;
  vocabulary: DefinitionVocabulary[];
  localOnly: boolean;
  /** BUNDLED, ORGANIZATION (#370) or PROJECT. */
  source: DefinitionSource;
  /** The content version, recorded on each run. */
  version: number;
  /** The version of the layer below that a copy was made from. */
  forkedFromVersion: number | null;
  /** The bundled key's current version; above forkedFromVersion means the bundled one is newer. */
  bundledVersion: number | null;
  /** Send back on edit, revert and delete. */
  lockVersion: number;
  /** The entity types (set kinds for a corpus analysis) it covers in the project. */
  inEffectFor: string[];
  /** The project's switch (#268); null where not read. */
  enabled: boolean | null;
  /** #370: the organization's version of the key; above forkedFromVersion, for a copy of it, means it is newer. */
  organizationVersion?: number | null;
  /** #370: the layer a copy was made from. */
  forkedFromSource?: 'BUNDLED' | 'ORGANIZATION' | null;
}

/** #370: where a definition comes from. */
export type DefinitionSource = 'BUNDLED' | 'ORGANIZATION' | 'PROJECT';

/** #370: whose definitions a page shows and writes: a project's or (SystemAdmin) an organization's. */
export interface DefinitionScope {
  kind: 'project' | 'organization';
  name: string;
}

/** #370: the route to a scope's definitions list. */
export function definitionsPath(scope: DefinitionScope): string[] {
  return scope.kind === 'organization'
    ? ['/organizations', scope.name, 'definitions']
    : ['/projects', scope.name, 'definitions'];
}

/** #370: how a definition stands in a scope: its label, whether the scope writes it, and notes. */
export interface DefinitionLayer {
  /** Bundled, Organization, Customized, This project's, This organization's. */
  label: string;
  /** The scope's own row: edit it, and revert or delete it. Otherwise Customize copies it. */
  writable: boolean;
  /** A layer below the scope's own row: revert restores it (otherwise delete). */
  hasBelow: boolean;
  /** "the bundled definition" or "the organization's definition", for the layer below. */
  below: string | null;
  /** A layer below that has moved on, or changed under a copy; null when there's nothing to say. */
  note: string | null;
}

/** #370: {@link DefinitionLayer} for `d` as the scope sees it. */
export function definitionLayer(d: ProjectDefinitionDto, scope: DefinitionScope['kind']): DefinitionLayer {
  const own: DefinitionSource = scope === 'organization' ? 'ORGANIZATION' : 'PROJECT';
  const orgVersion = d.organizationVersion ?? null;
  const writable = d.source === own;
  const orgBelow = scope === 'project' && orgVersion != null;
  const hasBelow = writable && (d.bundledVersion != null || orgBelow);
  const below = !hasBelow ? null : orgBelow ? "the organization's definition" : 'the bundled definition';
  let label: string;
  if (d.source === 'BUNDLED') {
    label = 'Bundled';
  } else if (!writable) {
    label = 'Organization';
  } else if (!hasBelow) {
    label = scope === 'organization' ? "This organization's" : "This project's";
  } else {
    label = d.forkedFromSource === 'ORGANIZATION' ? "Customized from the organization's" : 'Customized';
  }
  let note: string | null = null;
  if (writable && d.forkedFromVersion != null) {
    const from = d.forkedFromSource ?? 'BUNDLED';
    if (from === 'ORGANIZATION' && orgVersion == null) {
      note = 'The organization no longer has this definition; this copy is the project\'s own.';
    } else if (from === 'BUNDLED' && orgBelow) {
      note = `The organization now customizes this (v${orgVersion}); revert to use the organization's.`;
    } else if (from === 'ORGANIZATION' && orgVersion! > d.forkedFromVersion) {
      note = `Organization v${orgVersion} is newer`;
    } else if (from === 'BUNDLED' && d.bundledVersion != null && d.bundledVersion > d.forkedFromVersion) {
      note = `Bundled v${d.bundledVersion} is newer`;
    }
  }
  return { label, writable, hasBelow, below, note };
}

/** GET /api/projects/{name}/definitions/{key}: the definition and its bundled baseline. */
export interface DefinitionDetailDto {
  definition: ProjectDefinitionDto;
  bundled: ProjectDefinitionDto | null;
}

/** What an author writes; the server derives the task type and output schema from the kind. */
export interface DefinitionDraft {
  kind: DefinitionKind;
  key: string;
  displayName: string;
  scope: string[];
  contextProviders: string[];
  contextBudgets: Record<string, number>;
  instructions: string;
  vocabulary: DefinitionVocabulary[];
  localOnly: boolean;
}

/** The entity types a review or policy may name in its scope (server: REVIEWABLE_TYPES). */
export const REVIEWABLE_TYPES = ['Goal', 'Story', 'Actor', 'UseCase', 'Scenario', 'Step',
  'GlossaryTerm', 'SolutionElement', 'ModelRelationship'];

/** #503: what an extraction's (or #511 a proposal's) scope may name: the import session it runs on (server: EXTRACT_TARGETS). */
export const EXTRACT_TARGETS = ['ImportSession'];

/** #503: the context an extraction reads (server: EXTRACT_PROVIDERS). */
export const EXTRACT_PROVIDERS = ['import-document', 'import-existing-names'];

/** The set kinds a corpus analysis may name (server: CORPUS_SET_KINDS). */
export const CORPUS_SET_KINDS = ['PROJECT', 'GOAL', 'USE_CASE'];

/** The context a review or policy may read (server: the context provider registry). */
export const CONTEXT_PROVIDERS = ['entity', 'goal-relations', 'goal-siblings', 'goal-stakeholders',
  'usecase-scenarios', 'scenario-usecases', 'step-sequence', 'story-actors', 'actor-references',
  'glossary-related', 'project-names', 'project-glossary'];

/** The context a corpus analysis reads. */
export const CORPUS_PROVIDERS = ['corpus-index', 'corpus-candidates'];

/** The heading a definition shows under, as on the Assistants panel. */
export function kindLabel(kind: DefinitionKind): string {
  return kind === 'POLICY' ? 'Policies' : kind === 'CORPUS' ? 'Corpus analysis'
    : kind === 'EXTRACT' ? 'Document import' : kind === 'PROPOSE' ? 'Drafting from an idea'
    : 'AI review';
}

/** The risk of authoring, said wherever it is done (issue #264). */
export const DEFINITION_RISK = 'A definition is instructions a project member writes for the AI'
  + ' model. Requel still checks what comes back: the output format is fixed, findings land only'
  + ' on the entities a run analyzed, and a definition can\'t name code to run. A badly written'
  + ' one can still raise misleading issues in this project.';
