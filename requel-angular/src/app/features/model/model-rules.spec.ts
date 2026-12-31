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
import { SolutionElementDto, SolutionElementKind } from '../../models/solution-element';
import { ModelRelationshipDto } from '../../models/model-relationship';
import {
  allowedParents, ancestorIds, buildElementTree, descendantIds, filterElements, forbiddenEnds, isSiblingDrop, moveProblem, resolveDrop,
} from './model-rules';

function el(id: number, name: string, kind: SolutionElementKind, parentId: number | null, depth = 0): SolutionElementDto {
  return {
    id, version: 0, name, kind, depth,
    parent: parentId == null ? null : { entityType: 'SolutionElement', id: parentId, name: 'p' + parentId },
  };
}

// Shop (system) > Web App, API (containers); API > Orders (component) > Pricing (module) > Rules (module)
// Mail (second system) > Sender (container)
const SHOP = el(1, 'Shop', 'SYSTEM', null);
const WEB = el(2, 'Web App', 'CONTAINER', 1, 1);
const API = el(3, 'API', 'CONTAINER', 1, 1);
const ORDERS = el(4, 'Orders', 'COMPONENT', 3, 2);
const PRICING = el(5, 'Pricing', 'MODULE', 4, 3);
const RULES = el(6, 'Rules', 'MODULE', 5, 4);
const MAIL = el(7, 'Mail', 'SYSTEM', null);
const SENDER = el(8, 'Sender', 'CONTAINER', 7, 1);
const ALL = [SHOP, WEB, API, ORDERS, PRICING, RULES, MAIL, SENDER];

describe('model rules (#584)', () => {
  it('builds the tree from the list read, systems at the root', () => {
    const tree = buildElementTree(ALL);
    expect(tree.map(n => n.data!.name)).toEqual(['Shop', 'Mail']);
    expect(tree[0].children!.map(n => n.data!.name)).toEqual(['Web App', 'API']);
    expect(tree[0].children![1].children![0].children![0].children![0].data!.name).toBe('Rules');
    expect(tree[0].draggable).toBe(false);
    expect(tree[0].children![0].draggable).toBe(true);
    expect(tree[0].children![0].leaf).toBe(true);
    expect(tree[0].leaf).toBe(false);
  });

  it('finds ancestors nearest first, and descendants at any depth', () => {
    expect(ancestorIds(6, ALL)).toEqual([5, 4, 3, 1]);
    expect(ancestorIds(1, ALL)).toEqual([]);
    expect(descendantIds(3, ALL).sort()).toEqual([4, 5, 6]);
    expect(descendantIds(2, ALL)).toEqual([]);
  });

  it('allows a container only in a system, and not the one it is in', () => {
    expect(moveProblem(WEB, MAIL, ALL)).toBeNull();
    expect(moveProblem(WEB, SHOP, ALL)).toBe('Web App is already in Shop.');
    expect(moveProblem(WEB, API, ALL)).toBe('A container sits in a system; API is a container.');
    expect(moveProblem(WEB, null, ALL)).toBe("A container can't sit at the top; only systems do.");
  });

  it('allows a module in a component or a module, but never inside itself', () => {
    expect(moveProblem(RULES, ORDERS, ALL)).toBeNull();
    expect(moveProblem(PRICING, RULES, ALL)).toBe("Pricing can't move inside itself.");
    expect(moveProblem(PRICING, PRICING, ALL)).toBe("Pricing can't move inside itself.");
    expect(moveProblem(PRICING, API, ALL)).toBe('A module sits in a component or a module; API is a container.');
  });

  it('keeps a system at the top', () => {
    expect(moveProblem(MAIL, SHOP, ALL)).toBe('A system has no parent.');
    expect(moveProblem(MAIL, null, ALL)).toBeNull();
  });

  it('lists the parents a move may pick', () => {
    expect(allowedParents(WEB, ALL).map(e => e.name)).toEqual(['Mail']);
    expect(allowedParents(PRICING, ALL).map(e => e.name)).toEqual([]);
    expect(allowedParents(RULES, ALL).map(e => e.name)).toEqual(['Orders']);
  });

  it('tells a drop between nodes from a drop on one', () => {
    const point = document.createElement('div');
    point.className = 'p-tree-node-droppoint';
    const label = document.createElement('span');
    expect(isSiblingDrop({ target: point } as unknown as Event)).toBe(true);
    expect(isSiblingDrop({ target: label } as unknown as Event)).toBe(false);
    expect(isSiblingDrop(null)).toBe(false);
  });

  describe('forbidden ends', () => {
    const actors = [{ entityType: 'Actor', id: 1, name: 'Customer' }, { entityType: 'Actor', id: 2, name: 'Clerk' }];
    const keys = (refs: { entityType: string; id: number | null }[]) => refs.map(r => r.entityType + ':' + r.id).sort();

    it('hides nothing until the other end is chosen', () => {
      expect(forbiddenEnds(null, 'to', actors, ALL)).toEqual([]);
    });

    it('hides every actor opposite an actor', () => {
      expect(keys(forbiddenEnds(actors[0], 'to', actors, ALL))).toEqual(['Actor:1', 'Actor:2']);
    });

    it('hides an element, its ancestors and its descendants opposite it', () => {
      const api = { entityType: 'SolutionElement', id: 3, name: 'API' };
      expect(keys(forbiddenEnds(api, 'to', actors, ALL)))
        .toEqual(['SolutionElement:1', 'SolutionElement:3', 'SolutionElement:4', 'SolutionElement:5', 'SolutionElement:6']);
    });

    it('hides the ends that already have a relationship that way', () => {
      const existing = [{ id: 9, version: 0, name: 'Customer → Web App',
        from: { entityType: 'Actor', id: 1, name: 'Customer' },
        to: { entityType: 'SolutionElement', id: 2, name: 'Web App' } }] as ModelRelationshipDto[];
      expect(keys(forbiddenEnds(actors[0], 'to', actors, ALL, existing)))
        .toEqual(['Actor:1', 'Actor:2', 'SolutionElement:2']);
      // The other direction is a different relationship.
      const web = { entityType: 'SolutionElement', id: 2, name: 'Web App' };
      expect(keys(forbiddenEnds(web, 'to', actors, ALL, existing))).not.toContain('Actor:1');
      // Choosing the From end opposite Web App hides Customer.
      expect(keys(forbiddenEnds(web, 'from', actors, ALL, existing))).toContain('Actor:1');
    });
  });
});

describe('resolveDrop (#609)', () => {
  const MAILER = el(9, 'Mailer', 'COMPONENT', 8, 2);
  const WITH_MAILER = [...ALL, MAILER];

  it('drops on the node itself when it can hold the element', () => {
    expect(resolveDrop(ORDERS, SENDER, WITH_MAILER)).toEqual({ parent: SENDER, problem: null });
  });

  it('puts a component dropped on another container\'s component into that container', () => {
    expect(resolveDrop(ORDERS, MAILER, WITH_MAILER)).toEqual({ parent: SENDER, problem: null });
  });

  it('puts a container dropped on another system\'s container, or component, into that system', () => {
    expect(resolveDrop(WEB, SENDER, WITH_MAILER)).toEqual({ parent: MAIL, problem: null });
    expect(resolveDrop(WEB, MAILER, WITH_MAILER)).toEqual({ parent: MAIL, problem: null });
  });

  it('says why when neither the node nor an ancestor fits', () => {
    const r = resolveDrop(ORDERS, SHOP, WITH_MAILER);
    expect(r.parent).toBeUndefined();
    expect(r.problem).toBe(moveProblem(ORDERS, SHOP, WITH_MAILER));
  });
});

it('names a tree node with its kind, for a screen reader (#621)', () => {
  const [node] = buildElementTree([{ ...ALL[0], name: 'Mail', kind: 'SYSTEM', external: true, parent: null }]);
  expect(node.label).toBe('Mail, System · external');
});

describe('filterElements (#621)', () => {
  const names = (text: string) => filterElements(ALL, text).map(e => e.name);

  it('keeps what matches by name in any case, with everything it is inside', () => {
    for (const e of ALL) {
      const kept = filterElements(ALL, e.name.toUpperCase()).map(k => k.id);
      expect(kept).toEqual(expect.arrayContaining([e.id, ...ancestorIds(e.id, ALL)]));
    }
  });
  it('is everything for no text, and nothing for no match', () => {
    expect(filterElements(ALL, '  ')).toBe(ALL);
    expect(names('no such element')).toEqual([]);
  });
  it('matches a key', () => {
    const keyed = ALL.map(e => ({ ...e, entityKey: `SE-KEY00${e.id}` }));
    expect(filterElements(keyed, `se-key00${keyed[0].id}`).map(e => e.id)).toContain(keyed[0].id);
  });
});
