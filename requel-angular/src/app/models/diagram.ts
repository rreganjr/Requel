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

import { EntityReferenceDto } from './entity-reference';

/** #575/#576: a generated diagram as the REST API returns it. */
export interface DiagramDto {
  /** `usecases`, `activity`, `sequence` or `goals` (#577). */
  type: string;
  /** `mermaid` or `plantuml`. */
  format: string;
  title: string;
  text: string;
}

export type ScenarioDiagramType = 'activity' | 'sequence';

/** #585: the C4 views: a system's context, and its containers. */
export type C4ViewType = 'context' | 'container';

/** #585: a C4 view there is. */
export interface C4ViewDto {
  system: EntityReferenceDto;
  type: C4ViewType;
  title: string;
  /** #621: the elements, actors and relationships the view shows. */
  items: EntityReferenceDto[];
}

/** #621: something in a drawing that stands for one item of the model. */
export interface C4NodeDto {
  /** The class on a node or boundary, or a line's `data-id`; the server makes it up. */
  marker: string;
  shape: 'node' | 'boundary' | 'line';
  item: EntityReferenceDto;
}

/** #621: a C4 view to select in: the Mermaid source as ever, and the drawing with its nodes. */
export interface C4DrawingDto extends DiagramDto {
  drawing: string;
  nodes: C4NodeDto[];
}

/** #585: something Structurizr's inspections found, about an element or relationship. */
export interface C4FindingDto {
  severity: 'ERROR' | 'WARNING' | 'INFO' | string;
  type: string;
  message: string;
  subject: EntityReferenceDto | null;
}
