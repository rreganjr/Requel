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
import { InjectionToken } from '@angular/core';
import type { MermaidConfig } from 'mermaid';

/** #576: draws Mermaid text as an SVG string. */
export interface MermaidRenderer {
  /** #621: `look` is a drawing's own theme and spacing, over the app's light or dark one. */
  render(text: string, dark: boolean, look?: MermaidConfig): Promise<string>;
}

type MermaidApi = typeof import('mermaid').default;

let nextId = 0;

/**
 * Loads Mermaid on first use with a dynamic import, so the library is its own lazy chunk and never
 * part of the main bundle. `securityLevel: 'strict'` makes Mermaid sanitize the SVG (it holds
 * names users typed) and turns off click handlers.
 */
export class LazyMermaidRenderer implements MermaidRenderer {
  private lib: Promise<MermaidApi> | null = null;

  async render(text: string, dark: boolean, look: MermaidConfig = {}): Promise<string> {
    const mermaid = await this.load();
    // Every render sets the whole configuration: Mermaid starts from its defaults each time.
    mermaid.initialize({
      theme: dark ? 'dark' : 'default',
      ...look,
      startOnLoad: false,
      securityLevel: 'strict',
    });
    const id = `rq-mermaid-${++nextId}`;
    try {
      const { svg } = await mermaid.render(id, text);
      return svg;
    } finally {
      // A failed render can leave Mermaid's temporary elements in the page.
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  }

  private load(): Promise<MermaidApi> {
    if (!this.lib) {
      this.lib = import('mermaid').then(m => m.default);
      this.lib.catch(() => { this.lib = null; });
    }
    return this.lib;
  }
}

export const MERMAID_RENDERER = new InjectionToken<MermaidRenderer>('MERMAID_RENDERER', {
  providedIn: 'root',
  factory: () => new LazyMermaidRenderer(),
});
