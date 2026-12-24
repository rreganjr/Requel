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
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { MoveElementDialogComponent } from './move-element-dialog';
import { SolutionElementEditorComponent } from './solution-element-editor';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { SolutionElementDto } from '../../models/solution-element';

const flush = () => new Promise(r => setTimeout(r, 0));

const SHOP: SolutionElementDto = { id: 1, version: 0, name: 'Shop', kind: 'SYSTEM', depth: 0, parent: null,
  children: [{ entityType: 'SolutionElement', id: 2, name: 'Web App' }] };
const WEB: SolutionElementDto = { id: 2, version: 3, name: 'Web App', kind: 'CONTAINER', depth: 1,
  technology: 'Angular', text: 'The storefront', entityKey: 'SE-7Q2K9M',
  parent: { entityType: 'SolutionElement', id: 1, name: 'Shop' }, children: [] };
const MAIL: SolutionElementDto = { id: 4, version: 0, name: 'Mail', kind: 'SYSTEM', depth: 0, parent: null };
const RELATIONSHIPS = [
  { id: 9, version: 0, name: 'Customer → Web App', technology: 'HTTPS',
    from: { entityType: 'Actor', id: 1, name: 'Customer' }, to: { entityType: 'SolutionElement', id: 2, name: 'Web App' } },
  { id: 10, version: 0, name: 'Customer → Mail',
    from: { entityType: 'Actor', id: 1, name: 'Customer' }, to: { entityType: 'SolutionElement', id: 4, name: 'Mail' } },
];

describe('SolutionElementEditorComponent (#584)', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap = convertToParamMap({});
  let elements: { getElement: ReturnType<typeof vi.fn>; listElements: ReturnType<typeof vi.fn> };
  let commands: { execute: ReturnType<typeof vi.fn> };
  let permissions: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: SolutionElementEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', elementId: '2' }));
    queryParamMap = convertToParamMap({});
    elements = {
      getElement: vi.fn().mockResolvedValue(WEB),
      listElements: vi.fn().mockResolvedValue([SHOP, WEB, MAIL]),
    };
    commands = { execute: vi.fn().mockResolvedValue({ success: true, entity: { ...WEB, version: 4 } }) };
    permissions = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true),
    };
    TestBed.configureTestingModule({
      imports: [SolutionElementEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {
            paramMap: paramMap$.asObservable(),
            get snapshot() { return { queryParamMap }; },
          } },
        { provide: SolutionElementService, useValue: elements },
        { provide: ModelRelationshipService, useValue: { listRelationships: vi.fn().mockResolvedValue(RELATIONSHIPS) } },
        { provide: CommandService, useValue: commands },
        { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
        { provide: PermissionService, useValue: permissions },
        { provide: EventStreamService, useValue: {
            events$: EMPTY,
            addSubscription: vi.fn().mockResolvedValue(undefined),
            removeSubscription: vi.fn().mockResolvedValue(undefined),
          } },
        { provide: MessageService, useValue: { add: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(SolutionElementEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => fixture.destroy());

  async function render(): Promise<HTMLElement> {
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

  it('loads a container: technology, no external, its parent and its relationships', async () => {
    const el = await render();
    expect(comp.elementName()).toBe('Web App');
    expect(q(el, 'element-kind')?.textContent).toBe('Container');
    expect(q(el, 'element-parent')?.getAttribute('href')).toBe('/projects/proj1/model/elements/1');
    expect((q(el, 'element-technology') as HTMLInputElement).value).toBe('Angular');
    expect(q(el, 'element-external')).toBeNull();
    const rows = el.querySelectorAll('[data-testid="element-relationship-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Customer → Web App');
    expect(q(el, 'element-add-child')?.textContent).toContain('Add component');
  });

  it('shows external, not technology, for a system', async () => {
    elements.getElement.mockResolvedValue(SHOP);
    const el = await render();
    expect(q(el, 'element-technology')).toBeNull();
    expect(q(el, 'element-external')).not.toBeNull();
    expect(q(el, 'element-move')).toBeNull();
    expect(el.querySelectorAll('[data-testid="element-child-link"]').length).toBe(1);
  });

  it('saves the fields the kind has', async () => {
    await render();
    comp.form.controls.technology.setValue('Angular 21');
    comp.form.controls.technology.markAsDirty();
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditSolutionElement', {
      projectName: 'proj1', solutionElementId: 2, name: 'Web App', description: 'The storefront',
      technology: 'Angular 21', version: 3,
    });
    expect(comp.version).toBe(4);
  });

  it('creates a child of the kind and parent the Model page passed', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', elementId: 'new' }));
    queryParamMap = convertToParamMap({ kind: 'CONTAINER', parentId: '1' });
    commands.execute.mockResolvedValue({ success: true, entity: { ...WEB, id: 12 } });
    const el = await render();
    expect(comp.title()).toBe('New container');
    expect(q(el, 'element-parent')?.textContent).toContain('Shop');
    comp.form.controls.name.setValue('API');
    comp.form.controls.technology.setValue('Spring Boot');
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditSolutionElement', {
      projectName: 'proj1', solutionElementId: null, name: 'API', description: '',
      kind: 'CONTAINER', parentId: 1, technology: 'Spring Boot',
    });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'elements', 'SE-7Q2K9M'], { replaceUrl: true });
  });

  it('creates a system with no parent, and external when ticked', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', elementId: 'new' }));
    queryParamMap = convertToParamMap({ kind: 'SYSTEM' });
    await render();
    comp.form.controls.name.setValue('Payments');
    comp.form.controls.external.setValue(true);
    expect(comp.canSave()).toBe(true);
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditSolutionElement', expect.objectContaining({
      kind: 'SYSTEM', parentId: null, external: true }));
  });

  it("won't create a container without its parent", async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', elementId: 'new' }));
    queryParamMap = convertToParamMap({ kind: 'CONTAINER' });
    await render();
    comp.form.controls.name.setValue('Orphan');
    expect(comp.canSave()).toBe(false);
  });

  it('offers only the parents the rules allow, moves there and reads the element again', async () => {
    const el = await render();
    (q(el, 'element-move')!.querySelector('button') as HTMLButtonElement).click();
    const dialog = fixture.debugElement.query(By.directive(MoveElementDialogComponent)).componentInstance as MoveElementDialogComponent;
    expect(dialog.visible()).toBe(true);
    expect(dialog.options()).toEqual([{ label: 'Mail (System)', value: 4 }]);
    dialog.target.set(4);
    await dialog.move();
    expect(commands.execute).toHaveBeenCalledWith('MoveSolutionElement',
      { projectName: 'proj1', solutionElementId: 2, parentId: 4 });
    expect(elements.getElement).toHaveBeenCalledTimes(2);
  });

  it("shows the server's refusal", async () => {
    commands.execute.mockResolvedValue({ success: false, error: 'Shop already has an element named Web App.' });
    const el = await render();
    comp.form.controls.name.setValue('Web App');
    comp.form.controls.name.markAsDirty();
    await comp.onSave();
    fixture.detectChanges();
    expect(comp.errorMessage()).toBe('Shop already has an element named Web App.');
    expect(q(el, 'element-error')).not.toBeNull();
  });

  it('starts a relationship from this element', async () => {
    await render();
    comp.onNewRelationship();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'relationships', 'new'],
      { queryParams: { fromType: 'SolutionElement', fromId: 2 } });
    // #609: and to here
    comp.onNewRelationship('to');
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'relationships', 'new'],
      { queryParams: { toType: 'SolutionElement', toId: 2 } });
  });

  it('deletes after confirming, then goes back to the model', async () => {
    await render();
    const confirm = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirm, "confirm").mockImplementation(((c: { accept?: () => void }) => { c.accept?.(); return confirm; }) as never);
    comp.onDelete();
    await flush();
    expect(commands.execute).toHaveBeenCalledWith('DeleteSolutionElement',
      { projectName: 'proj1', solutionElementId: 2, version: 3 });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model']);
  });

  it('#621: goes back to the Model page as it was left, and passes that on to a child', async () => {
    const state = { listUrl: '/projects/proj1/model?tab=elements&item=SE-7Q2K9M' };
    history.replaceState(state, '');
    try {
      fixture.destroy();
      fixture = TestBed.createComponent(SolutionElementEditorComponent);
      comp = fixture.componentInstance;
      await render();
      comp.onAddChild();
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'model', 'elements', 'new'],
        { queryParams: { kind: 'COMPONENT', parentId: 2 }, state });
      comp.onBack();
      expect(router.navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'model'],
        { queryParams: { tab: 'elements', item: 'SE-7Q2K9M' }, state: { returning: true } });
    } finally {
      history.replaceState(null, '');
    }
  });

  it('#648: opens by key, and reads by the id after that', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', elementId: 'SE-7Q2K9M' }));
    await render();
    expect(elements.getElement).toHaveBeenLastCalledWith('proj1', 'SE-7Q2K9M');
    expect(comp.elementId).toBe(2);
    comp.onIssueResolved();
    await flush();
    expect(elements.getElement).toHaveBeenLastCalledWith('proj1', 2);
  });

  it('says so when the element is gone', async () => {
    elements.getElement.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    await render();
    expect(comp.editorState()).toBe('not-found');
  });

  it('hides editing from someone who cannot edit', async () => {
    permissions.canEdit.mockReturnValue(false);
    permissions.canDelete.mockReturnValue(false);
    const el = await render();
    expect(q(el, 'element-save')).toBeNull();
    expect(q(el, 'element-move')).toBeNull();
    expect(q(el, 'element-delete')).toBeNull();
  });
});
