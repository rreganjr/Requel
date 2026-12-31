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
import { Component } from '@angular/core';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from '@openng/optimus-ui/api';
import { vi } from 'vitest';
import { CommandService } from '../../../core/command.service';
import { DiagramService } from '../../../core/diagram.service';
import { DocumentImportService } from '../../../core/document-import.service';
import { ModelRelationshipService } from '../../../core/model-relationship.service';
import { PermissionService } from '../../../core/permission.service';
import { ProjectService } from '../../../core/project.service';
import { SolutionElementService } from '../../../core/solution-element.service';
import { C4DrawingDto, C4FindingDto, C4ViewDto } from '../../../models/diagram';
import { EntityReferenceDto } from '../../../models/entity-reference';
import { ModelRelationshipDto } from '../../../models/model-relationship';
import { SolutionElementDto, SolutionElementKind } from '../../../models/solution-element';
import { MERMAID_RENDERER } from '../../../shared/mermaid-renderer';
import { ModelPageComponent } from '../model-page';

/**
 * #621: the mockups' Storefront: Web App (Cart Controller in it) and API are its containers, Payment
 * Gateway is external with nothing related to it, and Visitor uses Web App for Check out. API has two
 * findings, Web App two and the relationship one.
 */
const el = (id: number, name: string, kind: SolutionElementKind, parent: SolutionElementDto | null = null,
  more: Partial<SolutionElementDto> = {}): SolutionElementDto => ({
  id, version: 0, entityKey: `SE-00000${id}`, name, kind, depth: 0, parent: parent && ref(parent), ...more });
const ref = (e: SolutionElementDto): EntityReferenceDto =>
  ({ entityType: 'SolutionElement', id: e.id, name: e.name, entityKey: e.entityKey });

export const STORE = el(1, 'Storefront', 'SYSTEM', null, { text: 'Sells things.' });
export const WEB = el(2, 'Web App', 'CONTAINER', STORE);
export const CART = el(3, 'Cart Controller', 'COMPONENT', WEB, { technology: 'Angular' });
export const API = el(4, 'API', 'CONTAINER', STORE);
export const PAY = el(5, 'Payment Gateway', 'SYSTEM', null, { external: true });
export const VISITOR: EntityReferenceDto = { entityType: 'Actor', id: 2, name: 'Visitor', entityKey: 'AC-000002' };
export const USES: ModelRelationshipDto = { id: 2, version: 0, entityKey: 'RL-000002', name: 'Visitor → Web App', technology: 'HTTPS',
  from: VISITOR, to: ref(WEB), useCases: [{ entityType: 'UseCase', id: 30, name: 'Check out', entityKey: 'UC-000030' }] };
const USES_REF: EntityReferenceDto = { entityType: 'ModelRelationship', id: 2, name: USES.name, entityKey: USES.entityKey };

export const CONTEXT: C4ViewDto = { system: ref(STORE), type: 'context', title: 'System context: Storefront',
  items: [ref(STORE), VISITOR, USES_REF] };
export const CONTAINERS: C4ViewDto = { system: ref(STORE), type: 'container', title: 'Containers: Storefront',
  items: [ref(STORE), ref(WEB), ref(API), VISITOR, USES_REF] };

const finding = (subject: EntityReferenceDto | null, message: string, severity = 'ERROR'): C4FindingDto =>
  ({ severity, type: 'x', message, subject });
export const FINDINGS: C4FindingDto[] = [
  finding(ref(API), 'The container "Storefront.API" is missing a description.'),
  finding(ref(API), 'The container "Storefront.API" is missing a technology.'),
  finding(ref(WEB), 'The container "Storefront.Web App" is missing a description.'),
  finding(ref(WEB), 'The container "Storefront.Web App" is missing a technology.', 'WARNING'),
  finding(USES_REF, 'The relationship is missing a description.'),
];

/** What Mermaid makes of a drawing with these nodes: marked groups, and a line with its label. */
export const SVG = `<svg role="graphics-document document" aria-roledescription="flowchart-v2" viewBox="0 0 400 200">
  <g class="cluster rq-c4-boundary rq-n1"><rect></rect><g class="cluster-label"><foreignObject><span class="nodeLabel">Storefront</span></foreignObject></g></g>
  <path data-id="rq-l9" class="flowchart-link" d="M0,0L9,9"></path>
  <g class="edgeLabel"><g class="label" data-id="rq-l9"><foreignObject><span class="edgeLabel"><p>Check out</p></span></foreignObject></g></g>
  <g class="node rq-c4-container rq-n2"><rect></rect><foreignObject><div class="rq-c4-name">Web App</div><div class="rq-c4-kind">[Container]</div></foreignObject></g>
  <g class="node rq-c4-person rq-n7"><rect></rect><foreignObject><div class="rq-c4-name">Visitor</div><div class="rq-c4-kind">[Person]</div></foreignObject></g>
  <g class="node rq-c4-container rq-n4"><rect></rect><foreignObject><div class="rq-c4-name">API</div><div class="rq-c4-kind">[Container]</div></foreignObject></g>
</svg>`;
export const drawingOf = (view: C4ViewDto): C4DrawingDto => ({
  type: view.type, format: 'mermaid', title: view.title, text: `graph LR %% source of ${view.type}`, drawing: `graph LR %% ${view.type}`,
  nodes: [
    { marker: 'rq-n1', shape: 'boundary', item: ref(STORE) }, { marker: 'rq-n2', shape: 'node', item: ref(WEB) },
    { marker: 'rq-n7', shape: 'node', item: VISITOR }, { marker: 'rq-n4', shape: 'node', item: ref(API) },
    { marker: 'rq-l9', shape: 'line', item: USES_REF },
  ],
});

@Component({ template: 'An editor', standalone: true })
class EditorStubComponent {}

export const flush = () => new Promise(r => setTimeout(r, 0));

/** The page at its route with a real router, over services that answer with the Storefront. */
export function modelPage() {
  const elements = { listElements: vi.fn().mockResolvedValue([STORE, API, WEB, CART, PAY]) };
  const relationships = { listRelationships: vi.fn().mockResolvedValue([USES]) };
  const diagrams = {
    c4Views: vi.fn().mockImplementation(() => Promise.resolve([{ ...CONTEXT }, { ...CONTAINERS }])),
    c4Drawing: vi.fn().mockImplementation((_p: string, _s: number, type: string) =>
      Promise.resolve(drawingOf(type === 'context' ? CONTEXT : CONTAINERS))),
    c4Findings: vi.fn().mockResolvedValue(FINDINGS),
    c4View: vi.fn().mockImplementation((_p: string, _s: number, type: string, format: string) =>
      Promise.resolve({ type, format, title: type, text: format })),
    download: vi.fn(),
  };
  const commands = { execute: vi.fn().mockResolvedValue({ success: true, entity: null }) };
  const permissions = { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: vi.fn().mockReturnValue(true) };
  const messages = { add: vi.fn() };
  const imports = {
    availability: vi.fn().mockResolvedValue({ available: true, reason: null }),
    startModel: vi.fn().mockResolvedValue({ success: true, entity: { id: 31 } }),
  };
  const renderer = { render: vi.fn().mockResolvedValue(SVG) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'projects/:name/model', component: ModelPageComponent },
        { path: '**', component: EditorStubComponent },
      ]),
      { provide: SolutionElementService, useValue: elements },
      { provide: ModelRelationshipService, useValue: relationships },
      { provide: DiagramService, useValue: diagrams },
      { provide: CommandService, useValue: commands },
      { provide: PermissionService, useValue: permissions },
      { provide: ProjectService, useValue: { notifyTreeChanged: vi.fn() } },
      { provide: MessageService, useValue: messages },
      { provide: DocumentImportService, useValue: imports },
      { provide: MERMAID_RENDERER, useValue: renderer },
    ],
  });
  let harness: RouterTestingHarness;

  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await flush();
      harness.detectChanges();
    }
  };
  const root = () => harness.routeNativeElement as HTMLElement;
  const all = (testid: string) => [...root().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];
  const one = (testid: string) => all(testid)[0] ?? null;
  return {
    elements, relationships, diagrams, commands, permissions, messages, imports, renderer, settle, root, all, one,
    /** Opens an address, by default the project's Model page with a query. */
    async open(query = '', project = 'proj1') {
      if (!harness) {
        harness = await RouterTestingHarness.create();
        TestBed.inject(Router).setUpLocationChangeListener();
      }
      await harness.navigateByUrl(`/projects/${project}/model${query}`);
      await settle();
      return root();
    },
    async click(target: Element | string | null) {
      const element = typeof target === 'string' ? one(target) : target;
      if (!element) throw new Error(`Nothing to click: ${String(target)}`);
      (element.tagName === 'P-BUTTON' ? element.querySelector('button')! : element).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      await settle();
    },
    async back() {
      TestBed.inject(Location).back();
      await settle();
    },
    /** The query of the address, as an object. */
    query: () => ({ ...TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams }),
    url: () => TestBed.inject(Router).url,
    /** The state of the history entry, which an editor's way back goes by. */
    state: () => TestBed.inject(Location).getState(),
    page: () => harness.routeDebugElement!.componentInstance as ModelPageComponent,
    part: <T>(selector: string) => harness.routeDebugElement!.query(d => d.name === selector)?.componentInstance as T,
    text: (testid: string) => one(testid)?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
  };
}

export type ModelPageFixture = ReturnType<typeof modelPage>;
