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
import { ReviewDto } from './review';

/** #582: the levels of the solution model, outermost first. */
export type SolutionElementKind = 'SYSTEM' | 'CONTAINER' | 'COMPONENT' | 'MODULE';

export const SOLUTION_ELEMENT_KIND_LABELS: Record<SolutionElementKind, string> = {
  SYSTEM: 'System',
  CONTAINER: 'Container',
  COMPONENT: 'Component',
  MODULE: 'Module',
};

export const SOLUTION_ELEMENT_KIND_ICONS: Record<SolutionElementKind, string> = {
  SYSTEM: 'pi pi-server',
  CONTAINER: 'pi pi-box',
  COMPONENT: 'pi pi-th-large',
  MODULE: 'pi pi-file',
};

/** The kinds an element of each kind may sit in (server: SolutionElementKind.allowedParents). */
export const ALLOWED_PARENTS: Record<SolutionElementKind, readonly SolutionElementKind[]> = {
  SYSTEM: [],
  CONTAINER: ['SYSTEM'],
  COMPONENT: ['CONTAINER'],
  MODULE: ['COMPONENT', 'MODULE'],
};

/** The kind a new child of an element of this kind gets (#584: "Add container" on a system). */
export const CHILD_KIND: Record<SolutionElementKind, SolutionElementKind> = {
  SYSTEM: 'CONTAINER',
  CONTAINER: 'COMPONENT',
  COMPONENT: 'MODULE',
  MODULE: 'MODULE',
};

/** Technology applies to containers and below; external to systems only. */
export function hasTechnology(kind: SolutionElementKind | null | undefined): boolean {
  return kind != null && kind !== 'SYSTEM';
}

export interface SolutionElementDto {
  id: number;
  version: number;
  entityKey?: string | null;
  name: string;
  text?: string | null;
  kind: SolutionElementKind;
  technology?: string | null;
  external?: boolean;
  /** 0 for a system; the list read gives the elements in tree order with their depth. */
  depth: number;
  parent?: EntityReferenceDto | null;
  children?: EntityReferenceDto[] | null;
  createdBy?: string | null;
  review?: ReviewDto | null;
}
