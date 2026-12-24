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
import {
  ApplyDocumentImportResultDto, ImportAvailabilityDto, ImportDecision, ImportMode, ImportPayload,
  ImportSessionDto,
} from '../models/document-import';

/** #503: importing requirements from a text or Markdown document; #511 drafting them from an idea. */
@Injectable({ providedIn: 'root' })
export class DocumentImportService {
  private readonly http = inject(HttpClient);
  private readonly commandService = inject(CommandService);

  /** Whether an import of the mode can start in the project, and the limits. */
  availability(projectName: string, mode: ImportMode = 'EXTRACT'): Promise<ImportAvailabilityDto> {
    return firstValueFrom(this.http.get<ImportAvailabilityDto>(
      projectApiUrl(projectName, 'imports', 'availability'), { params: { mode } }));
  }

  /** #511: whether an import of the mode could start in a project not created yet. */
  serverAvailability(mode: ImportMode = 'PROPOSE'): Promise<ImportAvailabilityDto> {
    return firstValueFrom(this.http.get<ImportAvailabilityDto>('/api/imports/availability',
      { params: { mode } }));
  }

  /** The project's import sessions, newest first, without candidates. */
  list(projectName: string): Promise<ImportSessionDto[]> {
    return firstValueFrom(this.http.get<ImportSessionDto[]>(projectApiUrl(projectName, 'imports')));
  }

  get(projectName: string, sessionId: number): Promise<ImportSessionDto> {
    return firstValueFrom(this.http.get<ImportSessionDto>(projectApiUrl(projectName, 'imports', sessionId)));
  }

  /** Start from pasted text. */
  startText(projectName: string, sourceTitle: string, text: string,
            mediaType: 'text/plain' | 'text/markdown' = 'text/markdown'): Promise<CommandResult<ImportSessionDto>> {
    return this.commandService.execute<ImportSessionDto>('StartDocumentImport',
      { projectName, sourceTitle, text, mediaType });
  }

  /** #511: draft requirements from a rough idea. */
  startIdea(projectName: string, sourceTitle: string, idea: string): Promise<CommandResult<ImportSessionDto>> {
    return this.commandService.execute<ImportSessionDto>('StartDocumentImport',
      { projectName, sourceTitle, text: idea, mediaType: 'text/plain', mode: 'PROPOSE' });
  }

  /** #587: propose a C4 model from the project's requirements; the server lists them. */
  startModel(projectName: string): Promise<CommandResult<ImportSessionDto>> {
    return this.commandService.execute<ImportSessionDto>('StartDocumentImport',
      { projectName, mode: 'MODEL' });
  }

  /** Start from a .md or .txt file; the title defaults to the file's name. */
  startFile(projectName: string, file: File, sourceTitle?: string): Promise<CommandResult<ImportSessionDto>> {
    const input: Record<string, unknown> = { projectName };
    if (sourceTitle?.trim()) input['sourceTitle'] = sourceTitle.trim();
    return this.commandService.executeWithFile<ImportSessionDto>('StartDocumentImport', input, file);
  }

  decide(projectName: string, sessionId: number, candidateIds: number[], decision: ImportDecision,
         editedPayload?: ImportPayload): Promise<CommandResult<ImportSessionDto>> {
    const input: Record<string, unknown> = { projectName, sessionId, candidateIds, decision };
    if (editedPayload) input['editedPayload'] = editedPayload;
    return this.commandService.execute<ImportSessionDto>('DecideImportCandidates', input);
  }

  /**
   * Create or update what the accepted candidates describe. #619: with {@code keepRemaining} the
   * session stays while anything in it is left to review, apply again or resolve.
   */
  apply(projectName: string, sessionId: number, keepRemaining = false):
      Promise<CommandResult<ApplyDocumentImportResultDto>> {
    return this.commandService.execute<ApplyDocumentImportResultDto>('ApplyDocumentImport',
      keepRemaining ? { projectName, sessionId, keepRemaining } : { projectName, sessionId });
  }

  discard(projectName: string, sessionId: number): Promise<CommandResult<unknown>> {
    return this.commandService.execute('DiscardDocumentImport', { projectName, sessionId });
  }
}
