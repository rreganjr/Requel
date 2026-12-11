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
import { ModelRelationshipService } from './model-relationship.service';

describe('ModelRelationshipService (#584)', () => {
  let service: ModelRelationshipService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ModelRelationshipService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('listRelationships() reads the project\'s list', async () => {
    const promise = service.listRelationships('My Project');
    const req = httpMock.expectOne('/api/projects/My%20Project/relationships');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'Shop' }]);
    expect((await promise)[0].name).toBe('Shop');
  });

  it('getRelationship() reads one by id', async () => {
    const promise = service.getRelationship('My Project', 5);
    const req = httpMock.expectOne('/api/projects/My%20Project/relationships/5');
    req.flush({ id: 5, name: 'Web App' });
    expect((await promise).id).toBe(5);
  });
});
