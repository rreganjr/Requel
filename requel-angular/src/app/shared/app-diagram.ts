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
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ThemeService } from '../core/theme.service';
import { MERMAID_RENDERER } from './mermaid-renderer';

/**
 * #576: draws Mermaid diagram text. Mermaid loads on first use; the diagram follows the app's light
 * or dark theme. "Show source" reveals the text; a render failure shows the message and the
 * source instead of an empty box. A parent that fetches the text passes its own loading and error
 * state in, so one box covers fetching and drawing. The `[toolbar]` slot is for the parent's own
 * controls, before the buttons (#625). `framed` draws the box, with the controls in a bar (#627).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-diagram',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <div class="diagram" [class.framed]="framed()" [attr.data-testid]="testid()">
      <div class="diagram-toolbar">
        <ng-content select="[toolbar]" />
        <p-button [label]="showSource() ? 'Hide source' : 'Show source'" icon="pi pi-code"
                  size="small" severity="secondary" [text]="true" [disabled]="!text()"
                  (onClick)="showSource.set(!showSource())"
                  data-testid="diagram-toggle-source" />
        @if (downloadLabel()) {
          <p-button [label]="downloadLabel()!" icon="pi pi-download" size="small" severity="secondary"
                    [text]="!framed()" [outlined]="framed()" [disabled]="loading()" (onClick)="download.emit()"
                    data-testid="diagram-download-plantuml" />
        }
      </div>
      @if (busy()) {
        <p class="diagram-status" role="status" data-testid="diagram-loading">Loading diagram…</p>
      }
      @if (message(); as msg) {
        <div class="diagram-error" role="alert" data-testid="diagram-error">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <span>The diagram could not be drawn: {{ msg }}</span>
        </div>
      }
      <!-- Mermaid's SVG goes in here directly; strict mode has already sanitized it. -->
      <div #svgHost class="diagram-svg" data-testid="diagram-svg" role="img"
           [attr.aria-label]="title() || 'Diagram'" [hidden]="!drawn() || !!message() || busy()"></div>
      @if (text() && (showSource() || message())) {
        <pre class="diagram-source" data-testid="diagram-source">{{ text() }}</pre>
      }
    </div>
  `,
  styles: [`
    .diagram { display: flex; flex-direction: column; gap: 0.5rem; }
    .diagram-toolbar { display: flex; gap: 0.25rem; justify-content: flex-end; flex-wrap: wrap; }
    .diagram-status { margin: 0; color: var(--p-text-muted-color); }
    .diagram-error { display: flex; gap: 0.5rem; align-items: baseline; color: var(--rq-tag-danger-fg); }
    .diagram-svg { overflow-x: auto; }
    .diagram-svg[hidden] { display: none; }
    /* #627: Mermaid puts grey behind the text on a line, which hides a conflict's red in the dark theme. */
    .diagram-svg ::ng-deep :is(.edgeLabel, .edgeLabel p, .labelBkg) { background-color: var(--rq-card-bg) !important; }
    .diagram-source {
      margin: 0; padding: 0.75rem; overflow-x: auto; max-height: 24rem;
      background: var(--p-content-hover-background); border-radius: var(--p-content-border-radius);
      font-size: 0.85rem; white-space: pre;
    }
    .framed { gap: 0; border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md); overflow: hidden; }
    .framed .diagram-toolbar {
      align-items: center; padding: var(--rq-space-2) var(--rq-space-3);
      border-bottom: 1px solid var(--rq-card-border); background: var(--rq-tint-bg);
    }
    .framed > :not(.diagram-toolbar) { margin: var(--rq-space-4); }
    .framed .diagram-svg { text-align: center; }
  `],
})
export class DiagramComponent {
  private readonly renderer = inject(MERMAID_RENDERER);
  private readonly theme = inject(ThemeService);

  /** Mermaid diagram text; null while the parent is still fetching. */
  readonly text = input<string | null>(null);
  /** Accessible name for the drawn diagram. */
  readonly title = input('');
  /** The parent is fetching the text. */
  readonly loading = input(false);
  /** A fetch error from the parent, shown in place of the diagram. */
  readonly error = input<string | null>(null);
  /** Label for the download button; no button when null. */
  readonly downloadLabel = input<string | null>(null);
  /** #627: a border around the diagram, and its controls in a tinted bar at the top. */
  readonly framed = input(false);
  readonly testid = input('diagram');

  readonly download = output<void>();

  readonly showSource = signal(false);
  readonly rendering = signal(false);
  readonly drawn = signal(false);
  readonly renderError = signal<string | null>(null);
  readonly busy = computed(() => this.loading() || this.rendering());
  readonly message = computed(() => this.error() ?? this.renderError());

  private readonly svgHost = viewChild<ElementRef<HTMLElement>>('svgHost');
  /** Bumped per render, so a slow render that finishes after a newer one is dropped. */
  private generation = 0;

  constructor() {
    effect(() => {
      const host = this.svgHost()?.nativeElement;
      const text = this.text();
      const dark = this.theme.isDark();
      if (host) void this.draw(host, text, dark);
    });
  }

  private async draw(host: HTMLElement, text: string | null, dark: boolean): Promise<void> {
    const generation = ++this.generation;
    this.renderError.set(null);
    if (!text) {
      host.innerHTML = '';
      this.drawn.set(false);
      this.rendering.set(false);
      return;
    }
    this.rendering.set(true);
    try {
      const svg = await this.renderer.render(text, dark);
      if (generation !== this.generation) return;
      host.innerHTML = svg;
      this.drawn.set(true);
    } catch (e) {
      if (generation !== this.generation) return;
      host.innerHTML = '';
      this.drawn.set(false);
      this.renderError.set(e instanceof Error && e.message ? e.message : String(e));
    } finally {
      if (generation === this.generation) this.rendering.set(false);
    }
  }
}
