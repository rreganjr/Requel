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
import { TreeNode } from '@openng/optimus-ui/api';
import { SolutionElementDto } from '../../models/solution-element';
import { ModelTreeComponent } from './model-tree';
import {
  API, CART, CONTAINERS, CONTEXT, FINDINGS, ModelPageFixture, PAY, STORE, SVG, USES, VISITOR, WEB, drawingOf, flush, modelPage,
} from './testing/model-fixture';

const node = (e: SolutionElementDto): TreeNode<SolutionElementDto> => ({ data: e, key: String(e.id) });
const names = (p: ModelPageFixture) => p.all('model-tree-name').map(n => n.textContent?.trim());
const treeNode = (p: ModelPageFixture, name: string) =>
  p.all('model-tree-node').find(n => n.textContent?.includes(name))!.closest('.p-tree-node-content')!;
const link = (p: ModelPageFixture, testid: string) => p.one(testid)?.getAttribute('href');

describe('ModelPageComponent (#584, #621)', () => {
  let p: ModelPageFixture;
  beforeEach(() => { p = modelPage(); });

  describe('tabs', () => {
    it('opens on the diagram, with a count on the other tabs', async () => {
      await p.open();
      expect(p.one('model-tab-diagram')?.getAttribute('aria-current')).toBe('page');
      expect(p.text('model-count-elements')).toBe('5');
      expect(p.text('model-count-relationships')).toBe('1');
      expect(p.text('model-count-findings')).toBe('5');
      expect(p.diagrams.c4Drawing).toHaveBeenCalledExactlyOnceWith('proj1', 1, 'context');
      expect(p.renderer.render).toHaveBeenCalledWith('graph LR %% context', false, expect.objectContaining({ theme: 'base' }));
    });

    it('opens on the elements when no system is one the project builds, and still offers the diagram', async () => {
      p.elements.listElements.mockResolvedValue([PAY]);
      p.relationships.listRelationships.mockResolvedValue([]);
      p.diagrams.c4Views.mockResolvedValue([]);
      await p.open();
      expect(p.one('model-tab-elements')?.getAttribute('aria-current')).toBe('page');
      await p.click('model-tab-diagram');
      expect(p.query()).toEqual({ tab: 'diagram' });
      expect(p.text('c4-none')).toContain('No diagram yet');
    });

    it('explains that the model is optional when it is empty, and offers a system to an editor', async () => {
      p.elements.listElements.mockResolvedValue([]);
      p.relationships.listRelationships.mockResolvedValue([]);
      await p.open();
      expect(p.text('model-empty')).toContain('The model is optional');
      expect(p.one('model-tabs')).toBeNull();
      expect(p.one('model-propose')).not.toBeNull();
      await p.click(p.one('empty-state-action'));
      expect(p.url()).toBe('/projects/proj1/model/elements/new?kind=SYSTEM');
    });

    it('says elements in the address, which stays true once there is a diagram', async () => {
      p.elements.listElements.mockResolvedValue([PAY]);
      p.relationships.listRelationships.mockResolvedValue([]);
      p.diagrams.c4Views.mockResolvedValue([]);
      await p.open();
      await p.click(treeNode(p, 'Payment Gateway'));
      expect(p.query()).toEqual({ tab: 'elements', item: 'SE-000005' });
    });

    it('ignores a tab it does not have', async () => {
      await p.open('?tab=nonsense');
      expect(p.one('model-tab-diagram')?.getAttribute('aria-current')).toBe('page');
    });

    it("leaves a tab's own filters behind", async () => {
      await p.open('?tab=findings&severity=WARNING&q=web&item=SE-000002');
      await p.click('model-tab-relationships');
      expect(p.query()).toEqual({ tab: 'relationships', item: 'SE-000002' });
    });
  });

  describe('selection', () => {
    it('keeps the item from the tree on every tab, and steps back through it', async () => {
      await p.open();
      await p.click(treeNode(p, 'Web App'));
      expect(p.query()).toEqual({ system: 'SE-000001', view: 'context', item: 'SE-000002' });
      expect(p.text('model-selection-name')).toBe('Web App');
      await p.click('model-tab-elements');
      expect(p.text('model-inspector-name')).toBe('Web App');
      await p.click('model-tab-findings');
      expect(p.one('c4-findings')!.querySelector('[data-item="SE-000002"] [aria-expanded="true"]')).not.toBeNull();
      await p.back();
      await p.back();
      expect(p.one('model-tab-diagram')?.getAttribute('aria-current')).toBe('page');
      expect(p.text('model-selection-name')).toBe('Web App');
      await p.back();
      expect(p.one('model-selection-none')).not.toBeNull();
    });

    it('opens a link to an item on a diagram that shows it, in any case of the key', async () => {
      await p.open('?item=se-000004');
      expect(p.diagrams.c4Drawing).toHaveBeenCalledExactlyOnceWith('proj1', 1, 'container');
      expect(p.text('model-selection-name')).toBe('API');
      expect(p.root().querySelector('.rq-n4')?.classList).toContain('rq-selected');
      expect(p.root().querySelector('.rq-n4')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('shows nothing selected for an item that is gone', async () => {
      await p.open('?item=SE-ZZZZZZ');
      expect(p.one('model-selection-none')).not.toBeNull();
      expect(p.one('model-tree')).not.toBeNull();
    });

    it('selects from the diagram: a node, the boundary, a line and an actor, by the server\'s markers', async () => {
      await p.open('?view=container');
      for (const [selector, name, edit] of [
        ['.rq-n4 rect', 'API', '/projects/proj1/model/elements/SE-000004'],
        ['.rq-n1 rect', 'Storefront', '/projects/proj1/model/elements/SE-000001'],
        ['g[data-id="rq-l9"] p', 'Visitor → Web App', '/projects/proj1/model/relationships/RL-000002'],
        ['.rq-n7 rect', 'Visitor', '/projects/proj1/actors/AC-000002'],
      ]) {
        await p.click(p.root().querySelector(selector));
        expect(p.text('model-selection-name')).toBe(name);
        expect(link(p, 'model-selection-edit')).toBe(edit);
      }
      // An actor and a relationship with the same id as an element are not that element.
      expect(p.all('model-tree-node').some(n => n.closest('.p-tree-node-selected'))).toBe(false);
    });

    it('keeps the diagram when the item is on another one, and offers to go there', async () => {
      await p.open();
      await p.click(treeNode(p, 'API'));
      expect(p.text('model-selection-elsewhere')).toBe('Not in this diagram.');
      expect(p.diagrams.c4Drawing).toHaveBeenCalledTimes(1);
      await p.click('model-show-in-diagram');
      expect(p.query()).toEqual({ system: 'SE-000001', view: 'container', item: 'SE-000004' });
      expect(p.one('model-selection-elsewhere')).toBeNull();
    });

    it("says why an item isn't in any diagram, and keeps its editor in reach", async () => {
      await p.open();
      await p.click(treeNode(p, 'Cart Controller'));
      expect(p.text('model-selection-elsewhere')).toContain("Components aren't drawn");
      expect(p.one('model-show-in-diagram')).toBeNull();
      expect(link(p, 'model-selection-edit')).toBe('/projects/proj1/model/elements/SE-000003');
      await p.click(treeNode(p, 'Payment Gateway'));
      expect(p.text('model-selection-elsewhere')).toContain('nothing in a system this project builds');
    });

    it('comes back from an editor to the same tab, diagram and item', async () => {
      await p.open('?tab=elements&system=SE-000001&view=container&item=SE-000002');
      const here = p.url();
      await p.click('model-inspector-edit');
      expect(p.url()).toBe('/projects/proj1/model/elements/SE-000002');
      // What the editor's own way back goes by.
      expect(p.state()).toEqual(expect.objectContaining({ listUrl: here }));
      await p.back();
      expect(p.url()).toBe(here);
      expect(p.text('model-inspector-name')).toBe('Web App');
    });

    it('selects a second system\'s container on Elements and finds it on the diagram, whatever was open before', async () => {
      const admin = { ...STORE, id: 11, entityKey: 'SE-000011', name: 'Admin' };
      const console_ = { ...API, id: 12, entityKey: 'SE-000012', name: 'Console', parent: { entityType: 'SolutionElement', id: 11, name: 'Admin' } };
      const of = (e: SolutionElementDto) => ({ entityType: 'SolutionElement', id: e.id, name: e.name, entityKey: e.entityKey });
      p.elements.listElements.mockResolvedValue([STORE, API, WEB, CART, admin, console_]);
      p.diagrams.c4Views.mockResolvedValue([CONTEXT, CONTAINERS,
        { system: of(admin), type: 'context', title: '', items: [of(admin)] }, { system: of(admin), type: 'container', title: '', items: [of(admin), of(console_)] }]);
      for (const from of ['?tab=elements', '?tab=elements&system=SE-000001&view=context']) {
        await p.open(from);
        await p.click(treeNode(p, 'Console'));
        await p.click('model-tab-diagram');
        expect(p.diagrams.c4Drawing).toHaveBeenLastCalledWith('proj1', 11, 'container');
        expect(p.one('model-selection-elsewhere')).toBeNull();
      }
      // One that is never drawn leaves the diagram that was open.
      await p.open('?tab=elements&system=SE-000011&view=container');
      await p.click(treeNode(p, 'Cart Controller'));
      expect(p.query()).toEqual({ tab: 'elements', system: 'SE-000011', view: 'container', item: 'SE-000003' });
      // The other system, from the toolbar: in the same kind of view.
      await p.open('?system=SE-000011&view=container');
      p.part<{ showSystem(key: string): void }>('app-model-diagram-view').showSystem('SE-000001');
      await p.settle();
      expect(p.query()).toEqual({ system: 'SE-000001', view: 'container' });
    });

    it('takes the focus to the item when a link in the page leads to it, and not when a tab is opened', async () => {
      await p.open('?view=container&item=SE-000002');
      await p.click('model-tab-findings');
      expect(document.activeElement).toBe(document.body);
      await p.open('?view=container&item=SE-000002');
      const focused = () => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.getAttribute('aria-label');
      await p.click('model-selection-findings');
      expect(focused()).toBe('c4-finding-toggle');
      expect(document.activeElement?.closest('[data-item]')?.getAttribute('data-item')).toBe('SE-000002');
      await p.click('model-show-in-diagram');
      expect(focused()).toBe('Web App, Container');
      await p.click('model-selection-details');
      expect(focused()).toBe('model-inspector-name');
      await p.click(p.root().querySelector('.rq-c4-hit') ?? 'model-tab-diagram');
      await p.click(p.root().querySelector('.rq-c4-hit'));
      await p.click('model-selection-details');
      expect(document.activeElement?.textContent).toBe('Visitor → Web App');
    });

    it('leaves the focus alone for a link opened in a new browser tab', async () => {
      await p.open('?view=container&item=SE-000002');
      const model = (p.page() as unknown as { model: { follow(e: MouseEvent, t: string): void; arriving: string | null } }).model;
      model.follow(new MouseEvent('click', { metaKey: true }), 'findings');
      expect(model.arriving).toBeNull();
    });
  });

  describe('diagram', () => {
    it('changes the view, and keeps the item', async () => {
      await p.open('?system=SE-000001&view=container&item=SE-000002');
      p.part<{ showType(t: string): void }>('app-model-diagram-view').showType('context');
      await p.settle();
      expect(p.query()).toEqual({ system: 'SE-000001', view: 'context', item: 'SE-000002' });
      expect(p.diagrams.c4Drawing).toHaveBeenLastCalledWith('proj1', 1, 'context');
    });

    it("shows today's source, not the drawing", async () => {
      await p.open();
      expect(p.one('diagram-source')).toBeNull();
      await p.click('diagram-toggle-source');
      expect(p.text('diagram-source')).toBe('graph LR %% source of context');
    });

    it('exports PlantUML and C4-PlantUML of the diagram shown', async () => {
      await p.open('?view=container');
      const view = p.part<{ exports: { label: string; command(): void }[] }>('app-model-diagram-view');
      expect(view.exports.map(e => e.label)).toEqual(['PlantUML', 'C4-PlantUML']);
      view.exports[0].command();
      await p.settle();
      expect(p.diagrams.download).toHaveBeenLastCalledWith(expect.objectContaining({ format: 'plantuml' }), 'Storefront-container');
      view.exports[1].command();
      await p.settle();
      expect(p.diagrams.download).toHaveBeenLastCalledWith(expect.objectContaining({ format: 'c4plantuml' }), 'Storefront-container-c4');
      p.diagrams.c4View.mockRejectedValue(new Error('down'));
      view.exports[0].command();
      await p.settle();
      expect(p.text('c4-export-error')).toContain('The download failed');
    });

    it('drops the answer for a diagram that is no longer shown', async () => {
      let late!: (d: unknown) => void;
      p.diagrams.c4Drawing.mockImplementationOnce(() => new Promise(r => { late = r; }));
      await p.open('?system=SE-000001&view=context');
      p.part<{ showType(t: string): void }>('app-model-diagram-view').showType('container');
      await p.settle();
      late(drawingOf(CONTAINERS));
      await p.settle();
      expect(p.renderer.render).toHaveBeenCalledExactlyOnceWith('graph LR %% container', false, expect.anything());
    });

    it('shows the source when it cannot be drawn, and the other tabs work', async () => {
      p.renderer.render.mockRejectedValue(new Error('Parse error on line 2'));
      await p.open();
      expect(p.text('diagram-error')).toContain('Parse error on line 2');
      expect(p.text('diagram-source')).toContain('source of context');
      await p.click('model-tab-elements');
      expect(p.one('model-tree')).not.toBeNull();
    });
  });

  describe('failures, each on its own', () => {
    it('the model: an error for the page, and a retry', async () => {
      p.elements.listElements.mockRejectedValueOnce(new Error('down'));
      await p.open();
      expect(p.text('model-error')).toContain('Failed to load the model.');
      await p.click('error-state-retry');
      expect(p.one('model-error')).toBeNull();
      expect(p.one('model-tree')).not.toBeNull();
    });

    it('the views: only the diagram', async () => {
      p.diagrams.c4Views.mockRejectedValue(new Error('down'));
      await p.open();
      expect(p.text('c4-views-error')).toContain('Failed to load the diagrams');
      await p.click(treeNode(p, 'Web App'));
      expect(p.text('model-selection-name')).toBe('Web App');
      expect(link(p, 'model-selection-edit')).toBe('/projects/proj1/model/elements/SE-000002');
      expect(p.one('model-selection-elsewhere')).toBeNull();
      await p.click('model-tab-findings');
      expect(p.all('c4-finding-group')).toHaveLength(3);
    });

    it('one diagram: only it', async () => {
      p.diagrams.c4Drawing.mockRejectedValueOnce(new Error('down'));
      await p.open();
      expect(p.text('diagram-error')).toContain('Failed to load this diagram');
      await p.click('error-state-retry');
      expect(p.one('diagram-error')).toBeNull();
      expect(p.one('c4-drawing')?.querySelector('svg')).not.toBeNull();
    });

    it('the findings: no count, an error on their tab, and not "nothing to fix"', async () => {
      p.diagrams.c4Findings.mockRejectedValue(new Error('down'));
      await p.open('?tab=findings');
      expect(p.one('model-count-findings')).toBeNull();
      expect(p.text('c4-findings-error')).toContain('Failed to load the findings');
      expect(p.one('c4-findings-none')).toBeNull();
    });

    it('the relationships: the elements still show', async () => {
      p.relationships.listRelationships.mockRejectedValue(new Error('down'));
      await p.open('?tab=elements&item=SE-000002');
      expect(p.text('model-inspector-name')).toBe('Web App');
      expect(p.text('model-inspector-relationships-error')).toContain('Failed to load');
      await p.click('model-tab-relationships');
      expect(p.text('model-relationships-error')).toContain('Failed to load the relationships');
      // Its finding still leads to it, though the page can't say more about it.
      await p.click('model-tab-findings');
      const group = p.all('c4-finding-group').find(g => g.textContent?.includes('Visitor → Web App'))!;
      expect(group.querySelector('[data-testid="c4-finding-edit"]')?.getAttribute('href')).toBe('/projects/proj1/model/relationships/RL-000002');
    });

    it("another project's late answer is dropped", async () => {
      let late!: (e: SolutionElementDto[]) => void;
      p.elements.listElements.mockImplementationOnce(() => new Promise(r => { late = r; }));
      await p.open();
      await p.open('', 'proj2');
      late([{ ...STORE, name: 'From proj1' }]);
      await p.settle();
      expect(p.elements.listElements).toHaveBeenLastCalledWith('proj2');
      expect(names(p)).not.toContain('From proj1');
      expect(names(p)).toContain('Storefront');
    });
  });

  describe('elements', () => {
    it('shows where the element is, what it lacks, what is in it, its relationships and its findings', async () => {
      await p.open('?tab=elements&item=SE-000002');
      expect(p.text('model-inspector-place')).toMatch(/^Storefront ?Container$/);
      expect(p.text('model-inspector-text')).toBe('Missing description');
      expect(p.text('model-inspector-technology')).toBe('Missing technology');
      expect(p.text('model-child-link')).toBe('Cart Controller');
      expect(p.text('model-inspector-relationship')).toContain('Visitor → Web App');
      expect(p.text('model-inspector-relationship')).toContain('Realizes Check out');
      expect(p.text('model-inspector-findings')).toBe('Review 2 findings');
      await p.click('model-child-link');
      expect(p.text('model-inspector-name')).toBe('Cart Controller');
      expect(p.text('model-inspector-technology')).toBe('Angular');
      expect(p.text('model-not-drawn')).toContain("Components aren't drawn");
      expect(p.one('model-show-in-diagram')).toBeNull();
      expect(p.one('model-inspector-no-findings')).not.toBeNull();
    });

    it('has no technology, and nowhere to move to, for a system', async () => {
      await p.open('?tab=elements&item=SE-000001');
      expect(p.one('model-inspector-technology')).toBeNull();
      expect(p.one('element-move')).toBeNull();
      expect(p.text('model-inspector-text')).toBe('Sells things.');
    });

    it('finds an element by name or key, with what it is in', async () => {
      await p.open('?tab=elements');
      const tree = p.part<ModelTreeComponent>('app-model-tree');
      tree.query.set('cart');
      await p.settle();
      expect(names(p)).toEqual(['Storefront', 'Web App', 'Cart Controller']);
      tree.query.set('se-000005');
      await p.settle();
      expect(names(p)).toEqual(['Payment Gateway']);
      tree.query.set('nothing like it');
      await p.settle();
      expect(p.text('model-tree-none')).toContain('nothing like it');
    });

    it('stays selected when its node is clicked again', async () => {
      await p.open('?tab=elements');
      await p.click(treeNode(p, 'API'));
      await p.click(treeNode(p, 'API'));
      expect(p.text('model-inspector-name')).toBe('API');
      expect(treeNode(p, 'API').classList).toContain('p-tree-node-selected');
    });

    it('adds a child of the next kind down, and a relationship from the element', async () => {
      await p.open('?tab=elements&item=SE-000002');
      expect(p.text('model-add-child')).toBe('Add component');
      await p.click('model-add-child');
      expect(p.url()).toBe('/projects/proj1/model/elements/new?kind=COMPONENT&parentId=2');
      await p.back();
      await p.click('model-inspector-new-relationship');
      expect(p.url()).toBe('/projects/proj1/model/relationships/new?fromType=SolutionElement&fromId=2');
    });

    it('says what is selected when it is not an element', async () => {
      await p.open('?tab=elements&item=RL-000002');
      expect(p.text('model-choose')).toContain('Visitor → Web App is a relationship');
      await p.open('?tab=elements&item=AC-000002');
      expect(p.text('model-choose')).toContain('Visitor is an actor');
    });
  });

  describe('moving an element', () => {
    const drop = (dragNode: SolutionElementDto, dropNode: SolutionElementDto, originalEvent: Event = new Event('drop')) =>
      p.part<ModelTreeComponent>('app-model-tree')
        .onNodeDrop({ dragNode: node(dragNode), dropNode: node(dropNode), originalEvent });

    it('moves one dropped on an allowed parent, then reads the model, the diagram and the findings again', async () => {
      await p.open('?tab=elements');
      await drop(WEB, PAY);
      expect(p.commands.execute).toHaveBeenCalledWith('MoveSolutionElement',
        { projectName: 'proj1', solutionElementId: 2, parentId: 5 });
      expect(p.elements.listElements).toHaveBeenCalledTimes(2);
      expect(p.diagrams.c4Views).toHaveBeenCalledTimes(2);
      expect(p.diagrams.c4Findings).toHaveBeenCalledTimes(2);
    });

    it('puts one dropped between nodes in their parent', async () => {
      await p.open('?tab=elements');
      const point = document.createElement('div');
      point.className = 'p-tree-node-droppoint';
      const event = new Event('drop');
      Object.defineProperty(event, 'target', { value: point });
      // Between two systems is the top, which a container can't take.
      await drop(API, PAY, event);
      expect(p.commands.execute).not.toHaveBeenCalled();
      expect(p.messages.add).toHaveBeenCalledWith(expect.objectContaining({
        severity: 'warn', detail: "A container can't sit at the top; only systems do." }));
    });

    it('refuses a drop the rules forbid without asking the server', async () => {
      await p.open('?tab=elements');
      await drop(WEB, API);
      expect(p.commands.execute).not.toHaveBeenCalled();
      expect(p.messages.add).toHaveBeenCalledWith(expect.objectContaining({
        detail: 'A container sits in a system; API is a container.' }));
    });

    it("shows the server's refusal and reloads", async () => {
      p.commands.execute.mockResolvedValue({ success: false, error: 'Payment Gateway already has a Web App.' });
      await p.open('?tab=elements');
      await drop(WEB, PAY);
      expect(p.messages.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
      expect(p.elements.listElements).toHaveBeenCalledTimes(2);
    });

    it('is not offered beside the diagram', async () => {
      await p.open();
      expect(p.part<ModelTreeComponent>('app-model-tree').movable()).toBe(false);
    });
  });

  describe('relationships', () => {
    it('lists every one with its ends, technology and use cases, linking to its editor', async () => {
      await p.open('?tab=relationships');
      const row = p.one('model-relationship-row')!;
      expect(row.textContent).toContain('Visitor → Web App');
      expect(row.textContent).toContain('HTTPS');
      expect(row.textContent).toContain('Check out');
      expect(row.querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/model/relationships/RL-000002');
    });

    it('finds one by either end', async () => {
      await p.open('?tab=relationships&q=visitor');
      expect(p.all('model-relationship-row')).toHaveLength(1);
      await p.open('?tab=relationships&q=web%20app');
      expect(p.all('model-relationship-row')).toHaveLength(1);
      await p.open('?tab=relationships&q=gateway');
      expect(p.all('model-relationship-row')).toHaveLength(0);
    });

    it("shows an element's own, until that is cleared", async () => {
      p.relationships.listRelationships.mockResolvedValue([USES, { ...USES, id: 3, entityKey: 'RL-000003',
        from: { entityType: 'SolutionElement', id: 2, name: 'Web App' }, to: { entityType: 'SolutionElement', id: 4, name: 'API' } },
        // At an actor with the id of the element asked for.
        { ...USES, id: 4, entityKey: 'RL-000004', from: { ...VISITOR, id: 4, entityKey: 'AC-000004' } }]);
      await p.open('?tab=elements&item=SE-000004');
      await p.click('model-inspector-all-relationships');
      expect(p.text('model-relationships-at')).toBe('At API');
      expect(p.all('model-relationship-row').map(r => r.textContent).join()).toContain('Web App → API');
      expect(p.all('model-relationship-row')).toHaveLength(1);
      await p.click('model-relationships-at-clear');
      expect(p.all('model-relationship-row')).toHaveLength(3);
      expect(p.query()).toEqual({ tab: 'relationships', item: 'SE-000004' });
    });

    it('marks the selected one, and shows it in a diagram only when a line is its alone', async () => {
      p.diagrams.c4Views.mockResolvedValue([{ ...CONTAINERS, items: CONTAINERS.items.filter(i => i.entityType !== 'ModelRelationship') }]);
      await p.open('?tab=relationships&item=RL-000002');
      expect(p.one('model-relationship-row')?.querySelector('a[aria-current="true"]')?.textContent).toBe('Visitor → Web App');
      expect(p.one('model-show-in-diagram')).toBeNull();
      await p.click('model-tab-diagram');
      expect(p.text('model-selection-elsewhere')).toBe('No line in a diagram stands for this relationship alone.');
      expect(link(p, 'model-selection-edit')).toBe('/projects/proj1/model/relationships/RL-000002');
    });
  });

  describe('findings', () => {
    const groups = () => p.all('c4-finding-group').map(g => g.getAttribute('data-item'));

    it('groups them by item, with the original message and one edit action', async () => {
      await p.open('?tab=findings');
      expect(p.text('model-findings-count')).toBe('4 errors, 1 warning across 3 items');
      expect(groups()).toEqual(['SE-000004', 'SE-000002', 'RL-000002']);
      expect(p.all('c4-finding')).toHaveLength(0);
      await p.click(p.one('c4-findings')!.querySelector('[data-item="SE-000002"] button'));
      expect(p.query()).toEqual({ tab: 'findings', item: 'SE-000002' });
      expect(p.all('c4-finding').map(f => f.textContent?.trim())).toEqual([
        'Error: The container "Storefront.Web App" is missing a description.',
        'Warning: The container "Storefront.Web App" is missing a technology.']);
      expect(p.all('c4-finding-edit')).toHaveLength(1);
      expect(link(p, 'c4-finding-edit')).toBe('/projects/proj1/model/elements/SE-000002');
      await p.click(p.one('c4-findings')!.querySelector('[data-item="SE-000002"] button'));
      expect(p.all('c4-finding')).toHaveLength(0);
    });

    it('keeps two items with the same name apart', async () => {
      const twin = { ...API, id: 14, entityKey: 'SE-000014' };
      p.elements.listElements.mockResolvedValue([STORE, API, twin, WEB]);
      p.diagrams.c4Findings.mockResolvedValue([FINDINGS[0], { ...FINDINGS[0], subject: { ...FINDINGS[0].subject!, id: 14, entityKey: 'SE-000014' } }]);
      await p.open('?tab=findings&item=SE-000014');
      expect(groups()).toEqual(['SE-000004', 'SE-000014']);
      expect(p.all('c4-finding')).toHaveLength(1);
      expect(link(p, 'c4-finding-edit')).toBe('/projects/proj1/model/elements/SE-000014');
    });

    it('filters by severity, item type and text, in the address', async () => {
      await p.open('?tab=findings&severity=WARNING');
      expect(p.text('model-findings-count')).toBe('1 of 5 findings across 1 item');
      await p.open('?tab=findings&type=Relationship');
      expect(groups()).toEqual(['RL-000002']);
      await p.open('?tab=findings&q=technology');
      expect(groups()).toEqual(['SE-000004', 'SE-000002']);
      expect(p.text('model-findings-count')).toBe('2 of 5 findings across 2 items');
      await p.open('?tab=findings&q=no%20such%20thing');
      expect(p.one('c4-findings-no-match')).not.toBeNull();
      await p.click('empty-state-action');
      expect(p.query()).toEqual({ tab: 'findings' });
      expect(groups()).toHaveLength(3);
    });

    it('shows one about nothing in the model, always open', async () => {
      p.diagrams.c4Findings.mockResolvedValue([{ severity: 'NEWER', type: 'x', message: 'Something general.', subject: null },
        { severity: 'ERROR', type: 'x', message: 'Odd.', subject: { entityType: 'Workspace', id: 99, name: 'Old one' } }]);
      await p.open('?tab=findings');
      expect(p.all('c4-finding').map(f => f.textContent?.trim())).toEqual(['Note: Something general.', 'Error: Odd.']);
      expect(p.one('c4-findings')?.textContent).toContain('Old one');
      expect(p.one('c4-finding-edit')).toBeNull();
    });

    it('says so when there is nothing to fix', async () => {
      p.diagrams.c4Findings.mockResolvedValue([]);
      await p.open('?tab=findings');
      expect(p.text('c4-findings-none')).toContain('Nothing to fix');
    });
  });

  describe('permissions', () => {
    const labels = () => p.page().additions().map(a => a.label);

    it('puts New system and New relationship in Add to model', async () => {
      await p.open();
      expect(labels()).toEqual(['New system', 'New relationship']);
      p.page().additions()[1].command!({});
      await p.settle();
      expect(p.url()).toBe('/projects/proj1/model/relationships/new');
    });

    it('offers only what the user may add', async () => {
      p.permissions.canEdit.mockImplementation((type: string) => type === 'ModelRelationship');
      await p.open('?tab=elements&item=SE-000002');
      expect(labels()).toEqual(['New relationship']);
      expect(p.one('model-add-child')).toBeNull();
      expect(p.one('model-inspector-new-relationship')).not.toBeNull();
      expect(p.one('model-propose')).toBeNull();
    });

    it('shows a reader everything, with nothing to change it', async () => {
      p.permissions.canEdit.mockReturnValue(false);
      await p.open('?tab=elements&item=SE-000002');
      for (const testid of ['model-add', 'model-propose', 'model-add-child', 'model-inspector-new-relationship', 'element-move']) {
        expect(p.one(testid)).toBeNull();
      }
      expect(p.part<ModelTreeComponent>('app-model-tree').movable()).toBe(false);
      expect(p.text('model-inspector-edit')).toBe('Open element');
      expect(p.one('model-show-in-diagram')).not.toBeNull();
    });
  });

  describe('proposing a model (#587)', () => {
    it('starts a proposal and opens its review', async () => {
      await p.open();
      await p.click('model-propose');
      expect(p.imports.availability).toHaveBeenCalledWith('proj1', 'MODEL');
      expect(p.imports.startModel).toHaveBeenCalledWith('proj1');
      expect(p.url()).toBe('/projects/proj1/imports/31');
    });

    it('says why it cannot run, without starting one', async () => {
      p.imports.availability.mockResolvedValue({ available: false, reason: 'AI is off on this server.' });
      await p.open();
      await p.click('model-propose');
      expect(p.imports.startModel).not.toHaveBeenCalled();
      expect(p.text('model-propose-message')).toContain('AI is off');
    });

    it('shows a refused start, such as a project with no use cases', async () => {
      p.imports.startModel.mockResolvedValue({ success: false, error: 'Add use cases first.' });
      await p.open();
      await p.click('model-propose');
      expect(p.text('model-propose-message')).toContain('Add use cases first');
      expect(p.url()).toBe('/projects/proj1/model');
    });
  });

  it('uses only what it is given: the fixture draws the way Mermaid does', async () => {
    // Guards the fixture itself: every marker the nodes name is in the drawing.
    await flush();
    for (const n of drawingOf(CONTAINERS).nodes) expect(SVG).toContain(n.marker);
  });
});
