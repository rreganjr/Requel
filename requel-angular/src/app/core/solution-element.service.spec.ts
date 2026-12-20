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
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { SolutionElementService } from './solution-element.service';

describe('SolutionElementService (#584)', () => {
  let service: SolutionElementService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(SolutionElementService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('listElements() reads the project\'s list', async () => {
    const promise = service.listElements('My Project');
    const req = httpMock.expectOne('/api/projects/My%20Project/solution-elements');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'Shop' }]);
    expect((await promise)[0].name).toBe('Shop');
  });

  it('getElement() reads one by id', async () => {
    const promise = service.getElement('My Project', 5);
    const req = httpMock.expectOne('/api/projects/My%20Project/solution-elements/5');
    req.flush({ id: 5, name: 'Web App' });
    expect((await promise).id).toBe(5);
  });
});
