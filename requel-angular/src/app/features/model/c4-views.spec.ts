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
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { C4ViewsComponent } from './c4-views';
import { DiagramService } from '../../core/diagram.service';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { ThemeService } from '../../core/theme.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));
class NoopResizeObserver { observe(): void {} unobserve(): void {} disconnect(): void {} }

const SHOP = { entityType: 'SolutionElement', id: 1, name: 'Shop', entityKey: 'SE-1' };
const MAIL = { entityType: 'SolutionElement', id: 4, name: 'Mail', entityKey: 'SE-4' };
const VIEWS = [
  { system: SHOP, type: 'context', title: 'System context: Shop' },
  { system: SHOP, type: 'container', title: 'Containers: Shop' },
  { system: MAIL, type: 'context', title: 'System context: Mail' },
];
const FINDINGS = [
  { severity: 'ERROR', type: 'model.container.technology', message: 'The container "Shop.API" is missing a technology.',
    subject: { entityType: 'SolutionElement', id: 2, name: 'API', entityKey: 'SE-2' } },
  { severity: 'WARNING', type: 'model.relationship.technology', message: 'Missing a technology.',
    subject: { entityType: 'ModelRelationship', id: 9, name: 'Web App → API', entityKey: 'RL-9' } },
];

describe('C4ViewsComponent (#585)', () => {
  beforeAll(() => { vi.stubGlobal('ResizeObserver', globalThis.ResizeObserver ?? NoopResizeObserver); });
  afterAll(() => vi.unstubAllGlobals());
  let diagrams: { c4Views: ReturnType<typeof vi.fn>; c4View: ReturnType<typeof vi.fn>;
    c4Findings: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: C4ViewsComponent;

  beforeEach(() => {
    diagrams = {
      c4Views: vi.fn().mockResolvedValue(VIEWS),
      c4View: vi.fn().mockImplementation((_p: string, id: number, view: string, format = 'mermaid') =>
        Promise.resolve({ type: view, format, title: `${view} ${id}`, text: `graph LR\n  a-->b %% ${view} ${id}` })),
      c4Findings: vi.fn().mockResolvedValue(FINDINGS),
      download: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [C4ViewsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: DiagramService, useValue: diagrams },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    fixture = TestBed.createComponent(C4ViewsComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'proj1');
  });

  async function render(): Promise<HTMLElement> {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws the first view and offers the others', async () => {
    const el = await render();
    expect(el.querySelector('[data-testid="c4-views"]')).not.toBeNull();
    expect(diagrams.c4View).toHaveBeenCalledWith('proj1', 1, 'context');
    expect(comp.viewOptions().map(o => o.label)).toEqual(['System context: Shop', 'Containers: Shop', 'System context: Mail']);
    comp.selectedIndex.set(1);
    await render();
    expect(diagrams.c4View).toHaveBeenLastCalledWith('proj1', 1, 'container');
  });

  it("shows only one system's views on its page, and no findings there", async () => {
    fixture.componentRef.setInput('systemId', 4);
    const el = await render();
    expect(comp.views().map(v => v.title)).toEqual(['System context: Mail']);
    expect(el.querySelector('[data-testid="c4-view-select"]')).toBeNull();
    expect(el.querySelector('[data-testid="c4-findings"]')).toBeNull();
    expect(diagrams.c4Findings).not.toHaveBeenCalled();
  });

  it('lists the findings, each linking to what it is about', async () => {
    fixture.componentRef.setInput('showFindings', true);
    const el = await render();
    const items = el.querySelectorAll('[data-testid="c4-finding"]');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Error');
    expect(items[0].querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/model/elements/2');
    expect(items[1].querySelector('a')?.getAttribute('href')).toBe('/projects/proj1/model/relationships/9');
  });

  it('says so when there is nothing to fix', async () => {
    fixture.componentRef.setInput('showFindings', true);
    diagrams.c4Findings.mockResolvedValue([]);
    const el = await render();
    expect(el.querySelector('[data-testid="c4-findings-none"]')).not.toBeNull();
  });

  it('downloads PlantUML and C4-PlantUML of the view shown', async () => {
    await render();
    await comp.downloadAs('plantuml');
    expect(diagrams.c4View).toHaveBeenLastCalledWith('proj1', 1, 'context', 'plantuml');
    expect(diagrams.download).toHaveBeenLastCalledWith(expect.objectContaining({ format: 'plantuml' }), 'Shop-context');
    await comp.downloadAs('c4plantuml');
    expect(diagrams.download).toHaveBeenLastCalledWith(expect.objectContaining({ format: 'c4plantuml' }), 'Shop-context-c4');
  });

  it('shows nothing without a model', async () => {
    diagrams.c4Views.mockResolvedValue([]);
    const el = await render();
    expect(el.querySelector('[data-testid="c4-views"]')).toBeNull();
    expect(diagrams.c4View).not.toHaveBeenCalled();
  });

  it('reloads when the model changes', async () => {
    await render();
    fixture.componentRef.setInput('refreshKey', 1);
    await render();
    expect(diagrams.c4Views).toHaveBeenCalledTimes(2);
  });

  it('shows an error when a view fails to load', async () => {
    diagrams.c4View.mockRejectedValue(new Error('down'));
    await render();
    expect(comp.error()).toContain('could not be loaded');
  });

  it('has no axe-core violations with views and findings', async () => {
    fixture.componentRef.setInput('showFindings', true);
    const el = await render();
    await expectNoAxeViolations(el);
  });
});
