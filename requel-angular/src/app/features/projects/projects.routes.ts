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
import { Router, Routes } from '@angular/router';
import { dirtyCheckGuard, whenLeavingTheForm } from '../../core/dirty-check.guard';
import { routeData } from '../../core/route-data';
import { artifactNameResolver } from '../../core/resolvers/artifact-name.resolver';

/**
 * Project list + every project-scoped route. `projects/:name` (the project WORKSPACE OVERVIEW,
 * #154) MUST stay LAST: the multi-segment `projects/:name/<artifact>` routes and `projects/:name/edit`
 * are listed before it so matching order is preserved (see doc/work/2.0/142-route-structure-plan.md §9).
 * `projects/new` (create wizard) is listed before `projects/:name` so "new" is never read as a name.
 */
export const projectRoutes: Routes = [
  {
    path: 'projects',
    title: 'Projects',
    data: routeData({ section: 'project', artifactType: 'project', breadcrumb: 'Projects' }),
    loadComponent: () => import('./project-list').then(m => m.ProjectListComponent),
  },

  {
    path: 'projects/new',
    title: 'New project',
    data: routeData({ section: 'project', artifactType: 'project', breadcrumb: 'New project' }),
    loadComponent: () => import('./new-project').then(m => m.NewProjectComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/stakeholders',
    title: 'Stakeholders',
    data: routeData({ section: 'project', artifactType: 'stakeholder', breadcrumb: 'Stakeholders' }),
    loadComponent: () => import('../stakeholders/stakeholder-list').then(m => m.StakeholderListComponent),
  },
  {
    path: 'projects/:name/stakeholders/:stakeholderId',
    title: 'Stakeholder',
    data: routeData({ section: 'project', artifactType: 'stakeholder' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../stakeholders/stakeholder-editor').then(m => m.StakeholderEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/goals',
    title: 'Goals',
    data: routeData({ section: 'project', artifactType: 'goal', breadcrumb: 'Goals' }),
    loadComponent: () => import('../goals/goal-list').then(m => m.GoalListComponent),
  },
  {
    path: 'projects/:name/goals/:goalId',
    title: 'Goal',
    data: routeData({ section: 'project', artifactType: 'goal' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../goals/goal-editor').then(m => m.GoalEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/stories',
    title: 'Stories',
    data: routeData({ section: 'project', artifactType: 'story', breadcrumb: 'Stories' }),
    loadComponent: () => import('../stories/story-list').then(m => m.StoryListComponent),
  },
  {
    path: 'projects/:name/stories/:storyId',
    title: 'Story',
    data: routeData({ section: 'project', artifactType: 'story' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../stories/story-editor').then(m => m.StoryEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/actors',
    title: 'Actors',
    data: routeData({ section: 'project', artifactType: 'actor', breadcrumb: 'Actors' }),
    loadComponent: () => import('../actors/actor-list').then(m => m.ActorListComponent),
  },
  {
    path: 'projects/:name/actors/:actorId',
    title: 'Actor',
    data: routeData({ section: 'project', artifactType: 'actor' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../actors/actor-editor').then(m => m.ActorEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/scenarios',
    title: 'Scenarios',
    data: routeData({ section: 'project', artifactType: 'scenario', breadcrumb: 'Scenarios' }),
    loadComponent: () => import('../scenarios/scenario-list').then(m => m.ScenarioListComponent),
  },
  {
    path: 'projects/:name/scenarios/:scenarioId',
    title: 'Scenario',
    data: routeData({ section: 'project', artifactType: 'scenario' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../scenarios/scenario-editor').then(m => m.ScenarioEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  {
    // #505: the project's plain steps, with usage and open issues.
    path: 'projects/:name/steps',
    title: 'Steps',
    data: routeData({ section: 'project', artifactType: 'step', breadcrumb: 'Steps' }),
    loadComponent: () => import('../steps/step-list').then(m => m.StepListComponent),
  },
  {
    // #476: a plain step on its own page, so its issues can be seen and resolved.
    path: 'projects/:name/steps/:stepId',
    title: 'Step',
    data: routeData({ section: 'project', artifactType: 'step' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../steps/step-editor').then(m => m.StepEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/use-cases',
    title: 'Use cases',
    data: routeData({ section: 'project', artifactType: 'use-case', breadcrumb: 'Use cases' }),
    loadComponent: () => import('../use-cases/use-case-list').then(m => m.UseCaseListComponent),
  },
  {
    path: 'projects/:name/use-cases/:useCaseId',
    title: 'Use case',
    data: routeData({ section: 'project', artifactType: 'use-case' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../use-cases/use-case-editor').then(m => m.UseCaseEditorComponent),
    canDeactivate: [dirtyCheckGuard],
    // #625: the form is a query parameter of the page, and leaving it asks about unsaved changes too.
    runGuardsAndResolvers: whenLeavingTheForm,
  },

  // #584: the solution model, one page with its two editors under it.
  {
    path: 'projects/:name/model',
    title: 'Model',
    data: routeData({ section: 'project', breadcrumb: 'Model' }),
    loadComponent: () => import('../model/model-page').then(m => m.ModelPageComponent),
  },
  {
    path: 'projects/:name/model/elements/:elementId',
    title: 'Solution element',
    data: routeData({ section: 'project', artifactType: 'solution-element' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../model/solution-element-editor').then(m => m.SolutionElementEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  {
    path: 'projects/:name/model/relationships/:relationshipId',
    title: 'Relationship',
    data: routeData({ section: 'project', artifactType: 'model-relationship' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../model/model-relationship-editor').then(m => m.ModelRelationshipEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/terms',
    title: 'Glossary',
    data: routeData({ section: 'project', artifactType: 'term', breadcrumb: 'Glossary' }),
    loadComponent: () => import('../terms/term-list').then(m => m.TermListComponent),
  },
  {
    path: 'projects/:name/terms/:termId',
    title: 'Term',
    data: routeData({ section: 'project', artifactType: 'term' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../terms/term-editor').then(m => m.TermEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/dictionary',
    title: 'Dictionary',
    data: routeData({ section: 'project', breadcrumb: 'Dictionary' }),
    loadComponent: () => import('../dictionary/project-dictionary').then(m => m.ProjectDictionaryComponent),
  },

  {
    // #639: requirements that repeat, disagree or need a link; `root` reviews one goal or use case.
    path: 'projects/:name/consistency-review',
    title: 'Consistency review',
    data: routeData({ section: 'project', breadcrumb: 'Consistency review' }),
    loadComponent: () => import('../consistency/consistency-review').then(m => m.ConsistencyReviewComponent),
  },
  {
    // #638: checks, AI definitions and data handling, one tab each.
    path: 'projects/:name/assistants',
    title: 'Assistants',
    data: routeData({ section: 'project', breadcrumb: 'Assistants' }),
    loadComponent: () => import('../assistants/assistants-page').then(m => m.AssistantsPageComponent),
  },
  // Issue #264: the project's AI assistant definitions (AssistantDefinition[Edit]). #638: the list is a
  // tab of the Assistants page; its old address, which is also the breadcrumb's, leads there.
  {
    path: 'projects/:name/definitions',
    pathMatch: 'full', // or it would take each definition's own address too
    data: routeData({ section: 'project', breadcrumb: 'AI definitions' }),
    redirectTo: route => inject(Router).createUrlTree(['/projects', route.params['name'], 'assistants'],
      { queryParams: { ...route.queryParams, tab: 'definitions' } }),
  },
  {
    path: 'projects/:name/definitions/:key',
    title: 'AI definition',
    data: routeData({ section: 'project', breadcrumb: 'AI definition' }),
    loadComponent: () => import('./project-definition-editor')
      .then(m => m.ProjectDefinitionEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/reports',
    title: 'Reports',
    data: routeData({ section: 'project', artifactType: 'report', breadcrumb: 'Reports' }),
    loadComponent: () => import('../reports/report-list').then(m => m.ReportListComponent),
  },
  {
    path: 'projects/:name/reports/:reportId',
    title: 'Report',
    data: routeData({ section: 'project', artifactType: 'report' }),
    resolve: { entityName: artifactNameResolver },
    loadComponent: () => import('../reports/report-editor').then(m => m.ReportEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    path: 'projects/:name/open-issues',
    title: 'Open issues',
    data: routeData({ section: 'project', artifactType: 'open-issue', breadcrumb: 'Open issues' }),
    loadComponent: () => import('../open-issues/open-issues').then(m => m.OpenIssuesComponent),
  },

  {
    // #497: the goal matrix and the gaps.
    path: 'projects/:name/traceability',
    title: 'Traceability',
    data: routeData({ section: 'project', breadcrumb: 'Traceability' }),
    loadComponent: () => import('../traceability/traceability').then(m => m.TraceabilityComponent),
  },
  {
    // #500: baselines, and comparing two of them (or one with now).
    path: 'projects/:name/baselines',
    title: 'Baseline history',
    data: routeData({ section: 'project', breadcrumb: 'Baseline history' }),
    loadComponent: () => import('../baselines/baseline-list').then(m => m.BaselineListComponent),
  },
  {
    // #640: the project's sources, and one of them by its system and external id (`toSegment`).
    path: 'projects/:name/references',
    title: 'References',
    data: routeData({ section: 'project', breadcrumb: 'References' }),
    loadComponent: () => import('../references/reference-list').then(m => m.ReferenceListComponent),
  },
  {
    path: 'projects/:name/references/:system/:externalId',
    title: 'Reference',
    data: routeData({ section: 'project', breadcrumb: 'Reference' }),
    loadComponent: () => import('../references/reference-detail').then(m => m.ReferenceDetailComponent),
  },
  {
    // #644: the project's domains, and one of them (or one it could add) previewed.
    path: 'projects/:name/domains',
    title: 'Project Domains',
    data: routeData({ section: 'project', breadcrumb: 'Domains' }),
    loadComponent: () => import('../domains/project-domains').then(m => m.ProjectDomainsComponent),
  },
  {
    path: 'projects/:name/domains/:key',
    title: 'Domain',
    data: routeData({ section: 'project', breadcrumb: 'Domain' }),
    loadComponent: () => import('../domains/project-domain').then(m => m.ProjectDomainComponent),
  },
  {
    // #503: import requirements from a document, and review an import's candidates.
    path: 'projects/:name/imports',
    title: 'Import requirements',
    data: routeData({ section: 'project', breadcrumb: 'Import requirements' }),
    loadComponent: () => import('../document-import/document-import').then(m => m.DocumentImportComponent),
  },
  {
    path: 'projects/:name/imports/:id',
    title: 'Review import',
    data: routeData({ section: 'project', breadcrumb: 'Review import' }),
    loadComponent: () => import('../document-import/document-import-review')
      .then(m => m.DocumentImportReviewComponent),
    // #609: leaving with accepted candidates not applied asks first.
    canDeactivate: [(component: { confirmLeave?: () => boolean }) => component.confirmLeave?.() ?? true],
  },
  {
    path: 'projects/:name/baselines/compare',
    title: 'Compare baselines',
    data: routeData({ section: 'project', breadcrumb: 'Compare baselines' }),
    loadComponent: () => import('../baselines/baseline-compare').then(m => m.BaselineCompareComponent),
  },
  {
    path: 'projects/:name/search',
    title: 'Search',
    data: routeData({ section: 'project', breadcrumb: 'Search' }),
    loadComponent: () => import('../search/project-search').then(m => m.ProjectSearchComponent),
  },

  {
    path: 'projects/:name/edit',
    title: 'Edit project',
    data: routeData({ section: 'project', artifactType: 'project', breadcrumb: 'Edit' }),
    loadComponent: () => import('./project-editor').then(m => m.ProjectEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },

  {
    // Project workspace overview (#154). MUST stay LAST among projects/:name* routes.
    path: 'projects/:name',
    title: 'Project',
    data: routeData({ section: 'project', artifactType: 'project' }),
    loadComponent: () => import('./project-workspace').then(m => m.ProjectWorkspaceComponent),
  },
];
