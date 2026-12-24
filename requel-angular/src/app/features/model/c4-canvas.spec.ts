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
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { C4DrawingDto } from '../../models/diagram';
import { EntityReferenceDto } from '../../models/entity-reference';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { C4CanvasComponent } from './c4-canvas';
import { CONTAINERS, CONTEXT, SVG, VISITOR, WEB, drawingOf, flush } from './testing/model-fixture';

@Component({
  standalone: true, imports: [C4CanvasComponent],
  template: '<app-c4-canvas [drawing]="drawing()" [selected]="selected()" (picked)="picked.push($event)" (failed)="failed = $event" />',
})
class HostComponent {
  readonly drawing = signal<C4DrawingDto | null>(drawingOf(CONTAINERS));
  readonly selected = signal<EntityReferenceDto | null>(null);
  readonly picked: EntityReferenceDto[] = [];
  failed: string | null | undefined;
}

describe('C4CanvasComponent (#621)', () => {
  let renderer: { render: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let host: HostComponent;
  let el: HTMLElement;
  const webRef = { entityType: 'SolutionElement', id: WEB.id, name: WEB.name };

  async function settle() {
    for (let i = 0; i < 3; i++) { fixture.detectChanges(); await flush(); }
    fixture.detectChanges();
  }
  const q = (selector: string) => el.querySelector<HTMLElement>(selector)!;
  const press = (target: Element, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(async () => {
    renderer = { render: vi.fn().mockResolvedValue(SVG) };
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [{ provide: MERMAID_RENDERER, useValue: renderer }] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    await settle();
  });

  it('draws the drawing, not the source, in its own look', () => {
    const [text, dark, look] = renderer.render.mock.calls[0];
    expect([text, dark]).toEqual(['graph LR %% container', false]);
    expect(look.themeCSS).toContain('var(--p-primary-color)');
    expect(look.securityLevel).toBeUndefined();
    expect(host.failed).toBeNull();
    expect(q('[data-testid="c4-drawing"]').getAttribute('aria-label')).toBe('Containers: Storefront');
  });

  it('makes each marked part a button with a name', () => {
    const names = [...el.querySelectorAll('[data-testid="c4-drawing"] [role="button"]')].map(b => b.getAttribute('aria-label'));
    expect(names).toEqual(['Storefront, the system these are in', 'Relationship: Visitor → Web App', 'Web App, Container',
      'Visitor, Person', 'API, Container']);
    for (const button of el.querySelectorAll('[role="button"]')) expect(button.getAttribute('tabindex')).toBe('0');
  });

  it('says which item was clicked, by its marker, on a node, a line or its label', () => {
    for (const selector of ['.rq-n2 .rq-c4-name', '.rq-c4-hit', 'g[data-id="rq-l9"] p', '.rq-n7 rect']) {
      q(selector).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    expect(host.picked.map(i => `${i.entityType} ${i.id}`)).toEqual(
      ['SolutionElement 2', 'ModelRelationship 2', 'ModelRelationship 2', 'Actor 2']);
    q('[data-testid="c4-drawing"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.picked).toHaveLength(4);
  });

  it('selects with Enter and Space, and leaves the other keys to the page', () => {
    expect(press(q('.rq-n2'), 'Enter').defaultPrevented).toBe(true);
    expect(press(q('.rq-n4'), ' ').defaultPrevented).toBe(true);
    expect(press(q('.rq-n4'), 'ArrowDown').defaultPrevented).toBe(false);
    expect(host.picked.map(i => i.name)).toEqual(['Web App', 'API']);
  });

  it('shows the selected item, and an actor is not the element with its id', async () => {
    host.selected.set(webRef);
    await settle();
    expect(q('.rq-n2').classList).toContain('rq-selected');
    expect(q('.rq-n2').getAttribute('aria-pressed')).toBe('true');
    expect(q('.rq-n7').classList).not.toContain('rq-selected');
    host.selected.set(VISITOR);
    await settle();
    expect(q('.rq-n2').getAttribute('aria-pressed')).toBe('false');
    expect(q('.rq-n7').classList).toContain('rq-selected');
  });

  it('binds a new drawing again, with the selection', async () => {
    host.selected.set(webRef);
    await settle();
    host.drawing.set(drawingOf(CONTEXT));
    await settle();
    expect(el.querySelectorAll('.rq-c4-hit')).toHaveLength(1);
    expect(q('.rq-n2').classList).toContain('rq-selected');
    q('.rq-n2').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.picked).toHaveLength(1);
  });

  it('never puts an odd marker in a selector', async () => {
    host.drawing.set({ ...drawingOf(CONTAINERS), nodes: [{ marker: 'x"], *', shape: 'node', item: webRef }] });
    await settle();
    expect(host.failed).toBeNull();
    expect(el.querySelectorAll('[role="button"]')).toHaveLength(0);
  });

  it('drops a slow drawing that finishes after a newer one', async () => {
    let late!: (svg: string) => void;
    renderer.render.mockImplementationOnce(() => new Promise(r => { late = r; }));
    host.drawing.set(drawingOf(CONTEXT));
    await settle();
    host.drawing.set(drawingOf(CONTAINERS));
    await settle();
    late('<svg data-late="1"></svg>');
    await settle();
    expect(el.querySelector('[data-late]')).toBeNull();
    expect(q('.rq-n2')).not.toBeNull();
  });

  it('drops a drawing that finishes after the tab is left', async () => {
    let late!: (svg: string) => void;
    renderer.render.mockImplementationOnce(() => new Promise(r => { late = r; }));
    host.drawing.set(drawingOf(CONTEXT));
    await settle();
    host.failed = undefined;
    fixture.destroy();
    late(SVG);
    await flush();
    expect(host.failed).toBeUndefined();
  });

  it('says why a drawing failed and hides the canvas, until one can be drawn', async () => {
    renderer.render.mockRejectedValueOnce(new Error('Parse error'));
    host.drawing.set(drawingOf(CONTEXT));
    await settle();
    expect(host.failed).toBe('Parse error');
    expect(q('.frame').classList).toContain('is-hidden');
    host.drawing.set(drawingOf(CONTAINERS));
    await settle();
    expect(host.failed).toBeNull();
    expect(q('.frame').classList).not.toContain('is-hidden');
  });

  describe('zoom', () => {
    const click = async (testid: string) => { q(`[data-testid="${testid}"] button`).click(); await settle(); };
    const level = () => q('[data-testid="c4-zoom-level"]').textContent;

    beforeEach(async () => {
      // The drawing is 400 by 200; jsdom has no layout, so the canvas gets a size here.
      const viewport = q('[data-testid="c4-viewport"]');
      Object.defineProperty(viewport, 'clientWidth', { value: 236, configurable: true });
      Object.defineProperty(viewport, 'clientHeight', { value: 236, configurable: true });
      await click('c4-zoom-fit');
    });

    it('fits the whole drawing, and steps in and out from there', async () => {
      expect(level()).toBe('50%');
      expect(q('svg').getAttribute('width')).toBe('200');
      await click('c4-zoom-in');
      expect(level()).toBe('63%');
      await click('c4-zoom-out');
      expect(level()).toBe('50%');
    });

    it('never fits a small drawing larger than itself', async () => {
      Object.defineProperty(q('[data-testid="c4-viewport"]'), 'clientWidth', { value: 2000, configurable: true });
      Object.defineProperty(q('[data-testid="c4-viewport"]'), 'clientHeight', { value: 2000, configurable: true });
      await click('c4-zoom-fit');
      expect(level()).toBe('100%');
    });

    it('stops at its limits', async () => {
      for (let i = 0; i < 12; i++) await click('c4-zoom-out');
      expect(level()).toBe('20%');
      expect(q('[data-testid="c4-zoom-out"] button').hasAttribute('disabled')).toBe(true);
      for (let i = 0; i < 16; i++) await click('c4-zoom-in');
      expect(level()).toBe('300%');
    });
  });

  it('has no axe-core violations', async () => {
    host.selected.set(webRef);
    await settle();
    await expectNoAxeViolations(el);
  });
});
