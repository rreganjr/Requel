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
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { SolutionElementEditorComponent } from './solution-element-editor';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { SolutionElementDto } from '../../models/solution-element';

import { expectNoAxeViolations } from '../../shared/testing/a11y';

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

describe('accessibility: SolutionElementEditorComponent (#584)', () => {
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
        provideNoopAnimations(),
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


  it('has no axe-core violations editing a container', async () => {
    const el = await render();
    expect(q(el, 'element-technology')).not.toBeNull();
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });

  it('has no axe-core violations creating a system', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', elementId: 'new' }));
    queryParamMap = convertToParamMap({ kind: 'SYSTEM' });
    const el = await render();
    expect(q(el, 'element-external')).not.toBeNull();
    await expectNoAxeViolations(el, ['p-confirmdialog']);
  });

  it('keeps the stable control ids the e2e page objects address', async () => {
    const el = await render();
    for (const id of ['name', 'technology', 'text']) {
      expect(el.querySelector('#' + id), 'missing #' + id).not.toBeNull();
      expect(el.querySelector(`label[for="${id}"]`), 'no label for #' + id).not.toBeNull();
    }
  });
});
