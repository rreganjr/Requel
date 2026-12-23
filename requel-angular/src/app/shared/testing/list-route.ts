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
import { ActivatedRoute, Params, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, map } from 'rxjs';
import { vi } from 'vitest';

/**
 * A project list's route for a spec (#632), with its query parameters as a list state reads and
 * writes them: {@link follow} makes the router's in-place navigations change them, as the real one
 * does, and leaves every other navigation as a recorded call.
 */
export class FakeListRoute {
  private readonly query$: BehaviorSubject<Params>;
  readonly provider;

  constructor(query: Params = {}, projectName = 'proj1') {
    this.query$ = new BehaviorSubject<Params>(query);
    const paramMap = convertToParamMap({ name: projectName });
    this.provider = { provide: ActivatedRoute, useValue: {
      snapshot: { paramMap },
      paramMap: new BehaviorSubject(paramMap),
      queryParamMap: this.query$.pipe(map(convertToParamMap)),
    } };
  }

  get query(): Params {
    return this.query$.value;
  }

  set query(params: Params) {
    this.query$.next(params);
  }

  follow(router: Router) {
    return vi.spyOn(router, 'navigate').mockImplementation(async (commands, extras) => {
      if (commands.length === 0) {
        const merged = { ...this.query, ...extras?.queryParams };
        this.query = Object.fromEntries(Object.entries(merged).filter(([, value]) => value != null));
      }
      return true;
    });
  }
}
