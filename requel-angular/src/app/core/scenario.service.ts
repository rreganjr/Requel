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
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ScenarioDto, StepDetailDto, StepSummaryDto } from '../models/scenario';
import { environment } from '../../environments/environment';
import { ItemRef } from '../shared/entity-routes';

@Injectable({ providedIn: 'root' })
export class ScenarioService {
  private base = environment.apiBaseUrl;

  constructor(private http: HttpClient) {}

  listScenarios(projectName: string): Promise<ScenarioDto[]> {
    return firstValueFrom(
      this.http.get<ScenarioDto[]>(`${this.base}/projects/${encodeURIComponent(projectName)}/scenarios`)
    );
  }

  getScenario(projectName: string, scenarioId: ItemRef): Promise<ScenarioDto> {
    return firstValueFrom(
      this.http.get<ScenarioDto>(`${this.base}/projects/${encodeURIComponent(projectName)}/scenarios/${scenarioId}`)
    );
  }

  /** #483: the project's plain steps, by name, and how many scenarios use each. */
  listSteps(projectName: string): Promise<StepSummaryDto[]> {
    return firstValueFrom(this.http.get<StepSummaryDto[]>(
      `${this.base}/projects/${encodeURIComponent(projectName)}/steps`));
  }

  /**
   * #628: what else in the project has a name, or null: names are unique across its steps and scenarios.
   *
   * @param id the step or scenario that is to have the name; they share their ids too
   */
  async nameTakenBy(projectName: string, name: string, id: number | null): Promise<'step' | 'scenario' | null> {
    const [steps, scenarios] = await Promise.all([this.listSteps(projectName), this.listScenarios(projectName)]);
    const wanted = name.trim().toLowerCase();
    const has = (item: { id: number; name: string }) => item.id !== id && item.name.trim().toLowerCase() === wanted;
    return steps.some(has) ? 'step' : scenarios.some(has) ? 'scenario' : null;
  }

  /** #476: a plain step and the scenarios that use it. */
  getStep(projectName: string, stepId: ItemRef): Promise<StepDetailDto> {
    return firstValueFrom(
      this.http.get<StepDetailDto>(`${this.base}/projects/${encodeURIComponent(projectName)}/steps/${stepId}`)
    );
  }
}
