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

/**
 * The project route segment for each entity type that has its own page, keyed by the type's
 * simple name as the API reports it. A type that isn't here (a scenario step) has no page.
 */
export const ENTITY_ROUTES: Readonly<Record<string, string>> = {
  Goal: 'goals',
  Story: 'stories',
  Actor: 'actors',
  Scenario: 'scenarios',
  Step: 'steps',
  UseCase: 'use-cases',
  UserStakeholder: 'stakeholders',
  NonUserStakeholder: 'stakeholders',
  // #497, #504: reads that don't say which kind of stakeholder.
  Stakeholder: 'stakeholders',
  GlossaryTerm: 'terms',
  ReportGenerator: 'reports',
  // #584: the model's editors sit under one Model page.
  SolutionElement: 'model/elements',
  ModelRelationship: 'model/relationships',
};

/** The icon for each entity type, the ones the sidebar and the project overview use (#632). */
export const ENTITY_ICONS: Readonly<Record<string, string>> = {
  Goal: 'pi pi-flag',
  Story: 'pi pi-book',
  Actor: 'pi pi-user',
  Scenario: 'pi pi-list-check',
  Step: 'pi pi-step-forward',
  UseCase: 'pi pi-sitemap',
  Stakeholder: 'pi pi-users',
  GlossaryTerm: 'pi pi-list',
  ReportGenerator: 'pi pi-file',
  SolutionElement: 'pi pi-share-alt',
  ModelRelationship: 'pi pi-share-alt',
  Issue: 'pi pi-comments',
  Baseline: 'pi pi-camera',
};

const ENTITY_TYPE_LABELS: Readonly<Record<string, string>> = {
  UseCase: 'Use case',
  UserStakeholder: 'Stakeholder',
  NonUserStakeholder: 'Stakeholder',
  GlossaryTerm: 'Glossary term',
  ReportGenerator: 'Report',
  SolutionElement: 'Solution element',
  ModelRelationship: 'Relationship',
};

/** #622: one item's type in words, such as "Use case". */
export function entityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType;
}

/**
 * The router link for an entity's page, or null when its type has none. #648: by its key when it
 * has one, since a key survives an import or a restore and an id doesn't. #609: the project itself
 * is its overview, where {@link entityFragment} scrolls to its notes and issues.
 */
export function entityRoute(projectName: string, entityType: string, id: number | null,
    entityKey?: string | null): string[] | null {
  if (entityType === 'Project') {
    return ['/projects', projectName];
  }
  const segment = ENTITY_ROUTES[entityType];
  const ref = entityKey ?? id;
  return segment && ref != null
    ? ['/projects', projectName, ...segment.split('/'), String(ref)] : null;
}

/** #609: the fragment of an entity's page its annotations are at: the overview's section for a project. */
export const PROJECT_ANNOTATIONS_FRAGMENT = 'annotations';

export function entityFragment(entityType: string): string | undefined {
  return entityType === 'Project' ? PROJECT_ANNOTATIONS_FRAGMENT : undefined;
}

/** #625: the types whose page has tabs, with their annotations on the last one. */
const TABBED_TYPES: ReadonlySet<string> = new Set(['UseCase', 'Story', 'Goal', 'Actor', 'GlossaryTerm']);

/** #625: the query parameters that open an entity's page at its annotations; none for a page without tabs. */
export function entityNotesParams(entityType: string): { tab: string } | undefined {
  return TABBED_TYPES.has(entityType) || SEQUENCE_TYPES.has(entityType) ? { tab: 'notes' } : undefined;
}

/** #628: a scenario and the steps in it, whose pages have tabs too. */
const SEQUENCE_TYPES: ReadonlySet<string> = new Set(['Scenario', 'Step']);

/** #542: the entity type each key prefix stands for, as the server's EntityKeys has them. */
const KEY_TYPES: Readonly<Record<string, string>> = {
  GO: 'Goal',
  ST: 'Story',
  AC: 'Actor',
  UC: 'UseCase',
  SC: 'Scenario',
  SP: 'Step',
  GT: 'GlossaryTerm',
  SE: 'SolutionElement',
  RL: 'ModelRelationship',
  SH: 'Stakeholder',
  RP: 'ReportGenerator',
};

/** #648: the entity type a key is for, or null when the text isn't shaped like a key. */
export function keyType(text: string): string | null {
  const match = /^([A-Z]{2})-[0-9A-Z]{6}$/i.exec(text);
  return match ? KEY_TYPES[match[1].toUpperCase()] ?? null : null;
}

/** #648: how an item's page address, and its read on the server, name the item: by id or by key. */
export type ItemRef = number | string;

/**
 * The item a route parameter names. Digits only are an id; otherwise it has to be a key (#648).
 * Null for anything else (#609: "abc", "999999.", "-1"), for which an editor shows its not-found
 * state without asking the server.
 */
export function itemRef(param: string | null | undefined): ItemRef | null {
  if (param == null) return null;
  if (/^[1-9][0-9]{0,15}$/.test(param)) return Number(param);
  return keyType(param) ? param : null;
}
