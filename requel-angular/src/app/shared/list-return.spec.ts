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
import { Router, provideRouter } from '@angular/router';
import { LIST_URL_STATE, carriedListState, listCommands, listReturn, projectNameOf } from './list-return';

describe('The way back to a list (#632)', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
  });

  it('is one of the project\'s own lists, with its state', () => {
    expect(listReturn(router, '/projects/Harbor%20Transit/use-cases?q=tap&view=diagram', 'Harbor Transit')).toEqual({
      section: 'use-cases', label: 'Use cases', commands: ['/projects', 'Harbor Transit', 'use-cases'],
      queryParams: { q: 'tap', view: 'diagram' },
    });
  });

  it('#621: is the Model page too, where it was left', () => {
    expect(listReturn(router, '/projects/P/model?tab=findings&item=SE-7Q2K9M', 'P')).toEqual({
      section: 'model', label: 'Model', commands: ['/projects', 'P', 'model'],
      queryParams: { tab: 'findings', item: 'SE-7Q2K9M' },
    });
    expect(listReturn(router, '/projects/P/model/elements/SE-7Q2K9M', 'P')).toBeNull();
  });

  it('is an Admin list too, which has no owner (#641)', () => {
    expect(listReturn(router, '/users?role=x&q=a%20b', '', '')).toEqual({
      section: 'users', label: 'Users', commands: ['/users'], queryParams: { role: 'x', q: 'a b' },
    });
    for (const url of ['/users/nina', '/projects/P/goals', '/tags', '//evil.example/users', '/']) {
      expect(listReturn(router, url, '', ''), url).toBeNull();
    }
    expect(listCommands('P', 'goals')).toEqual(['/projects', 'P', 'goals']);
    expect(listCommands('', 'users', '')).toEqual(['/users']);
  });

  it.each([
    null, undefined, 7, '', 'goals', 'https://evil.example/projects/P/goals', '//evil.example', 'javascript:alert(1)',
    '//evil.example/projects/P/goals', '/\\evil.example', '/projects/Other/goals', '/projects/P', '/projects/P/goals/1',
    '/projects/P/constructor', '/projects/P/search?q=x', '/users', '/projects/%E0%A4%A/goals',
  ])('is nothing for %s', url => {
    expect(listReturn(router, url, 'P')).toBeNull();
  });

  it('knows which project a page is in', () => {
    expect(projectNameOf(router, '/projects/Harbor%20Transit')).toBe('Harbor Transit');
    expect(projectNameOf(router, '/projects/P/goals/GO-1?x=1#y')).toBe('P');
    for (const url of ['/', '/projects', '/projects/new', '/users/1', '/projects/%E0%A4%A']) {
      expect(projectNameOf(router, url)).toBeNull();
    }
  });

  it('#625: is kept on the entries a page adds to the history, and nothing else is', () => {
    const before = history.state;
    try {
      history.replaceState({ [LIST_URL_STATE]: '/projects/P/goals?q=x', navigationId: 4 }, '');
      expect(carriedListState()).toEqual({ [LIST_URL_STATE]: '/projects/P/goals?q=x' });
      history.replaceState({ navigationId: 5 }, '');
      expect(carriedListState()).toBeUndefined();
    } finally {
      history.replaceState(before, '');
    }
  });
});
