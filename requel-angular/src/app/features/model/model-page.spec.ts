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
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { MessageService, TreeNode } from 'primeng/api';
import { ModelPageComponent } from './model-page';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { CommandService } from '../../core/command.service';
import { DocumentImportService } from '../../core/document-import.service';
import { SolutionElementDto } from '../../models/solution-element';

const flush = () => new Promise(r => setTimeout(r, 0));

const SHOP: SolutionElementDto = { id: 1, version: 0, name: 'Shop', kind: 'SYSTEM', depth: 0, parent: null };
const WEB: SolutionElementDto = { id: 2, version: 0, name: 'Web App', kind: 'CONTAINER', depth: 1,
  technology: 'Angular', parent: { entityType: 'SolutionElement', id: 1, name: 'Shop' } };
const API: SolutionElementDto = { id: 3, version: 0, name: 'API', kind: 'CONTAINER', depth: 1,
  parent: { entityType: 'SolutionElement', id: 1, name: 'Shop' } };
const MAIL: SolutionElementDto = { id: 4, version: 0, name: 'Mail', kind: 'SYSTEM', depth: 0, parent: null };
const RELATIONSHIP = { id: 9, version: 0, name: 'Customer → Web App', technology: 'HTTPS',
  from: { entityType: 'Actor', id: 1, name: 'Customer' },
  to: { entityType: 'SolutionElement', id: 2, name: 'Web App' },
  useCases: [{ entityType: 'UseCase', id: 30, name: 'Place Order' }] };

describe('ModelPageComponent (#584)', () => {
  let elements: { listElements: ReturnType<typeof vi.fn> };
  let relationships: { listRelationships: ReturnType<typeof vi.fn> };
  let commands: { execute: ReturnType<typeof vi.fn> };
  let permissions: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  let messages: { add: ReturnType<typeof vi.fn> };
  let imports: { availability: ReturnType<typeof vi.fn>; startModel: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ModelPageComponent;
  let router: Router;

  beforeEach(() => {
    elements = { listElements: vi.fn().mockResolvedValue([SHOP, WEB, API, MAIL]) };
    relationships = { listRelationships: vi.fn().mockResolvedValue([RELATIONSHIP]) };
    commands = { execute: vi.fn().mockResolvedValue({ success: true, entity: null }) };
    permissions = { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: vi.fn().mockReturnValue(true) };
    messages = { add: vi.fn() };
    imports = {
      availability: vi.fn().mockResolvedValue({ available: true, reason: null }),
      startModel: vi.fn().mockResolvedValue({ success: true, entity: { id: 31 } }),
    };
    TestBed.configureTestingModule({
      imports: [ModelPageComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ name: 'proj1' })) } },
        { provide: SolutionElementService, useValue: elements },
        { provide: ModelRelationshipService, useValue: relationships },
        { provide: CommandService, useValue: commands },
        { provide: PermissionService, useValue: permissions },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: MessageService, useValue: messages },
        { provide: DocumentImportService, useValue: imports },
      ],
    });
    fixture = TestBed.createComponent(ModelPageComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  async function render(): Promise<HTMLElement> {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const node = (e: SolutionElementDto): TreeNode<SolutionElementDto> => ({ data: e, key: String(e.id) });

  it('shows the elements as a tree and the relationships as a table', async () => {
    const el = await render();
    const names = [...el.querySelectorAll('[data-testid="model-element-link"]')].map(a => a.textContent?.trim());
    expect(names).toEqual(['Shop', 'Web App', 'API', 'Mail']);
    expect(el.querySelector('[data-testid="model-tree"]')?.textContent).toContain('Angular');
    const rows = el.querySelectorAll('[data-testid="model-relationship-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Customer → Web App');
    expect(rows[0].textContent).toContain('HTTPS');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/model/relationships/9');
  });

  describe('proposing a model (#587)', () => {
    it('starts a proposal and opens its review', async () => {
      const el = await render();
      expect(el.querySelector('[data-testid="model-propose"]')).not.toBeNull();
      await comp.onPropose();
      expect(imports.availability).toHaveBeenCalledWith('proj1', 'MODEL');
      expect(imports.startModel).toHaveBeenCalledWith('proj1');
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 31]);
    });

    it('says why it cannot run, without starting one', async () => {
      imports.availability.mockResolvedValue({ available: false,
        reason: 'AI is off on this server, so a model can\'t be proposed.' });
      await render();
      await comp.onPropose();
      fixture.detectChanges();
      expect(imports.startModel).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="model-propose-message"]')
        ?.textContent).toContain('AI is off');
    });

    it('shows a refused start, such as a project with no use cases', async () => {
      imports.startModel.mockResolvedValue({ success: false, error: 'Add use cases first: a model is proposed from them.' });
      await render();
      await comp.onPropose();
      fixture.detectChanges();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(comp.proposeMessage()).toContain('Add use cases first');
    });

    it('is not offered to someone who cannot edit the model', async () => {
      permissions.canEdit.mockReturnValue(false);
      const el = await render();
      expect(el.querySelector('[data-testid="model-propose"]')).toBeNull();
    });
  });

  it('explains that the model is optional when it is empty', async () => {
    elements.listElements.mockResolvedValue([]);
    relationships.listRelationships.mockResolvedValue([]);
    const el = await render();
    const empty = el.querySelector('[data-testid="model-empty"]');
    expect(empty?.textContent).toContain('The model is optional');
    expect(el.querySelector('[data-testid="model-tree"]')).toBeNull();
  });

  it('offers the next kind down from each node', async () => {
    const el = await render();
    const labels = [...el.querySelectorAll('[data-testid="model-add-child"]')].map(b => b.textContent?.trim());
    expect(labels).toEqual(['Add container', 'Add component', 'Add component', 'Add container']);
    comp.onAddChild(WEB);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'elements', 'new'],
      { queryParams: { kind: 'COMPONENT', parentId: 2 } });
    comp.onNewElement('SYSTEM', null);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'elements', 'new'],
      { queryParams: { kind: 'SYSTEM' } });
  });

  it('hides the edit buttons from someone who cannot edit', async () => {
    permissions.canEdit.mockReturnValue(false);
    const el = await render();
    expect(el.querySelector('[data-testid="model-new-system"]')).toBeNull();
    expect(el.querySelector('[data-testid="model-new-relationship"]')).toBeNull();
    expect(el.querySelector('[data-testid="model-add-child"]')).toBeNull();
  });

  it('moves an element dropped on an allowed parent, then reloads', async () => {
    await render();
    await comp.onNodeDrop({ dragNode: node(WEB), dropNode: node(MAIL), originalEvent: new Event('drop') });
    expect(commands.execute).toHaveBeenCalledWith('MoveSolutionElement',
      { projectName: 'proj1', solutionElementId: 2, parentId: 4 });
    expect(elements.listElements).toHaveBeenCalledTimes(2);
  });

  it('puts an element dropped between nodes in their parent', async () => {
    await render();
    const point = document.createElement('div');
    point.className = 'p-tree-node-droppoint';
    const drop = new Event('drop');
    Object.defineProperty(drop, 'target', { value: point });
    // Between Mail's children would be Mail; between two systems is the top, which a container can't take.
    await comp.onNodeDrop({ dragNode: node(API), dropNode: node(MAIL), originalEvent: drop });
    expect(commands.execute).not.toHaveBeenCalled();
    expect(messages.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'warn', detail: "A container can't sit at the top; only systems do." }));
  });

  it('refuses a drop the rules forbid without asking the server', async () => {
    await render();
    await comp.onNodeDrop({ dragNode: node(WEB), dropNode: node(API), originalEvent: new Event('drop') });
    expect(commands.execute).not.toHaveBeenCalled();
    expect(messages.add).toHaveBeenCalledWith(expect.objectContaining({
      detail: 'A container sits in a system; API is a container.' }));
  });

  it("shows the server's refusal and reloads", async () => {
    commands.execute.mockResolvedValue({ success: false, error: 'Mail already has a Web App.' });
    await render();
    await comp.onNodeDrop({ dragNode: node(WEB), dropNode: node(MAIL), originalEvent: new Event('drop') });
    expect(messages.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    expect(elements.listElements).toHaveBeenCalledTimes(2);
  });

  it('shows an error with a retry when the load fails', async () => {
    elements.listElements.mockRejectedValue(new Error('down'));
    const el = await render();
    expect(el.querySelector('[data-testid="model-error"]')?.textContent).toContain('Failed to load the model.');
  });
});
