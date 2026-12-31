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
import { environment } from '../../environments/environment';
import { SolutionElementDto } from '../models/solution-element';
import { ItemRef } from '../shared/entity-routes';

/** #584: reads for the solution model; writes go through CommandService. */
@Injectable({ providedIn: 'root' })
export class SolutionElementService {

  constructor(private http: HttpClient) {}

  async listElements(projectName: string): Promise<SolutionElementDto[]> {
    return firstValueFrom(
      this.http.get<SolutionElementDto[]>(
        `${environment.apiBaseUrl}/projects/${encodeURIComponent(projectName)}/solution-elements`
      )
    );
  }

  async getElement(projectName: string, id: ItemRef): Promise<SolutionElementDto> {
    return firstValueFrom(
      this.http.get<SolutionElementDto>(
        `${environment.apiBaseUrl}/projects/${encodeURIComponent(projectName)}/solution-elements/${id}`
      )
    );
  }
}
