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
import { ENTITY_ROUTES, entityFragment, entityNotesParams, entityRoute, entityTypeLabel, itemRef, keyType } from './entity-routes';

describe('entityTypeLabel (#622)', () => {
  it('names an item\'s type in words, both kinds of stakeholder the same', () => {
    expect(['Goal', 'UseCase', 'UserStakeholder', 'NonUserStakeholder', 'GlossaryTerm', 'Project'].map(entityTypeLabel))
      .toEqual(['Goal', 'Use case', 'Stakeholder', 'Stakeholder', 'Glossary term', 'Project']);
  });
});

describe('itemRef (#609, #648)', () => {
  it('reads digits as an id', () => {
    expect(itemRef('7')).toBe(7);
    expect(itemRef('999999')).toBe(999999);
  });

  it('reads anything with a known prefix and a hyphen as a key, in any case', () => {
    expect(itemRef('GO-7Q2K9M')).toBe('GO-7Q2K9M');
    expect(itemRef('sh-7q2k9m')).toBe('sh-7q2k9m');
    expect(itemRef('RP-123456')).toBe('RP-123456');
  });

  it.each(['abc', '999999.', '-1', '0', '07', '1e3', ' 7', 'new', 'new-user', 'XX-7Q2K9M', 'GO-7Q2K9',
    'GO7Q2K9M', '', null, undefined])('refuses %s', value => {
    expect(itemRef(value as string | null | undefined)).toBeNull();
  });
});

describe('keyType (#648)', () => {
  it.each([['GO', 'Goal'], ['ST', 'Story'], ['AC', 'Actor'], ['UC', 'UseCase'], ['SC', 'Scenario'],
    ['SP', 'Step'], ['GT', 'GlossaryTerm'], ['SE', 'SolutionElement'], ['RL', 'ModelRelationship'],
    ['SH', 'Stakeholder'], ['RP', 'ReportGenerator']])('reads %s as a %s, which has a page', (prefix, type) => {
    expect(keyType(`${prefix}-7Q2K9M`)).toBe(type);
    expect(ENTITY_ROUTES[type]).toBeDefined();
  });

  it('is null for text that is not a key', () => {
    expect(keyType('XX-7Q2K9M')).toBeNull();
    expect(keyType('123')).toBeNull();
  });
});

describe('entityRoute (#609)', () => {
  it.each(Object.entries(ENTITY_ROUTES))('links a %s to its page', (type, segment) => {
    expect(entityRoute('P', type, 7)).toEqual(['/projects', 'P', ...segment.split('/'), '7']);
    expect(entityFragment(type)).toBeUndefined();
  });

  it('#648: links by the key when there is one, else by the id', () => {
    expect(entityRoute('P', 'Goal', 7, 'GO-7Q2K9M')).toEqual(['/projects', 'P', 'goals', 'GO-7Q2K9M']);
    expect(entityRoute('P', 'Goal', 7, null)).toEqual(['/projects', 'P', 'goals', '7']);
    expect(entityRoute('P', 'Goal', null, 'GO-7Q2K9M')).toEqual(['/projects', 'P', 'goals', 'GO-7Q2K9M']);
  });

  it('links the project to its overview, at its notes and issues', () => {
    expect(entityRoute('P', 'Project', 3)).toEqual(['/projects', 'P']);
    expect(entityFragment('Project')).toBe('annotations');
  });

  it('has no link for a type without a page, or without an id', () => {
    expect(entityRoute('P', 'Annotation', 3)).toBeNull();
    expect(entityRoute('P', 'Goal', null)).toBeNull();
  });

  it("#625, #626, #627, #630, #633: opens a use case, a story, a goal, an actor or a term at its Notes & issues tab, and other pages as they are", () => {
    expect(entityNotesParams('UseCase')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('Story')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('Goal')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('Actor')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('GlossaryTerm')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('SolutionElement')).toBeUndefined();
    expect(entityNotesParams('Project')).toBeUndefined();
  });

  it('#628: opens a scenario and a step at theirs', () => {
    expect(entityNotesParams('Scenario')).toEqual({ tab: 'notes' });
    expect(entityNotesParams('Step')).toEqual({ tab: 'notes' });
  });
});
