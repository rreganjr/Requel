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
import { ParamMap, Params } from '@angular/router';
import { EntityReferenceDto } from '../models/entity-reference';
import { ScenarioDto, StepDetailDto } from '../models/scenario';
import { ItemRef, itemRef } from './entity-routes';

/** #625: how a use case's page shows the selected scenario. Steps is the default. */
export type ScenarioView = 'steps' | 'diagram';

/** The `view` a query parameter names; anything unknown is the default. */
export function scenarioView(param: string | null | undefined): ScenarioView {
  return param === 'diagram' ? 'diagram' : 'steps';
}

/**
 * #625: the place in a use case that a scenario's editor was opened from. It travels in the editor's
 * query parameters (`useCase`, `view`, `step`), so it survives a reload and a copied link; the scenario
 * is the one the address names.
 */
export interface UseCaseReturn {
  useCase: ItemRef;
  view: ScenarioView;
  /** The step to focus, by key; null when the whole scenario was opened. */
  step: string | null;
}

/** The query parameters that open a scenario's editor from a use case. */
export function useCaseReturnParams(from: UseCaseReturn): Params {
  return {
    useCase: String(from.useCase),
    view: from.view === 'steps' ? null : from.view,
    step: from.step,
  };
}

/** Reads the parameters back; null when the editor wasn't opened from a use case. */
export function readUseCaseReturn(params: ParamMap | null | undefined): UseCaseReturn | null {
  const useCase = itemRef(params?.get('useCase'));
  if (useCase == null) return null;
  const step = itemRef(params?.get('step'));
  return { useCase, view: scenarioView(params?.get('view')), step: typeof step === 'string' ? step : null };
}

/**
 * The use case to go back to, from the scenario's own lists: the use cases it is the primary scenario
 * of, and those it is an additional one of. Null when it is in neither: the address was edited, or the
 * scenario has left the use case since.
 */
export function returnUseCase(from: UseCaseReturn | null,
                              scenario: Pick<ScenarioDto, 'primaryOf' | 'referencedBy'> | null): EntityReferenceDto | null {
  if (!from || !scenario) return null;
  return [...(scenario.primaryOf ?? []), ...(scenario.referencedBy ?? [])].find(r => r.entityType === 'UseCase'
    && (typeof from.useCase === 'number' ? r.id === from.useCase
      : r.entityKey?.toUpperCase() === from.useCase.toUpperCase())) ?? null;
}

/** #628: the step a scenario's editor starts on, by key: the one a use case or the step's own page named. */
export function readOpenedStep(params: ParamMap | null | undefined): string | null {
  const step = itemRef(params?.get('step'));
  return typeof step === 'string' ? step : null;
}

/**
 * #628: the scenario a step's page was opened from. It travels as {@link UseCaseReturn} does, with that
 * one along with it, so the way back to the use case is still there after a look at the step.
 */
export interface ScenarioReturn {
  scenario: ItemRef;
  from: UseCaseReturn | null;
}

/** The query parameters that open a step's page from a scenario. */
export function scenarioReturnParams(scenario: ItemRef, from: UseCaseReturn | null): Params {
  return { scenario: String(scenario), ...(from ? { ...useCaseReturnParams(from), step: null } : {}) };
}

export function readScenarioReturn(params: ParamMap | null | undefined): ScenarioReturn | null {
  const scenario = itemRef(params?.get('scenario'));
  return scenario == null ? null : { scenario, from: readUseCaseReturn(params) };
}

/** The scenario to go back to. Null when it doesn't use the step: the address was edited, or it stopped. */
export function returnScenario(back: ScenarioReturn | null, step: Pick<StepDetailDto, 'usedIn'> | null): EntityReferenceDto | null {
  if (!back || !step) return null;
  return (step.usedIn ?? []).find(s => typeof back.scenario === 'number' ? s.id === back.scenario
    : s.entityKey?.toUpperCase() === back.scenario.toUpperCase()) ?? null;
}

/** The link back: the scenario's editor, on the step. */
export function scenarioReturnLink(projectName: string, back: ScenarioReturn, scenario: EntityReferenceDto,
                                   step: string | null | undefined): { commands: unknown[]; queryParams: Params } {
  return {
    commands: ['/projects', projectName, 'scenarios', scenario.entityKey ?? scenario.id],
    queryParams: { ...(back.from ? useCaseReturnParams(back.from) : {}), step: step ?? null },
  };
}

/** The key in the navigation state that tells the use case's page a scenario was just saved. */
export const SCENARIO_SAVED_STATE = 'scenarioSaved';

/** What the use case's page shows once after Save & return: that it was saved, and the step edited. */
export interface ScenarioSaved {
  step: string | null;
}

/** The link back: the use case's page, on the same scenario and view. */
export function useCaseReturnLink(projectName: string, from: UseCaseReturn, useCase: EntityReferenceDto,
                                  scenario: ItemRef): { commands: unknown[]; queryParams: Params } {
  return {
    commands: ['/projects', projectName, 'use-cases', useCase.entityKey ?? useCase.id],
    queryParams: { scenario: String(scenario), view: from.view === 'steps' ? null : from.view },
  };
}

/**
 * What Save & return left on this page's history entry, taken off it: a reload, or coming back to the
 * page later, doesn't say it again.
 */
export function takeScenarioSaved(): ScenarioSaved | null {
  const saved = scenarioSaved(history.state);
  if (saved) {
    const rest = { ...(history.state as Record<string, unknown>) };
    delete rest[SCENARIO_SAVED_STATE];
    history.replaceState(rest, '');
  }
  return saved;
}

/** The saved scenario a navigation brought, or null. */
export function scenarioSaved(state: unknown): ScenarioSaved | null {
  const saved = (state as Record<string, unknown> | null | undefined)?.[SCENARIO_SAVED_STATE];
  if (typeof saved !== 'object' || saved === null) return null;
  const step = (saved as Record<string, unknown>)['step'];
  return { step: typeof step === 'string' ? step : null };
}
