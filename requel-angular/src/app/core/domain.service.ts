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
import { AnswerDecision, DomainContent, DomainDraftDto, DomainDraftReviewDto } from '../models/domain-draft';
import { AddDomainResultDto, DomainDto, DomainSummaryDto, ProjectDomainDto } from '../models/domain';
import { CommandService } from './command.service';
import { CommandResult } from '../models/command';

/**
 * #514: domains. Loading one from a file is the LoadDomain command (SystemAdmin, REST and CLI).
 * #516: adding one to a project, a project's domains, and hiding one (SystemAdmin).
 * #646: editing one as a draft and publishing it (SystemAdmin).
 */
@Injectable({ providedIn: 'root' })
export class DomainService {
  private readonly http = inject(HttpClient);
  private readonly commands = inject(CommandService);

  /** By name. */
  list(): Promise<DomainSummaryDto[]> {
    return firstValueFrom(this.http.get<DomainSummaryDto[]>('/api/domains'));
  }

  get(key: string): Promise<DomainDto> {
    return firstValueFrom(this.http.get<DomainDto>(`/api/domains/${encodeURIComponent(key)}`));
  }

  /** #516: the domains a project has. */
  projectDomains(projectName: string): Promise<ProjectDomainDto[]> {
    return firstValueFrom(this.http.get<ProjectDomainDto[]>(
      `/api/projects/${encodeURIComponent(projectName)}/domains`));
  }

  /**
   * #516: copies the domain's base set into the project and raises its first questions. #644: only at
   * the version the user reviewed; the server refuses another with DOMAIN_VERSION_CHANGED.
   */
  add(projectName: string, domainKey: string, expectedVersion: number): Promise<CommandResult<AddDomainResultDto>> {
    return this.commands.execute<AddDomainResultDto>('AddDomain', { projectName, domainKey, expectedVersion });
  }

  /** #516: hide a domain from the project wizard and Add domain, or show it again (SystemAdmin). */
  setHidden(domainKey: string, hidden: boolean): Promise<CommandResult<unknown>> {
    return this.commands.execute('HideDomain', { domainKey, hidden });
  }

  /** #646: the domain's draft or, when it has none, what one would start from. */
  draft(key: string): Promise<DomainDraftDto> {
    return firstValueFrom(this.http.get<DomainDraftDto>(this.draftUrl(key)));
  }

  /** #646: the saved draft as the domain's page would show it. */
  previewDraft(key: string): Promise<DomainDto> {
    return firstValueFrom(this.http.get<DomainDto>(`${this.draftUrl(key)}/preview`));
  }

  /** #646: what publishing the saved draft would do. */
  reviewDraft(key: string): Promise<DomainDraftReviewDto> {
    return firstValueFrom(this.http.get<DomainDraftReviewDto>(`${this.draftUrl(key)}/review`));
  }

  /** #646: saves all of the draft. `revision` is the one the changes were made to; null makes the draft. */
  saveDraft(domainKey: string, revision: string | null, baseVersion: number,
            content: DomainContent): Promise<CommandResult<DomainDraftDto>> {
    return this.commands.execute<DomainDraftDto>('SaveDomainDraft', { domainKey, revision, baseVersion, content });
  }

  discardDraft(domainKey: string, revision: string): Promise<CommandResult<unknown>> {
    return this.commands.execute('DiscardDomainDraft', { domainKey, revision });
  }

  /** #646: keeps the draft after another version was loaded, to replace that one. */
  rebaseDraft(domainKey: string, revision: string, version: number): Promise<CommandResult<DomainDraftDto>> {
    return this.commands.execute<DomainDraftDto>('RebaseDomainDraft', { domainKey, revision, version });
  }

  publishDraft(domainKey: string, revision: string,
               decisions: Record<string, AnswerDecision>): Promise<CommandResult<{ version: number }>> {
    return this.commands.execute<{ version: number }>('PublishDomainDraft', { domainKey, revision, decisions });
  }

  private draftUrl(key: string): string {
    return `/api/domains/${encodeURIComponent(key)}/draft`;
  }
}
