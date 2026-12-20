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
import { ENTITY_ROUTES, entityFragment, entityRoute, routeId } from './entity-routes';

describe('routeId (#609)', () => {
  it('reads a positive whole number', () => {
    expect(routeId('7')).toBe(7);
    expect(routeId('999999')).toBe(999999);
  });

  it.each(['abc', '999999.', '-1', '0', '07', '1e3', ' 7', '', null, undefined])('refuses %s', value => {
    expect(routeId(value as string | null | undefined)).toBeNull();
  });
});

describe('entityRoute (#609)', () => {
  it.each(Object.entries(ENTITY_ROUTES))('links a %s to its page', (type, segment) => {
    expect(entityRoute('P', type, 7)).toEqual(['/projects', 'P', ...segment.split('/'), '7']);
    expect(entityFragment(type)).toBeUndefined();
  });

  it('links the project to its overview, at its notes and issues', () => {
    expect(entityRoute('P', 'Project', 3)).toEqual(['/projects', 'P']);
    expect(entityFragment('Project')).toBe('annotations');
  });

  it('has no link for a type without a page, or without an id', () => {
    expect(entityRoute('P', 'Annotation', 3)).toBeNull();
    expect(entityRoute('P', 'Goal', null)).toBeNull();
  });
});
