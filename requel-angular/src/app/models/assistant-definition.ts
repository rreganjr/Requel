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
import { Params } from '@angular/router';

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
  /** The entity types (set kinds for a consistency review) it covers in the project. */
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

/**
 * #370: the route a scope's definitions are under: append a key, or `new`. The list itself is at
 * {@link definitionsLink}; a project's old list address leads there.
 */
export function definitionsPath(scope: DefinitionScope): string[] {
  return scope.kind === 'organization'
    ? ['/organizations', scope.name, 'definitions']
    : ['/projects', scope.name, 'definitions'];
}

/** #638: the link to a scope's definitions list: a project's is a tab of its Assistants page. */
export function definitionsLink(scope: DefinitionScope): { commands: string[]; queryParams: Params } {
  return scope.kind === 'organization'
    ? { commands: definitionsPath(scope), queryParams: {} }
    : { commands: ['/projects', scope.name, 'assistants'], queryParams: { tab: 'definitions' } };
}

/** #370: how a definition stands in a scope: its label, whether the scope writes it, and notes. */
export interface DefinitionLayer {
  /** Bundled, Organization, Project override, Organization override, This project's, This organization's. */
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
    label = scope === 'organization' ? 'Organization override' : 'Project override';
  }
  let note: string | null = null;
  if (writable && d.forkedFromVersion != null) {
    const from = d.forkedFromSource ?? 'BUNDLED';
    if (from === 'ORGANIZATION' && orgVersion == null) {
      note = 'The organization no longer has this definition';
    } else if (from === 'BUNDLED' && orgBelow) {
      note = `Organization v${orgVersion} available`;
    } else if (from === 'ORGANIZATION' && orgVersion !== d.forkedFromVersion) {
      note = `Organization v${orgVersion} available`;
    } else if (from === 'BUNDLED' && d.bundledVersion != null && d.bundledVersion !== d.forkedFromVersion) {
      note = `Bundled v${d.bundledVersion} available`;
    }
  }
  return { label, writable, hasBelow, below, note };
}

/** GET /api/projects/{name}/definitions/{key}: the definition and its bundled baseline. */
export interface DefinitionDetailDto {
  definition: ProjectDefinitionDto;
  /** What the copy was made from, as it is now. */
  bundled: ProjectDefinitionDto | null;
  /** #638: what applies if the copy is reverted, which can be another layer; null with nothing to revert. */
  revertsTo?: ProjectDefinitionDto | null;
}

/** What a definition covers, in words: entity types, a consistency review's sets, or an import session. */
const COVERAGE_LABELS: Readonly<Record<string, string>> = {
  Goal: 'Goals', Story: 'Stories', Actor: 'Actors', UseCase: 'Use cases', Scenario: 'Scenarios', Step: 'Steps',
  GlossaryTerm: 'Glossary terms', SolutionElement: 'Solution elements', ModelRelationship: 'Model relationships',
  PROJECT: 'The whole project', GOAL: 'A goal and its items', USE_CASE: 'A use case and its items',
  ImportSession: 'Import sessions',
};

/** #638: `types`, named and as one phrase: "Goals, use cases". */
export function coverageLabel(types: readonly string[]): string {
  if (REVIEWABLE_TYPES.every(type => types.includes(type))) return 'Every item type';
  const ordered = [...REVIEWABLE_TYPES, ...CORPUS_SET_KINDS, ...EXTRACT_TARGETS].filter(type => types.includes(type));
  const names = [...ordered, ...types.filter(type => !ordered.includes(type))].map(type => COVERAGE_LABELS[type] ?? type);
  return names.map((name, i) => i === 0 ? name : name[0].toLowerCase() + name.slice(1)).join(', ');
}

/** #638: what a definition is in effect for now, in words; nothing while it is off. */
export function inEffectLabel(d: ProjectDefinitionDto): string {
  if (d.enabled === false) return 'None while off';
  return d.inEffectFor.length ? coverageLabel(d.inEffectFor) : 'None: other definitions cover its types';
}

/** #638: a layer in a sentence: "bundled v3", "organization v4". */
export function layerVersion(source: DefinitionSource, version: number): string {
  return `${source === 'ORGANIZATION' ? 'organization' : source === 'PROJECT' ? 'project' : 'bundled'} v${version}`;
}

/** #638: where a copy came from, and what a revert to `target` brings that the copy wasn't made from. */
export function revertNote(d: ProjectDefinitionDto, target: ProjectDefinitionDto): string {
  const copy = d.source === 'ORGANIZATION' ? 'organization override' : 'project override';
  const now = layerVersion(target.source, target.version);
  const Now = now[0].toUpperCase() + now.slice(1);
  if (d.forkedFromVersion == null) return `Reverting the ${copy} brings back ${now}.`;
  const from = d.forkedFromSource ?? 'BUNDLED';
  const copied = `The ${copy} was copied from ${layerVersion(from, d.forkedFromVersion)}.`;
  if (from !== target.source) return `${copied} A revert now brings ${now} instead.`;
  // A layer that was reverted and customized again starts over at version 1, so lower is changed too.
  return target.version !== d.forkedFromVersion ? `${copied} ${Now} is now available.` : `${copied} That is still its current version.`;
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

/** The set kinds a consistency review may name (server: CORPUS_SET_KINDS). */
export const CORPUS_SET_KINDS = ['PROJECT', 'GOAL', 'USE_CASE'];

/** The context a review or policy may read (server: the context provider registry). */
export const CONTEXT_PROVIDERS = ['entity', 'goal-relations', 'goal-siblings', 'goal-stakeholders',
  'usecase-scenarios', 'scenario-usecases', 'step-sequence', 'story-actors', 'actor-references',
  'glossary-related', 'project-names', 'project-glossary'];

/** The context a consistency review reads. */
export const CORPUS_PROVIDERS = ['corpus-index', 'corpus-candidates'];

/** A definition's kind: the list's filter, and the line under its name. */
export function kindLabel(kind: DefinitionKind): string {
  return kind === 'POLICY' ? 'Policy' : kind === 'CORPUS' ? 'Consistency review'
    : kind === 'EXTRACT' ? 'Document import' : kind === 'PROPOSE' ? 'Drafting from an idea'
    : 'AI review';
}

/** The risk of authoring, said wherever it is done (issue #264). */
export const DEFINITION_RISK = 'A definition is instructions a project member writes for the AI'
  + ' model. Requel still checks what comes back: the output format is fixed, findings land only'
  + ' on the entities a run analyzed, and a definition can\'t name code to run. A badly written'
  + ' one can still raise misleading issues in this project.';
