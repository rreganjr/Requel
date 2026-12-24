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
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BaselineService } from './baseline.service';

describe('BaselineService: restoring over a project (#610)', () => {
  let service: BaselineService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BaselineService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads whose access would change', async () => {
    const answer = service.accessChanges('My Project', 7);
    http.expectOne(r => r.url.endsWith('/projects/My%20Project/baselines/7/access-changes'))
      .flush({ changes: [], missingAccounts: ['gone'], ownAccessKept: true });
    expect((await answer).missingAccounts).toEqual(['gone']);
  });

  it('sends the baseline, the version it was read at and the chosen settings', async () => {
    const answer = service.restoreOver('My Project', 7, 3, ['DICTIONARY']);
    const request = http.expectOne(r => r.url.endsWith('/commands/RestoreBaselineOverProject'));
    expect(request.request.body).toEqual({ projectName: 'My Project', baselineId: 7,
      expectedProjectVersion: 3, restore: ['DICTIONARY'] });
    request.flush({ success: true, entity: { projectName: 'My Project' } });
    expect((await answer).success).toBe(true);
  });
});
