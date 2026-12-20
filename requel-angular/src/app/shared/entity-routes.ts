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

/**
 * The router link for an entity's page, or null when its type has none. #609: the project itself
 * is its overview, where {@link entityFragment} scrolls to its notes and issues.
 */
export function entityRoute(projectName: string, entityType: string, id: number | null): string[] | null {
  if (entityType === 'Project') {
    return ['/projects', projectName];
  }
  const segment = ENTITY_ROUTES[entityType];
  return segment && id != null
    ? ['/projects', projectName, ...segment.split('/'), String(id)] : null;
}

/** #609: the fragment of an entity's page its annotations are at: the overview's section for a project. */
export const PROJECT_ANNOTATIONS_FRAGMENT = 'annotations';

export function entityFragment(entityType: string): string | undefined {
  return entityType === 'Project' ? PROJECT_ANNOTATIONS_FRAGMENT : undefined;
}

/**
 * #609: an entity id from the URL, or null when it isn't a positive whole number ("abc",
 * "999999.", "-1"). An editor shows its not-found state for null without asking the server.
 */
export function routeId(param: string | null | undefined): number | null {
  return param != null && /^[1-9][0-9]{0,15}$/.test(param) ? Number(param) : null;
}
