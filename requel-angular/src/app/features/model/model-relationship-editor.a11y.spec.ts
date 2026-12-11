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
import { BehaviorSubject, EMPTY } from 'rxjs';
import { MessageService } from 'primeng/api';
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

import { expectNoAxeViolations } from '../../shared/testing/a11y';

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

describe('accessibility: ModelRelationshipEditorComponent (#584)', () => {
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
        provideNoopAnimations(),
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


  it('has no axe-core violations editing a relationship', async () => {
    const el = await render();
    expect(q(el, 'relationship-use-cases')).not.toBeNull();
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });

  it('has no axe-core violations creating one', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', relationshipId: 'new' }));
    queryParamMap = convertToParamMap({});
    const el = await render();
    expect(q(el, 'relationship-choose-from')).not.toBeNull();
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });
});
