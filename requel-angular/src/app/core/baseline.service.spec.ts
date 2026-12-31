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

describe('BaselineService: the history archive (#649)', () => {
  let service: BaselineService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BaselineService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('downloads the archive as a blob', async () => {
    const answer = service.exportHistory('My Project');
    const request = http.expectOne(r => r.url.endsWith('/projects/My%20Project/baselines/archive'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['PK']));
    expect((await answer).size).toBe(2);
  });

  it('uploads one beside its input, and passes on the code of a refusal', async () => {
    const archive = new File(['PK'], 'history.zip');
    const answer = service.importHistory('My Project', archive);
    const request = http.expectOne(r => r.url.endsWith('/commands/ImportBaselineHistory'));
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('history.zip');
    expect(JSON.parse(await (body.get('input') as Blob).text()))
      .toEqual({ projectName: 'My Project', confirmOtherProject: false });
    request.flush({ error: 'OTHER_PROJECT', message: 'Not this one.' }, { status: 409, statusText: 'Conflict' });
    expect(await answer).toMatchObject({ success: false, code: 'OTHER_PROJECT', error: 'Not this one.' });
  });
});
