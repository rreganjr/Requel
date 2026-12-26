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
import { tagCreator, tagSlug, taggableTypeLabel } from './tag';

describe('Tags as the server keeps them (#641)', () => {
  // The same cases as the server's TagNormalizer.
  it.each([
    ['Business Rule', 'business-rule'], ['  In -- progress! ', 'in-progress'], ['v1.2', 'v1-2'], ['Ünï', 'n'], ['!!', ''], ['', ''],
  ])('stores %j as %j', (typed, stored) => {
    expect(tagSlug(typed)).toBe(stored);
  });

  it('says who made one', () => {
    expect(tagCreator({ createdBy: 'Maya Chen [maya.chen]' })).toBe('Maya Chen');
    expect(tagCreator({ createdBy: '[maya.chen]' })).toBe('maya.chen');
    expect(tagCreator({ createdBy: 'admin' })).toBe('admin');
    expect(tagCreator({ createdBy: null })).toBe('');
  });

  it('names the item types, and one it does not know as the server does', () => {
    expect(taggableTypeLabel('UseCase')).toBe('Use cases');
    expect(taggableTypeLabel('Widget')).toBe('Widget');
  });
});
