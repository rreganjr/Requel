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
import { SolutionElementDto } from '../../models/solution-element';

import { expectNoAxeViolations } from '../../shared/testing/a11y';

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

describe('accessibility: ModelPageComponent (#584)', () => {
  let elements: { listElements: ReturnType<typeof vi.fn> };
  let relationships: { listRelationships: ReturnType<typeof vi.fn> };
  let commands: { execute: ReturnType<typeof vi.fn> };
  let permissions: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  let messages: { add: ReturnType<typeof vi.fn> };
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


  it('has no axe-core violations with a tree and a table', async () => {
    const el = await render();
    expect(el.querySelector('[data-testid="model-tree"]')).not.toBeNull();
    await expectNoAxeViolations(el);
  });

  it('has no axe-core violations when the model is empty', async () => {
    elements.listElements.mockResolvedValue([]);
    relationships.listRelationships.mockResolvedValue([]);
    const el = await render();
    expect(el.querySelector('[data-testid="model-empty"]')).not.toBeNull();
    await expectNoAxeViolations(el);
  });
});
