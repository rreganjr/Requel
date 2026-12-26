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
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CorpusSet } from '../models/corpus';
import { CorpusService } from './corpus.service';

const PROJECT: CorpusSet = { projectId: 7, set: 'PROJECT', root: null };
const GOAL: CorpusSet = { projectId: 7, set: 'GOAL', root: 'GO-7Q2K9M' };

describe('CorpusService (#266, #639)', () => {
  let service: CorpusService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CorpusService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads the scope and whether AI can review it', async () => {
    const scope = service.scope(GOAL);
    http.expectOne('/api/ai/corpus/scope?projectId=7&set=GOAL&rootId=GO-7Q2K9M').flush({ total: 3 });
    expect((await scope).total).toBe(3);
    const ai = service.aiAvailability(7, 'GOAL');
    http.expectOne('/api/ai/corpus/availability?projectId=7&set=GOAL').flush({ available: true, reason: null });
    expect((await ai).available).toBe(true);
  });

  it('queues a run and hands back its id', async () => {
    const queued = service.request(PROJECT, 'CANDIDATES');
    const request = http.expectOne('/api/ai/corpus?projectId=7&set=PROJECT&mode=CANDIDATES');
    expect(request.request.method).toBe('POST');
    request.flush({ runId: 'r1' });
    expect(await queued).toBe('r1');
  });

  it('reads one run by its id, and the latest or none', async () => {
    const run = service.run(7, 'a/b');
    http.expectOne('/api/ai/corpus/runs/a%2Fb?projectId=7').flush({ runId: 'a/b' });
    expect((await run).runId).toBe('a/b');
    const latest = service.latest(GOAL, 'ANALYSIS');
    http.expectOne('/api/ai/corpus/runs/latest?projectId=7&set=GOAL&rootId=GO-7Q2K9M&mode=ANALYSIS').flush(null, { status: 204, statusText: 'No Content' });
    expect(await latest).toBeNull();
  });
});
