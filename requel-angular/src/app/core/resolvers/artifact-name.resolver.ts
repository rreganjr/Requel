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
import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { ArtifactType } from '../route-data';
import { GoalService } from '../goal.service';
import { StoryService } from '../story.service';
import { ActorService } from '../actor.service';
import { SolutionElementService } from '../solution-element.service';
import { ModelRelationshipService } from '../model-relationship.service';
import { ScenarioService } from '../scenario.service';
import { UseCaseService } from '../use-case.service';
import { TermService } from '../term.service';
import { ReportService } from '../report.service';
import { StakeholderService } from '../stakeholder.service';
import { entityRoute, itemRef, keyType } from '../../shared/entity-routes';

/** The gateway entity type of each kind of page that has a key (#648). */
const ENTITY_TYPES: Readonly<Partial<Record<ArtifactType, string>>> = {
  goal: 'Goal',
  story: 'Story',
  actor: 'Actor',
  scenario: 'Scenario',
  step: 'Step',
  'use-case': 'UseCase',
  term: 'GlossaryTerm',
  report: 'ReportGenerator',
  stakeholder: 'Stakeholder',
  'solution-element': 'SolutionElement',
  'model-relationship': 'ModelRelationship',
};

/**
 * Resolves an artifact editor route's entity to its display name, so the
 * breadcrumb leaf and the document title can show the name (e.g. "Login flow")
 * instead of the bare type ("Goal"). Keyed on the route's `artifactType`
 * (#154, moved from #128).
 *
 * #648: the route takes an id or a key, and this is where the address becomes the
 * item's permanent one, before the page opens:
 * - a key of another type goes to that type's page, known from the key's prefix;
 * - an id, or a key typed in lower case, goes to the same page by the item's key.
 * The router replaces the address it redirects from, so neither adds a history entry.
 *
 * Fails soft: any missing param, a param that is neither an id nor a key, unknown
 * type, or fetch error resolves to `null` so navigation is never blocked and the
 * breadcrumb falls back to its static type label. Only attached to the artifact
 * *editor* routes (those with an id param); the project editor's name is already
 * the `:name` URL segment, so it needs no resolver.
 */
export const artifactNameResolver: ResolveFn<string | null> = (route) => {
  const type = route.data['artifactType'] as ArtifactType | undefined;
  const entityType = type && ENTITY_TYPES[type];
  const projectName = route.paramMap.get('name');
  if (!entityType || !projectName) return null;

  // The item param is the one that isn't the project `:name` (goalId, storyId, …).
  const itemParam = route.paramMap.keys.find(k => k !== 'name');
  const ref = itemRef(itemParam ? route.paramMap.get(itemParam) : null);
  if (ref == null) return null;

  const router = inject(Router);
  const redirectTo = (toType: string, key: string): RedirectCommand => new RedirectCommand(
    router.createUrlTree(entityRoute(projectName, toType, null, key)!,
      { queryParams: route.queryParams, fragment: route.fragment ?? undefined }));

  const refType = typeof ref === 'string' ? keyType(ref) : null;
  if (typeof ref === 'string' && refType && refType !== entityType) {
    return redirectTo(refType, ref.toUpperCase());
  }

  const nameOf = (read: Promise<{ name?: string; entityKey?: string | null } | null>) => read
    .then(dto => dto?.entityKey && dto.entityKey !== ref ? redirectTo(entityType, dto.entityKey)
      : dto?.name ?? null)
    .catch(() => null);

  switch (type) {
    case 'goal': return nameOf(inject(GoalService).getGoal(projectName, ref));
    case 'story': return nameOf(inject(StoryService).getStory(projectName, ref));
    case 'actor': return nameOf(inject(ActorService).getActor(projectName, ref));
    case 'scenario': return nameOf(inject(ScenarioService).getScenario(projectName, ref));
    case 'step': return nameOf(inject(ScenarioService).getStep(projectName, ref));
    case 'use-case': return nameOf(inject(UseCaseService).getUseCase(projectName, ref));
    case 'term': return nameOf(inject(TermService).getTerm(projectName, ref));
    case 'report': return nameOf(inject(ReportService).getReport(projectName, ref));
    case 'stakeholder': return nameOf(inject(StakeholderService).getStakeholder(projectName, ref));
    case 'solution-element': return nameOf(inject(SolutionElementService).getElement(projectName, ref));
    case 'model-relationship': return nameOf(inject(ModelRelationshipService).getRelationship(projectName, ref));
    default: return null;
  }
};
