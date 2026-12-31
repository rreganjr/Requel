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
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { projectApiUrl } from './api-url';
import { CommandService } from './command.service';
import { CommandResult } from '../models/command';
import { ProjectDto } from '../models/project';
import { BaselineAccessPreviewDto, BaselineDiffDto, BaselineDto, BaselineHistoryImportDto, RestoreBaselineResultDto, RestorePart } from '../models/baseline';

/**
 * #500: a project's baselines. The reads are REST; taking, renaming, deleting and restoring are
 * commands. Taking, renaming and deleting, and importing the history (#649), need Project[Edit];
 * restoring as a new project needs the createProjects role permission, and restoring over the
 * project needs Project[Delete].
 */
@Injectable({ providedIn: 'root' })
export class BaselineService {
  private readonly http = inject(HttpClient);
  private readonly commandService = inject(CommandService);

  /** Newest first. */
  list(projectName: string): Promise<BaselineDto[]> {
    return firstValueFrom(this.http.get<BaselineDto[]>(projectApiUrl(projectName, 'baselines')));
  }

  /** What changed from baseline `from` to `to`, another baseline's id or 'now'. */
  diff(projectName: string, from: number, to: number | 'now'): Promise<BaselineDiffDto> {
    return firstValueFrom(this.http.get<BaselineDiffDto>(projectApiUrl(projectName, 'baselines', 'diff'),
      { params: { from: String(from), to: String(to) } }));
  }

  /** The stored export, through HttpClient so the request carries the bearer token. */
  download(projectName: string, id: number): Promise<Blob> {
    return firstValueFrom(this.http.get(projectApiUrl(projectName, 'baselines', id, 'xml'),
      { responseType: 'blob' }));
  }

  /** #649: every baseline and its metadata, as one zip. */
  exportHistory(projectName: string): Promise<Blob> {
    return firstValueFrom(this.http.get(projectApiUrl(projectName, 'baselines', 'archive'),
      { responseType: 'blob' }));
  }

  /**
   * #649: import an archive from exportHistory. One of a project with another name is refused with
   * the code OTHER_PROJECT unless `confirmOtherProject`.
   */
  importHistory(projectName: string, archive: File,
    confirmOtherProject = false): Promise<CommandResult<BaselineHistoryImportDto>> {
    return this.commandService.executeWithFile<BaselineHistoryImportDto>('ImportBaselineHistory',
      { projectName, confirmOtherProject }, archive);
  }

  take(projectName: string, name: string): Promise<CommandResult<BaselineDto>> {
    return this.commandService.execute<BaselineDto>('CreateBaseline', { projectName, name });
  }

  rename(projectName: string, baselineId: number, name: string): Promise<CommandResult<BaselineDto>> {
    return this.commandService.execute<BaselineDto>('EditBaseline', { projectName, baselineId, name });
  }

  delete(projectName: string, baselineId: number): Promise<CommandResult<unknown>> {
    return this.commandService.execute('DeleteBaseline', { projectName, baselineId });
  }

  /** Import the baseline as a new project; returns the new project. */
  restore(projectName: string, baselineId: number, newName?: string): Promise<CommandResult<ProjectDto>> {
    const input: Record<string, unknown> = { projectName, baselineId };
    if (newName?.trim()) input['newName'] = newName.trim();
    return this.commandService.execute<ProjectDto>('RestoreBaseline', input);
  }

  /** #610: whose access restoring the baseline's stakeholders over the project would change. */
  accessChanges(projectName: string, id: number): Promise<BaselineAccessPreviewDto> {
    return firstValueFrom(this.http.get<BaselineAccessPreviewDto>(
      projectApiUrl(projectName, 'baselines', id, 'access-changes')));
  }

  /** #610: put the project's content back to the baseline, with the chosen settings. */
  restoreOver(projectName: string, baselineId: number, expectedProjectVersion: number,
    restore: RestorePart[]): Promise<CommandResult<RestoreBaselineResultDto>> {
    return this.commandService.execute<RestoreBaselineResultDto>('RestoreBaselineOverProject',
      { projectName, baselineId, expectedProjectVersion, restore });
  }
}
