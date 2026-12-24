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
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked,
  viewChild,
} from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { C4DrawingDto, C4NodeDto } from '../../models/diagram';
import { EntityReferenceDto } from '../../models/entity-reference';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { c4Look } from './c4-look';
import { sameItem } from './model-items';
import { revealIn } from './reveal';

const [MIN_ZOOM, MAX_ZOOM, STEP] = [0.2, 3, 1.25];
const SVG = 'http://www.w3.org/2000/svg';

/**
 * #621: a C4 drawing to look around and select in. Mermaid draws and sanitizes it in strict mode;
 * after that this finds the parts the server marked ({@link C4NodeDto}) and makes them buttons. It
 * never goes by a visible name or by an id Mermaid made up. Selecting is only said, with
 * {@link picked}; the page decides, and {@link selected} shows what it decided.
 *
 * Every drawing starts fitted to the canvas and stays fitted as the window changes, until the user
 * zooms. The canvas scrolls once the drawing is larger than it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-c4-canvas',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <div class="frame" [class.is-hidden]="!drawn()">
      <div class="zoom" role="group" aria-label="Zoom">
        <p-button icon="pi pi-minus" ariaLabel="Zoom out" severity="secondary" size="small" [text]="true"
                  [disabled]="zoom() <= minZoom" (onClick)="zoomTo(zoom() / step)" data-testid="c4-zoom-out" />
        <span class="percent" role="status" data-testid="c4-zoom-level">{{ percent() }}</span>
        <p-button icon="pi pi-plus" ariaLabel="Zoom in" severity="secondary" size="small" [text]="true"
                  [disabled]="zoom() >= maxZoom" (onClick)="zoomTo(zoom() * step)" data-testid="c4-zoom-in" />
        <p-button label="Fit view" icon="pi pi-expand" severity="secondary" size="small" [text]="true"
                  (onClick)="fit()" data-testid="c4-zoom-fit" />
      </div>
      <!-- Focusable, so the arrow keys scroll a drawing larger than the canvas. -->
      <div #viewport class="viewport" tabindex="0" role="region" aria-label="Diagram canvas" data-testid="c4-viewport">
        <!-- Mermaid's SVG goes in here directly; strict mode has already sanitized it. -->
        <div #host class="drawing" role="group" [attr.aria-label]="drawing()?.title ?? 'Diagram'" data-testid="c4-drawing"
             (click)="onClick($event)" (keydown)="onKeydown($event)"></div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; --rq-c4-line: color-mix(in srgb, var(--p-primary-color) 45%, var(--p-text-secondary-color));
      --rq-c4-paper: color-mix(in srgb, var(--p-primary-color) 3%, var(--rq-card-bg)); }
    .frame { position: relative; }
    .is-hidden { visibility: hidden; height: 0; overflow: hidden; }
    .viewport { display: flex; height: clamp(20rem, 52vh, 38rem); overflow: auto; background-color: var(--rq-c4-paper);
      background-image: radial-gradient(color-mix(in srgb, var(--p-text-secondary-color) 28%, transparent) 1px, transparent 1px);
      background-size: 20px 20px; }
    .viewport:focus-visible { outline-offset: -2px; }
    /* Auto margins center a small drawing and, unlike centering, leave the start of a large one in reach. */
    .drawing { flex: none; margin: auto; padding: var(--rq-space-4); }
    .drawing ::ng-deep svg { display: block; }
    .zoom { position: absolute; right: var(--rq-space-3); bottom: var(--rq-space-3); z-index: 1; display: flex; align-items: center;
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-lg); background: var(--rq-card-bg); }
    .percent { min-width: 3rem; text-align: center; color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
  `],
})
export class C4CanvasComponent {
  private readonly renderer = inject(MERMAID_RENDERER);

  readonly drawing = input<C4DrawingDto | null>(null);
  readonly selected = input<EntityReferenceDto | null>(null);
  /** A marked part was clicked, or chosen with Enter or Space. */
  readonly picked = output<EntityReferenceDto>();
  /** The drawing could not be made; null once one can. */
  readonly failed = output<string | null>();

  readonly minZoom = MIN_ZOOM;
  readonly maxZoom = MAX_ZOOM;
  readonly step = STEP;
  readonly drawn = signal(false);
  readonly zoom = signal(1);
  readonly percent = computed(() => `${Math.round(this.zoom() * 100)}%`);

  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private nodes: readonly C4NodeDto[] = [];
  private size = { width: 0, height: 0 };
  private fitted = true;
  /** Bumped per drawing, so a slow one that finishes after a newer one is dropped. */
  private generation = 0;

  constructor() {
    effect(() => {
      const drawing = this.drawing();
      untracked(() => void this.draw(drawing));
    });
    effect(() => {
      const selected = this.selected();
      if (this.drawn()) untracked(() => this.mark(selected, true));
    });
    // A drawing still on its way when the tab is left has nowhere to go.
    inject(DestroyRef).onDestroy(() => this.generation++);
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => { if (this.fitted && this.drawn()) this.fit(); });
      effect(() => observer.observe(this.viewport().nativeElement));
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  private async draw(drawing: C4DrawingDto | null): Promise<void> {
    const generation = ++this.generation;
    const host = this.host().nativeElement;
    if (!drawing) {
      this.clear();
      return;
    }
    try {
      // A label measured before the page's font is in would be cut off.
      await document.fonts?.ready;
      const svg = await this.renderer.render(drawing.drawing, false, c4Look(getComputedStyle(host).fontFamily));
      if (generation !== this.generation) return;
      host.innerHTML = svg;
      this.nodes = drawing.nodes;
      this.bind(host);
      this.drawn.set(true);
      this.failed.emit(null);
      this.fit();
      this.mark(this.selected(), false);
    } catch (e) {
      if (generation !== this.generation) return;
      this.clear();
      this.failed.emit(e instanceof Error && e.message ? e.message : String(e));
    }
  }

  private clear(): void {
    this.host().nativeElement.innerHTML = '';
    this.nodes = [];
    this.drawn.set(false);
  }

  /** Makes each marked part a button. A line also gets a wide, unseen twin that is easy to hit. */
  private bind(host: HTMLElement): void {
    const svg = host.querySelector('svg');
    if (!svg) return;
    // The group around it has the name; the drawing's own document role would hide the buttons in it.
    svg.removeAttribute('role');
    svg.removeAttribute('aria-roledescription');
    const box = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
    this.size = { width: box[2] || 0, height: box[3] || 0 };
    svg.style.maxWidth = 'none';
    for (const node of this.nodes) {
      for (const part of this.partsOf(svg, node)) part.setAttribute('data-marker', node.marker);
      const button = this.buttonOf(svg, node);
      if (!button) continue;
      button.setAttribute('tabindex', '0');
      button.setAttribute('role', 'button');
      button.setAttribute('aria-label', node.shape === 'line' ? `Relationship: ${node.item.name}`
        : node.shape === 'boundary' ? `${node.item.name}, the system these are in` : labelOf(button) || node.item.name);
      if (node.shape === 'line') {
        const hit = document.createElementNS(SVG, 'path');
        hit.setAttribute('d', button.getAttribute('d') ?? '');
        hit.setAttribute('class', 'rq-c4-hit');
        hit.setAttribute('data-marker', node.marker);
        button.before(hit);
      }
    }
  }

  /** Everything in the drawing that belongs to a marked item: a line has a path and a label. */
  private partsOf(svg: SVGSVGElement, node: C4NodeDto): Element[] {
    // The marker goes into a selector, so it has to be what the server makes: letters, digits, dashes.
    if (!/^[\w-]+$/.test(node.marker)) return [];
    return Array.from(svg.querySelectorAll(
      node.shape === 'line' ? `[data-id="${node.marker}"]` : `g.${node.marker}`));
  }

  private buttonOf(svg: SVGSVGElement, node: C4NodeDto): Element | undefined {
    return this.partsOf(svg, node).find(part => node.shape !== 'line' || part.tagName.toLowerCase() === 'path');
  }

  private mark(selected: EntityReferenceDto | null, reveal: boolean): void {
    const svg = this.host().nativeElement.querySelector('svg');
    if (!svg) return;
    for (const node of this.nodes) {
      const is = sameItem(node.item, selected);
      for (const part of this.partsOf(svg, node)) part.classList.toggle('rq-selected', is);
      const button = this.buttonOf(svg, node);
      button?.setAttribute('aria-pressed', String(is));
      if (is && reveal && button) revealIn(this.viewport().nativeElement, button, 24);
    }
  }

  onClick(event: Event): void {
    this.pick(event);
  }

  onKeydown(event: KeyboardEvent): void {
    if ((event.key === 'Enter' || event.key === ' ') && this.pick(event)) event.preventDefault();
  }

  private pick(event: Event): boolean {
    const marker = (event.target as Element | null)?.closest?.('[data-marker]')?.getAttribute('data-marker');
    const node = marker ? this.nodes.find(n => n.marker === marker) : undefined;
    if (node) this.picked.emit(node.item);
    return !!node;
  }

  /** Shows all of the drawing, at most at its own size. */
  fit(): void {
    const { clientWidth, clientHeight } = this.viewport().nativeElement;
    const { width, height } = this.size;
    if (!width || !height || !clientWidth || !clientHeight) return;
    // The padding around the drawing, and a little more so that no scroll bar shows.
    const room = 36;
    this.scale(Math.min((clientWidth - room) / width, (clientHeight - room) / height, 1));
    this.fitted = true;
  }

  /** Zooms, keeping what is in the middle of the canvas there. */
  zoomTo(zoom: number): void {
    const viewport = this.viewport().nativeElement;
    const before = this.zoom();
    const middle = { x: viewport.scrollLeft + viewport.clientWidth / 2, y: viewport.scrollTop + viewport.clientHeight / 2 };
    this.scale(zoom);
    this.fitted = false;
    const by = this.zoom() / before;
    viewport.scrollLeft = middle.x * by - viewport.clientWidth / 2;
    viewport.scrollTop = middle.y * by - viewport.clientHeight / 2;
  }

  private scale(zoom: number): void {
    const to = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    this.zoom.set(to);
    const svg = this.host().nativeElement.querySelector('svg');
    if (!svg) return;
    svg.setAttribute('width', String(this.size.width * to));
    svg.setAttribute('height', String(this.size.height * to));
  }
}

/** "Web App, Container: Angular", from the two lines the server writes in a node. */
function labelOf(node: Element): string {
  return Array.from(node.querySelectorAll('.rq-c4-name, .rq-c4-kind'))
    .map(line => (line.textContent ?? '').trim().replace(/^\[(.*)\]$/, '$1')).filter(Boolean).join(', ');
}
