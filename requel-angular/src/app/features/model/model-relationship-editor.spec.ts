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
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ModelRelationshipEditorComponent } from './model-relationship-editor';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { ActorService } from '../../core/actor.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { SolutionElementDto } from '../../models/solution-element';
import { ModelRelationshipDto } from '../../models/model-relationship';

const flush = () => new Promise(r => setTimeout(r, 0));

const SHOP: SolutionElementDto = { id: 1, version: 0, name: 'Shop', kind: 'SYSTEM', depth: 0, parent: null };
const WEB: SolutionElementDto = { id: 2, version: 0, name: 'Web App', kind: 'CONTAINER', depth: 1,
  parent: { entityType: 'SolutionElement', id: 1, name: 'Shop' } };
const API: SolutionElementDto = { id: 3, version: 0, name: 'API', kind: 'CONTAINER', depth: 1,
  parent: { entityType: 'SolutionElement', id: 1, name: 'Shop' } };
const CUSTOMER = { entityType: 'Actor', id: 1, name: 'Customer' };
const WEB_REF = { entityType: 'SolutionElement', id: 2, name: 'Web App' };
const API_REF = { entityType: 'SolutionElement', id: 3, name: 'API' };
const REL: ModelRelationshipDto = { id: 9, version: 2, name: 'Web App → API', text: 'Orders',
  technology: 'HTTPS', from: WEB_REF, to: API_REF, entityKey: 'RL-7Q2K9M',
  useCases: [{ entityType: 'UseCase', id: 30, name: 'Place Order' }] };

describe('ModelRelationshipEditorComponent (#584)', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap = convertToParamMap({});
  let relationships: { getRelationship: ReturnType<typeof vi.fn>; listRelationships: ReturnType<typeof vi.fn> };
  let commands: { execute: ReturnType<typeof vi.fn> };
  let permissions: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ModelRelationshipEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', relationshipId: '9' }));
    queryParamMap = convertToParamMap({});
    relationships = {
      getRelationship: vi.fn().mockResolvedValue(REL),
      listRelationships: vi.fn().mockResolvedValue([REL]),
    };
    commands = { execute: vi.fn().mockResolvedValue({ success: true, entity: { ...REL, version: 3 } }) };
    permissions = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true),
    };
    TestBed.configureTestingModule({
      imports: [ModelRelationshipEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {
            paramMap: paramMap$.asObservable(),
            get snapshot() { return { queryParamMap }; },
          } },
        { provide: SolutionElementService, useValue: { listElements: vi.fn().mockResolvedValue([SHOP, WEB, API]) } },
        { provide: ModelRelationshipService, useValue: relationships },
        { provide: ActorService, useValue: { listActors: vi.fn().mockResolvedValue([{ id: 1, name: 'Customer' }, { id: 5, name: 'Clerk' }]) } },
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
    fixture = TestBed.createComponent(ModelRelationshipEditorComponent);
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
  const keys = (refs: { entityType: string; id: number | null }[]) => refs.map(r => r.entityType + ':' + r.id).sort();

  function startNew(query: Record<string, string> = {}): void {
    paramMap$.next(convertToParamMap({ name: 'proj1', relationshipId: 'new' }));
    queryParamMap = convertToParamMap(query);
  }

  it('#648: opens by key, reads by the id after that, and links its ends by their keys', async () => {
    relationships.getRelationship.mockResolvedValue({ ...REL, from: { ...WEB_REF, entityKey: 'SE-000001' } });
    paramMap$.next(convertToParamMap({ name: 'proj1', relationshipId: 'RL-7Q2K9M' }));
    const el = await render();
    expect(relationships.getRelationship).toHaveBeenLastCalledWith('proj1', 'RL-7Q2K9M');
    expect(comp.relationshipId).toBe(9);
    expect(q(el, 'relationship-from')?.getAttribute('href')).toBe('/projects/proj1/model/elements/SE-000001');
    comp.onIssueResolved();
    await flush();
    expect(relationships.getRelationship).toHaveBeenLastCalledWith('proj1', 9);
  });

  it('loads a relationship with its ends as links, each with Change for an editor (#609)', async () => {
    const el = await render();
    expect(comp.title()).toBe('Web App → API');
    expect(q(el, 'relationship-from')?.getAttribute('href')).toBe('/projects/proj1/model/elements/2');
    expect(q(el, 'relationship-to')?.getAttribute('href')).toBe('/projects/proj1/model/elements/3');
    expect(q(el, 'relationship-choose-from')?.textContent).toContain('Change');
    expect(q(el, 'relationship-swap')).not.toBeNull();
    expect((q(el, 'relationship-technology') as HTMLInputElement).value).toBe('HTTPS');
    expect(el.querySelectorAll('[data-testid="relationship-use-case-row"]').length).toBe(1);
  });

  it('links an actor end to its actor page', async () => {
    relationships.getRelationship.mockResolvedValue({ ...REL, from: CUSTOMER, to: WEB_REF });
    const el = await render();
    expect(q(el, 'relationship-from')?.getAttribute('href')).toBe('/projects/proj1/actors/1');
  });

  it('saves the technology and description, never the ends', async () => {
    await render();
    comp.form.controls.technology.setValue('gRPC');
    comp.form.controls.technology.markAsDirty();
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditModelRelationship', {
      projectName: 'proj1', relationshipId: 9, description: 'Orders', technology: 'gRPC', version: 2,
    });
    expect(comp.version).toBe(3);
  });

  it('creates from two chosen ends', async () => {
    startNew();
    commands.execute.mockResolvedValue({ success: true, entity: { ...REL, id: 15 } });
    const el = await render();
    expect(comp.canSave()).toBe(false);
    expect(q(el, 'relationship-from')?.textContent).toContain('Not chosen');
    comp.openEndSelector('from');
    comp.onEndSelected(CUSTOMER);
    comp.openEndSelector('to');
    comp.onEndSelected(WEB_REF);
    comp.form.controls.technology.setValue('HTTPS');
    expect(comp.title()).toBe('New relationship: Customer → Web App');
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditModelRelationship', {
      projectName: 'proj1', relationshipId: null, description: '', technology: 'HTTPS',
      fromType: 'Actor', fromId: 1, toType: 'SolutionElement', toId: 2, useCaseIds: [],
    });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'model', 'relationships', 'RL-7Q2K9M'], { replaceUrl: true });
  });

  it('#609: cites the use cases chosen before Create', async () => {
    startNew({ fromType: 'Actor', fromId: '1', toType: 'SolutionElement', toId: '2' });
    commands.execute.mockResolvedValue({ success: true, entity: { ...REL, id: 15 } });
    const el = await render();
    expect(q(el, 'relationship-hint')?.textContent).toContain("Use cases aren't ends");
    await comp.onUseCaseSelected({ entityType: 'UseCase', id: 30, name: 'Check out' });
    await comp.onUseCaseSelected({ entityType: 'UseCase', id: 31, name: 'Browse' });
    await comp.onRemoveUseCase({ entityType: 'UseCase', id: 31, name: 'Browse' });
    expect(commands.execute).not.toHaveBeenCalled();
    await comp.onSave();
    expect(commands.execute).toHaveBeenCalledWith('EditModelRelationship', expect.objectContaining({
      fromType: 'Actor', fromId: 1, toType: 'SolutionElement', toId: 2, useCaseIds: [30] }));
  });

  it('#609: starts with the To end the query names ("New relationship to here")', async () => {
    startNew({ toType: 'SolutionElement', toId: '3' });
    await render();
    expect(comp.to()).toEqual(API_REF);
    expect(comp.from()).toBeNull();
  });

  it('#609: swaps a new relationship\'s ends in the form', async () => {
    startNew({ fromType: 'Actor', fromId: '1', toType: 'SolutionElement', toId: '2' });
    await render();
    await comp.onSwap();
    expect(comp.from()).toEqual(WEB_REF);
    expect(comp.to()).toEqual(CUSTOMER);
    expect(commands.execute).not.toHaveBeenCalled();
  });

  it('#609: saves a swap of a saved relationship, keeping the rest', async () => {
    commands.execute.mockResolvedValue({ success: true,
      entity: { ...REL, version: 3, name: 'API → Web App', from: API_REF, to: WEB_REF } });
    await render();
    await comp.onSwap();
    expect(commands.execute).toHaveBeenCalledWith('EditModelRelationship', {
      projectName: 'proj1', relationshipId: 9, fromType: 'SolutionElement', fromId: 3,
      toType: 'SolutionElement', toId: 2, version: 2 });
    expect(comp.from()).toEqual(API_REF);
    expect(comp.title()).toBe('API → Web App');
    expect(comp.useCases()).toHaveLength(1);
  });

  it('#609: refuses a swap when a relationship already goes the other way', async () => {
    relationships.listRelationships.mockResolvedValue([REL,
      { ...REL, id: 10, name: 'API → Web App', from: API_REF, to: WEB_REF }]);
    await render();
    await comp.onSwap();
    expect(commands.execute).not.toHaveBeenCalled();
    expect(comp.errorMessage()).toContain('API → Web App already exists');
  });

  it('#609: changes a saved relationship\'s end', async () => {
    await render();
    comp.openEndSelector('to');
    comp.onEndSelected(CUSTOMER);
    await flush();
    expect(commands.execute).toHaveBeenCalledWith('EditModelRelationship', {
      projectName: 'proj1', relationshipId: 9, fromType: 'SolutionElement', fromId: 2,
      toType: 'Actor', toId: 1, version: 2 });
  });

  it('#609: offers neither Change nor Swap without Edit on relationships', async () => {
    permissions.canEdit.mockReturnValue(false);
    const el = await render();
    expect(q(el, 'relationship-choose-from')).toBeNull();
    expect(q(el, 'relationship-swap')).toBeNull();
  });

  it('starts from the element the query names', async () => {
    startNew({ fromType: 'SolutionElement', fromId: '2' });
    await render();
    expect(comp.from()).toEqual(WEB_REF);
  });

  it("hides the ends the rules forbid opposite an actor", async () => {
    startNew();
    await render();
    comp.onEndSelected(CUSTOMER);
    comp.openEndSelector('to');
    expect(keys(comp.excludedEnds())).toEqual(['Actor:1', 'Actor:5']);
  });

  it('hides the element itself, its family and an existing relationship that way', async () => {
    startNew({ fromType: 'SolutionElement', fromId: '2' });
    await render();
    comp.openEndSelector('to');
    // Web App sits in Shop; Web App → API already exists.
    expect(keys(comp.excludedEnds())).toEqual(['SolutionElement:1', 'SolutionElement:2', 'SolutionElement:3']);
  });

  it('adds and removes a use case, taking the relationship the command returns', async () => {
    await render();
    commands.execute.mockResolvedValue({ success: true, entity: { ...REL, version: 3,
      useCases: [...REL.useCases!, { entityType: 'UseCase', id: 31, name: 'Track Order' }] } });
    await comp.onUseCaseSelected({ entityType: 'UseCase', id: 31, name: 'Track Order' });
    expect(commands.execute).toHaveBeenCalledWith('AddUseCaseToRelationship',
      { projectName: 'proj1', relationshipId: 9, useCaseId: 31 });
    expect(comp.useCases().length).toBe(2);
    commands.execute.mockResolvedValue({ success: true, entity: { ...REL, version: 4, useCases: [] } });
    await comp.onRemoveUseCase({ entityType: 'UseCase', id: 30, name: 'Place Order' });
    expect(commands.execute).toHaveBeenCalledWith('RemoveUseCaseFromRelationship',
      { projectName: 'proj1', relationshipId: 9, useCaseId: 30 });
    expect(comp.useCases()).toEqual([]);
  });

  it("shows the server's refusal on create", async () => {
    startNew();
    commands.execute.mockResolvedValue({ success: false,
      error: 'A relationship can\'t join two actors; Customer and Clerk are both actors.' });
    await render();
    comp.onEndSelected(CUSTOMER);
    comp.openEndSelector('to');
    comp.onEndSelected({ entityType: 'Actor', id: 5, name: 'Clerk' });
    await comp.onSave();
    expect(comp.errorMessage()).toContain('both actors');
  });

  it('hides editing from someone who cannot edit', async () => {
    permissions.canEdit.mockReturnValue(false);
    permissions.canDelete.mockReturnValue(false);
    const el = await render();
    expect(q(el, 'relationship-save')).toBeNull();
    expect(q(el, 'relationship-delete')).toBeNull();
    expect(q(el, 'relationship-add-use-case')).toBeNull();
  });

  it('#621: goes back to the Model page as it was left, by its button and after a delete', async () => {
    const back = [['/projects', 'proj1', 'model'], { queryParams: { tab: 'relationships', at: 'SE-7Q2K9M' }, state: { returning: true } }];
    history.replaceState({ listUrl: '/projects/proj1/model?tab=relationships&at=SE-7Q2K9M' }, '');
    try {
      await render();
      comp.onBack();
      expect(router.navigate).toHaveBeenLastCalledWith(...back);
      vi.mocked(router.navigate).mockClear();
      const confirm = fixture.debugElement.injector.get(ConfirmationService);
      vi.spyOn(confirm, 'confirm').mockImplementation(((c: { accept?: () => void }) => { c.accept?.(); return confirm; }) as never);
      comp.onDelete();
      await flush();
      expect(router.navigate).toHaveBeenLastCalledWith(...back);
    } finally {
      history.replaceState(null, '');
    }
  });
});
