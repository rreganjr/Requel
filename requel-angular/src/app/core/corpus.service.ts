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
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CorpusMode, CorpusRunDto, CorpusScopeDto, CorpusSet, CorpusSetKind } from '../models/corpus';
import { AiReviewAvailability } from '../models/ai-review';

/**
 * Issue #266: the consistency review (#639) of a project, or of a goal or use case with what hangs off
 * it. Never triggered by an edit. The server calls it a corpus run.
 */
@Injectable({ providedIn: 'root' })
export class CorpusService {
  constructor(private http: HttpClient) {}

  /**
   * Issue #486: whether an AI review of this kind of set can run in the project (AI on, the project
   * allowlisted, a definition that covers it), and why not. Scanning the wording needs no AI.
   */
  aiAvailability(projectId: number, set: CorpusSetKind): Promise<AiReviewAvailability> {
    return firstValueFrom(this.http.get<AiReviewAvailability>('/api/ai/corpus/availability',
      { params: new HttpParams().set('projectId', projectId).set('set', set) }));
  }

  /** #639: the items a run over the set would compare. */
  scope(set: CorpusSet): Promise<CorpusScopeDto> {
    return firstValueFrom(this.http.get<CorpusScopeDto>('/api/ai/corpus/scope', { params: this.params(set) }));
  }

  /** Queue a run; it finishes in the background. Its id, or null when it couldn't be queued. */
  async request(set: CorpusSet, mode: CorpusMode): Promise<string | null> {
    const queued = await firstValueFrom(this.http.post<{ runId: string | null }>('/api/ai/corpus', null,
      { params: this.params(set).set('mode', mode) }));
    return queued.runId;
  }

  /** #639: one run of the project, whatever has run since. */
  run(projectId: number, runId: string): Promise<CorpusRunDto> {
    return firstValueFrom(this.http.get<CorpusRunDto>(`/api/ai/corpus/runs/${encodeURIComponent(runId)}`,
      { params: new HttpParams().set('projectId', projectId) }));
  }

  /** The latest run over the set, or null when there is none. */
  async latest(set: CorpusSet, mode: CorpusMode): Promise<CorpusRunDto | null> {
    const run = await firstValueFrom(this.http.get<CorpusRunDto | null>('/api/ai/corpus/runs/latest',
      { params: this.params(set).set('mode', mode) }));
    return run ?? null;
  }

  private params({ projectId, set, root }: CorpusSet): HttpParams {
    const params = new HttpParams().set('projectId', projectId).set('set', set);
    return root != null ? params.set('rootId', root) : params;
  }
}
