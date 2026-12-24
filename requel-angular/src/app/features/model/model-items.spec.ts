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
import { C4ViewDto } from '../../models/diagram';
import { SolutionElementDto } from '../../models/solution-element';
import { ModelIndex, countFindings, describeItem, severityOf, viewFor, whyNotDrawn } from './model-items';
import { API, CART, CONTAINERS, CONTEXT, PAY, STORE, USES, VISITOR, WEB } from './testing/model-fixture';

describe('model items (#621)', () => {
  const index = new ModelIndex([STORE, API, WEB, CART, PAY], [USES]);
  const item = (e: { id: number | null }, entityType = 'SolutionElement') => index.of({ entityType, id: e.id, name: '' })!;

  it('tells items with the same id apart by type, and finds them by key in any case', () => {
    expect(item(WEB).ref.name).toBe('Web App');
    expect(item(VISITOR, 'Actor').ref.name).toBe('Visitor');
    expect(item(USES, 'ModelRelationship').ref.name).toBe('Visitor → Web App');
    expect(index.named('rl-000002')).toBe(item(USES, 'ModelRelationship'));
    expect(index.named('SE-NOPE00')).toBeUndefined();
    expect(index.named(null)).toBeUndefined();
  });

  it('names an item without a key by type and id', () => {
    const plain = new ModelIndex([{ ...API, entityKey: null }], []);
    expect(plain.items[0].key).toBe('SolutionElement:4');
    expect(plain.named('solutionelement:4')).toBe(plain.items[0]);
  });

  it('says what an item is and where', () => {
    expect(describeItem(item(CART))).toBe('Component · Storefront / Web App');
    expect(describeItem(item(PAY))).toBe('System · external');
    expect(describeItem(item(VISITOR, 'Actor'))).toBe('Actor');
  });

  it('survives a parent that is missing, or a loop', () => {
    const loop: SolutionElementDto = { ...CART, parent: { entityType: 'SolutionElement', id: 3, name: '' } };
    expect(new ModelIndex([loop, WEB], []).items.map(i => i.path)).toEqual(['', '']);
  });

  describe('the diagram to open for an item', () => {
    const other: C4ViewDto = { system: { entityType: 'SolutionElement', id: 9, name: 'Admin' }, type: 'container', title: 'Containers: Admin',
      items: [...CONTAINERS.items] };
    const views = [other, CONTEXT, CONTAINERS];

    it('is the one being looked at when that shows it', () => {
      expect(viewFor(item(WEB), views, other)).toBe(other);
    });
    it("is a container's own system's, and a system's own context view", () => {
      expect(viewFor(item(WEB), views, CONTEXT)).toBe(CONTAINERS);
      expect(viewFor(item(STORE), views, null)).toBe(CONTEXT);
    });
    it('for anything else is the same system\'s, then any', () => {
      expect(viewFor(item(VISITOR, 'Actor'), [other, CONTAINERS], { ...CONTEXT, items: [] })).toBe(CONTAINERS);
      expect(viewFor(item(VISITOR, 'Actor'), [other], null)).toBe(other);
    });
    it('is none when nothing shows it', () => {
      expect(viewFor(item(CART), views, CONTEXT)).toBeNull();
    });
  });

  it('explains each way of not being drawn', () => {
    expect(whyNotDrawn(item(CART))).toContain('stop at containers');
    expect(whyNotDrawn(item(PAY))).toContain('has a relationship with it');
    expect(whyNotDrawn(item(USES, 'ModelRelationship'))).toContain('No line');
    expect(whyNotDrawn(item(API))).toContain('its system is external');
    expect(whyNotDrawn(new ModelIndex([{ ...CART, kind: 'MODULE' }], []).items[0])).toContain('Modules');
  });

  it('counts findings by severity, and takes a new severity for a note', () => {
    const f = (severity: string) => ({ severity, type: '', message: '', subject: null });
    expect(countFindings([f('ERROR'), f('WARNING'), f('ERROR'), f('IGNORE')])).toBe('2 errors, 1 warning, 1 note');
    expect(countFindings([])).toBe('');
    expect(severityOf(f('SOMETHING'))).toBe('INFO');
  });
});
