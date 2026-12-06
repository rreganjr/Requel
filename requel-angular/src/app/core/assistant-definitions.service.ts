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
import { CommandService } from './command.service';
import { projectApiUrl } from './api-url';
import {
  DefinitionDetailDto, DefinitionDraft, DefinitionScope, ProjectDefinitionDto,
} from '../models/assistant-definition';

/** A scope as the service takes it: a project's name, or (#370) a scope. */
type Scope = string | DefinitionScope;

function scopeOf(scope: Scope): DefinitionScope {
  return typeof scope === 'string' ? { kind: 'project', name: scope } : scope;
}

/** The command input naming the scope. */
function target(scope: Scope): Record<string, string> {
  const s = scopeOf(scope);
  return s.kind === 'organization' ? { organizationName: s.name } : { projectName: s.name };
}

function url(scope: Scope, ...path: string[]): string {
  const s = scopeOf(scope);
  return s.kind === 'organization'
    ? ['/api/admin/organizations', s.name, ...path].map((p, i) => i === 0 ? p : encodeURIComponent(p)).join('/')
    : projectApiUrl(s.name, ...path);
}

/**
 * A project's assistant definitions (issue #264), or (#370) an organization's, which only a
 * SystemAdmin reads and writes. A project's need AssistantDefinition[Edit]; writes go through the
 * command endpoint, and edit, revert and delete send back the lockVersion they read (a stale one
 * is a 409).
 */
@Injectable({ providedIn: 'root' })
export class AssistantDefinitionsService {
  constructor(private http: HttpClient, private commandService: CommandService) {}

  list(scope: Scope): Promise<ProjectDefinitionDto[]> {
    return firstValueFrom(this.http.get<ProjectDefinitionDto[]>(url(scope, 'definitions')));
  }

  get(scope: Scope, key: string): Promise<DefinitionDetailDto> {
    return firstValueFrom(this.http.get<DefinitionDetailDto>(url(scope, 'definitions', key)));
  }

  create(scope: Scope, draft: DefinitionDraft) {
    return this.commandService.execute<ProjectDefinitionDto>('CreateAssistantDefinition',
      { ...target(scope), ...draft });
  }

  edit(scope: Scope, version: number, draft: DefinitionDraft) {
    return this.commandService.execute<ProjectDefinitionDto>('EditAssistantDefinition',
      { ...target(scope), version, ...draft });
  }

  /** Copy the layer below (bundled, or the organization's for a project) into the scope. */
  fork(scope: Scope, key: string) {
    return this.commandService.execute<ProjectDefinitionDto>('ForkAssistantDefinition',
      { ...target(scope), key });
  }

  /** Drop the scope's copy; the layer below runs again. */
  revert(scope: Scope, key: string, version: number) {
    return this.commandService.execute('RevertAssistantDefinition', { ...target(scope), key, version });
  }

  /** Delete a definition the scope created. */
  delete(scope: Scope, key: string, version: number) {
    return this.commandService.execute('DeleteAssistantDefinition', { ...target(scope), key, version });
  }
}
