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
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { modelPage } from './testing/model-fixture';

describe('accessibility: ModelPageComponent (#584, #621)', () => {
  for (const [name, query] of [
    ['the diagram with a selection', '?view=container&item=SE-000002'],
    ['the diagram with nothing selected', ''],
    ['an element', '?tab=elements&item=SE-000002'],
    ['the elements with nothing selected', '?tab=elements'],
    ['the relationships of one element', '?tab=relationships&at=SE-000002&item=RL-000002'],
    ['the findings with one open', '?tab=findings&item=SE-000002'],
  ]) {
    it(`has no axe-core violations on ${name}`, async () => {
      const p = modelPage();
      const el = await p.open(query);
      expect(p.one('model-tabs')).not.toBeNull();
      await expectNoAxeViolations(el);
    });
  }

  it('has no axe-core violations with the source open, or when the drawing failed', async () => {
    const p = modelPage();
    p.renderer.render.mockRejectedValue(new Error('Parse error'));
    const el = await p.open();
    expect(p.one('diagram-source')).not.toBeNull();
    await expectNoAxeViolations(el);
  });

  it('has no axe-core violations when the model is empty', async () => {
    const p = modelPage();
    p.elements.listElements.mockResolvedValue([]);
    p.relationships.listRelationships.mockResolvedValue([]);
    const el = await p.open();
    expect(p.one('model-empty')).not.toBeNull();
    await expectNoAxeViolations(el);
  });
});
