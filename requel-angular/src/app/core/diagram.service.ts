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
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { C4DrawingDto, C4FindingDto, C4ViewDto, C4ViewType, DiagramDto, ScenarioDiagramType } from '../models/diagram';
import { projectApiUrl } from './api-url';

/**
 * #576: reads the UML diagrams #575 generates. Mermaid is drawn in the browser by `app-diagram`;
 * PlantUML is only offered as a download.
 */
@Injectable({ providedIn: 'root' })
export class DiagramService {
  constructor(private http: HttpClient) {}

  /** The project's use case diagram. */
  useCaseDiagram(projectName: string, format = 'mermaid'): Promise<DiagramDto> {
    return firstValueFrom(this.http.get<DiagramDto>(
      projectApiUrl(projectName, 'diagrams', 'usecases'), { params: { format } }));
  }

  /** One of a use case's scenarios as an activity or sequence diagram; the primary when scenarioId is null. */
  scenarioDiagram(projectName: string, useCaseId: number, type: ScenarioDiagramType,
                  format = 'mermaid', scenarioId: number | null = null): Promise<DiagramDto> {
    let params = new HttpParams().set('format', format);
    if (scenarioId != null) params = params.set('scenarioId', scenarioId);
    return firstValueFrom(this.http.get<DiagramDto>(
      projectApiUrl(projectName, 'use-cases', useCaseId, 'diagrams', type), { params }));
  }

  /**
   * #577: the goal graph: every goal of the project, or the goal given and the goals within
   * `depth` (1 to 3) relations of it.
   */
  goalGraph(projectName: string, format = 'mermaid', goalId: number | null = null,
            depth: number | null = null): Promise<DiagramDto> {
    let params = new HttpParams().set('format', format);
    if (goalId != null) params = params.set('goal', goalId);
    if (goalId != null && depth != null) params = params.set('depth', depth);
    return firstValueFrom(this.http.get<DiagramDto>(
      projectApiUrl(projectName, 'diagrams', 'goals'), { params }));
  }

  /** #585: the C4 views there are, systems by name. */
  c4Views(projectName: string): Promise<C4ViewDto[]> {
    return firstValueFrom(this.http.get<C4ViewDto[]>(projectApiUrl(projectName, 'diagrams', 'c4', 'views')));
  }

  /** #585: one C4 view of a system: mermaid, plantuml or c4plantuml. */
  c4View(projectName: string, systemId: number, view: C4ViewType, format = 'mermaid'): Promise<DiagramDto> {
    const params = new HttpParams().set('system', systemId).set('view', view).set('format', format);
    return firstValueFrom(this.http.get<DiagramDto>(projectApiUrl(projectName, 'diagrams', 'c4'), { params }));
  }

  /** #621: one C4 view of a system to draw and select in. */
  c4Drawing(projectName: string, systemId: number, view: C4ViewType): Promise<C4DrawingDto> {
    const params = new HttpParams().set('system', systemId).set('view', view).set('interactive', true);
    return firstValueFrom(this.http.get<C4DrawingDto>(projectApiUrl(projectName, 'diagrams', 'c4'), { params }));
  }

  /** #585: what Structurizr's inspections found in the model that Requel lets you fix. */
  c4Findings(projectName: string): Promise<C4FindingDto[]> {
    return firstValueFrom(this.http.get<C4FindingDto[]>(projectApiUrl(projectName, 'diagrams', 'c4', 'findings')));
  }

  /** Saves the diagram text as a file; `.puml` for PlantUML (and C4-PlantUML), `.mmd` otherwise. */
  download(diagram: DiagramDto, fileStem: string): void {
    const ext = diagram.format === 'plantuml' || diagram.format === 'c4plantuml' ? 'puml' : 'mmd';
    const blob = new Blob([diagram.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${DiagramService.safeFileStem(fileStem)}.${ext}`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoking at once can leave the download empty (see project-editor's export).
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /** Letters, digits, dot, dash and underscore; anything else becomes `_`. */
  static safeFileStem(stem: string): string {
    return stem.replace(/[^a-zA-Z0-9._-]/g, '_') || 'diagram';
  }

  /** The `{error}` message the API sends with a 400, or a generic message. */
  static errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { error?: unknown } | null;
      if (body && typeof body.error === 'string' && body.error.trim()) return body.error;
      if (error.status === 404) return 'Not found.';
      if (error.status === 403) return 'You do not have access to this diagram.';
    }
    return 'The diagram could not be loaded.';
  }
}
