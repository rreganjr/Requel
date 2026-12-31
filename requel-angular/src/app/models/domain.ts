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
import { DomainAnswerField } from './annotation';

/** #514: a domain in the list of domains. */
export interface DomainSummaryDto {
  key: string;
  name: string;
  description: string | null;
  version: number;
  entityCount: number;
  questionCount: number;
  /** #516: listed only for a system administrator. */
  hidden: boolean;
  /** #644: the items a project gets when the domain is added. */
  starterItemCount: number;
  /** #644: the questions it asks at first, before any answer raises more. */
  initialQuestionCount: number;
}

/** #516: a domain added to a project. */
export interface ProjectDomainDto {
  key: string;
  name: string;
  /** The version the project has. */
  version: number;
  /** The version the server has loaded; null when it hasn't the domain. */
  loadedVersion: number | null;
  hidden: boolean;
  appliedAt: string | null;
  appliedBy: string | null;
}

/** #644: the server's code when the domain isn't the version that was reviewed. */
export const DOMAIN_VERSION_CHANGED = 'DOMAIN_VERSION_CHANGED';

/** #516: what AddDomain did. */
export interface AddDomainResultDto {
  key: string;
  name: string;
  version: number;
  previousVersion: number | null;
  outcome: 'ADDED' | 'UPDATED' | 'UNCHANGED';
  created: number;
  linked: number;
  questionsRaised: number;
}

export type DomainEntityType = 'GOAL' | 'ACTOR' | 'STORY' | 'USE_CASE' | 'SCENARIO' | 'GLOSSARY_TERM';

/** A goal, actor, story, use case, scenario or glossary term in a domain. */
export interface DomainEntityDto {
  id: number;
  type: DomainEntityType;
  name: string;
  text: string | null;
  /** category:value or value; a goal tagged constraint is a constraint. */
  tags: string[];
  /** A scenario's steps, in order. */
  steps: string[];
}

/** Domain entities by type, each list by name. */
export interface DomainEntitiesDto {
  goals: DomainEntityDto[];
  actors: DomainEntityDto[];
  stories: DomainEntityDto[];
  useCases: DomainEntityDto[];
  scenarios: DomainEntityDto[];
  glossaryTerms: DomainEntityDto[];
}

export interface DomainOptionDto {
  id: number;
  text: string;
  /** #609: the option's id in the domain file, as a source's fragment names it. */
  ref?: string | null;
  adds: DomainEntitiesDto;
  questions: DomainQuestionDto[];
}

export interface DomainQuestionDto {
  id: number;
  text: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  options: DomainOptionDto[];
  /** #647: it is answered in writing, and has no options. */
  openText?: boolean;
  /** What its written answer can fill, or null when that is only kept. */
  fills?: DomainAnswerField | null;
}

/** #514: a domain, browse-only: its base set and its question tree. */
export interface DomainDto {
  key: string;
  name: string;
  description: string | null;
  version: number;
  base: DomainEntitiesDto;
  questions: DomainQuestionDto[];
}

/** One type's entities in a base set or an answer, with how the type is shown. */
export interface DomainEntityGroup {
  key: string;
  /** Several of them, such as "Use cases". */
  label: string;
  /** One of them, such as "Use case". */
  singular: string;
  icon: string;
  entities: DomainEntityDto[];
}

/** The types in the order they are shown, with the icons the project's own pages give them. */
const TYPES: { key: string; label: string; singular: string; icon: string }[] = [
  { key: 'goals', label: 'Goals', singular: 'Goal', icon: 'pi pi-flag' },
  { key: 'actors', label: 'Actors', singular: 'Actor', icon: 'pi pi-user' },
  { key: 'stories', label: 'Stories', singular: 'Story', icon: 'pi pi-book' },
  { key: 'useCases', label: 'Use cases', singular: 'Use case', icon: 'pi pi-sitemap' },
  { key: 'scenarios', label: 'Scenarios', singular: 'Scenario', icon: 'pi pi-list-check' },
  { key: 'glossaryTerms', label: 'Glossary terms', singular: 'Glossary term', icon: 'pi pi-list' },
];

/**
 * #644: the types a base set or an answer has any of. A type this page doesn't know, sent by a newer
 * server, comes last under its own name, so nothing a domain adds is left out of its preview.
 */
export function domainEntityGroups(entities: DomainEntitiesDto): DomainEntityGroup[] {
  const lists = entities as unknown as Record<string, DomainEntityDto[] | null | undefined>;
  const others = Object.keys(lists).filter(key => !TYPES.some(t => t.key === key))
    .map(key => ({ key, label: words(key), singular: words(lists[key]?.[0]?.type ?? key), icon: 'pi pi-box' }));
  return [...TYPES, ...others].map(t => ({ ...t, entities: lists[t.key] ?? [] })).filter(g => g.entities.length > 0);
}

/** `modelElements` or `MODEL_ELEMENT` as "Model elements" or "Model element". */
function words(name: string): string {
  const spaced = (name === name.toUpperCase() ? name.replace(/_/g, ' ') : name.replace(/([A-Z])/g, ' $1')).toLowerCase().trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** How many entities a DomainEntitiesDto holds. */
export function domainEntityCount(entities: DomainEntitiesDto): number {
  return domainEntityGroups(entities).reduce((n, g) => n + g.entities.length, 0);
}
