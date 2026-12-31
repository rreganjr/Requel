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
import type { MermaidConfig } from 'mermaid';

/**
 * #621: how a C4 drawing looks: the server's classes (`rq-c4-person` and so on) on the app's theme
 * tokens, so a drawing follows the theme without being drawn again. Mermaid puts this inside the
 * drawing and scopes it to it. It has to be here and not in a component's styles because Mermaid
 * measures the labels before the drawing is in the page.
 *
 * What something is never shows by colour alone: the label says it, a person has round ends and a
 * database is a cylinder.
 */
const C4_CSS = `
  .rq-c4-name { font-weight: 700; font-size: 15px; line-height: 1.35; }
  .rq-c4-kind { font-size: 12px; line-height: 1.4; }
  .node .rq-c4-name { color: var(--p-text-color); }
  .node .rq-c4-kind { color: var(--p-text-secondary-color); }
  .node rect, .node path { fill: var(--rq-card-bg); stroke: var(--rq-c4-line); stroke-width: 1.25px; }
  .node.rq-c4-person rect { rx: 26px; ry: 26px; }
  .node.rq-c4-external rect { fill: var(--rq-tag-neutral-bg); }
  .cluster.rq-c4-boundary rect { fill: var(--rq-tint-bg); stroke: var(--rq-c4-line); stroke-width: 1px;
    stroke-dasharray: 5 4; rx: 10px; ry: 10px; }
  /* Mermaid's own title margin would also push the line labels off their lines. */
  .cluster-label { translate: 0 6px; }
  .cluster .nodeLabel, .cluster .nodeLabel p { color: var(--p-text-color); font-weight: 700; font-size: 14px; }
  .flowchart-link { stroke: var(--rq-c4-line); stroke-width: 1.5px; fill: none; }
  .marker, .marker path { fill: var(--rq-c4-line); stroke: var(--rq-c4-line); }
  .edgeLabel, .edgeLabel p, .edgeLabel rect { background-color: var(--rq-c4-paper); fill: var(--rq-c4-paper);
    color: var(--p-text-color); opacity: 1; font-size: 13px; line-height: 1.35; }

  [data-marker] { cursor: pointer; }
  .rq-c4-hit { stroke: transparent; stroke-width: 16px; fill: none; pointer-events: stroke; }
  .node[data-marker]:hover rect, .node[data-marker]:hover path { stroke: var(--p-primary-color); }
  .cluster[data-marker]:hover rect { stroke: var(--p-primary-color); }
  /* Focus is a ring around it, and selection its own thick edge, so both show at once. */
  .node[data-marker]:focus-visible, .cluster[data-marker]:focus-visible {
    outline: 3px solid var(--p-focus-ring-color, var(--p-primary-color)); outline-offset: 4px; }
  .flowchart-link[data-marker]:focus-visible { outline: none; stroke: var(--p-focus-ring-color, var(--p-primary-color)); stroke-width: 5px; }

  .node.rq-selected rect, .node.rq-selected path { stroke: var(--p-primary-color); stroke-width: 2.75px;
    fill: var(--rq-tag-primary-bg); }
  .node.rq-selected .rq-c4-name, .node.rq-selected .rq-c4-kind { color: var(--rq-tag-primary-fg); }
  .cluster.rq-selected .nodeLabel p { color: var(--p-primary-color); }
  .cluster.rq-selected rect { stroke: var(--p-primary-color); stroke-width: 2.25px; }
  .flowchart-link.rq-selected { stroke: var(--p-primary-color); stroke-width: 3px; }
  /* Not bolder: the label was measured as it was, and would be cut off. */
  .rq-selected .edgeLabel p { color: var(--p-primary-color); }
`;

/** Mermaid's settings for a C4 drawing. The labels are measured in the font the page has. */
export function c4Look(fontFamily: string): MermaidConfig {
  return {
    theme: 'base',
    look: 'classic',
    themeVariables: { fontFamily: fontFamily || 'sans-serif', fontSize: '14px' },
    themeCSS: C4_CSS,
    flowchart: { htmlLabels: true, wrappingWidth: 190, nodeSpacing: 36, rankSpacing: 64, padding: 16, useMaxWidth: false },
  };
}
