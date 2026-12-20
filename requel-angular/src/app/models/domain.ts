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

/** The groups of a DomainEntitiesDto, in display order, with their headings. */
export const DOMAIN_ENTITY_GROUPS: { key: keyof DomainEntitiesDto; label: string }[] = [
  { key: 'goals', label: 'Goals' },
  { key: 'actors', label: 'Actors' },
  { key: 'stories', label: 'Stories' },
  { key: 'useCases', label: 'Use cases' },
  { key: 'scenarios', label: 'Scenarios' },
  { key: 'glossaryTerms', label: 'Glossary terms' },
];

/** How many entities a DomainEntitiesDto holds. */
export function domainEntityCount(entities: DomainEntitiesDto): number {
  return DOMAIN_ENTITY_GROUPS.reduce((n, g) => n + entities[g.key].length, 0);
}
