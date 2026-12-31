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
import { TreeNode } from '@openng/optimus-ui/api';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ModelRelationshipDto } from '../../models/model-relationship';
import {
  ALLOWED_PARENTS, SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto,
} from '../../models/solution-element';

/**
 * #584: the solution model's rules as the app applies them before it asks the server, so the
 * tree refuses a bad drop and the pickers hide what can't be chosen. The server still checks
 * everything (#582, #583); these only save a round trip and explain why.
 */

/** The element tree, systems at the root, built from the list read (tree order, with parents). */
export function buildElementTree(elements: readonly SolutionElementDto[]): TreeNode<SolutionElementDto>[] {
  const nodes = new Map<number, TreeNode<SolutionElementDto>>();
  for (const e of elements) {
    nodes.set(e.id, {
      key: String(e.id),
      // What a screen reader calls the node (#621).
      label: `${e.name}, ${SOLUTION_ELEMENT_KIND_LABELS[e.kind] ?? e.kind}${e.external ? ' · external' : ''}`,
      data: e,
      children: [],
      expanded: true,
      // A system has nowhere to go; everything else can be dragged.
      draggable: e.kind !== 'SYSTEM',
      droppable: true,
      leaf: false,
    });
  }
  const roots: TreeNode<SolutionElementDto>[] = [];
  for (const e of elements) {
    const node = nodes.get(e.id)!;
    const parent = e.parent?.id != null ? nodes.get(e.parent.id) : undefined;
    if (parent) {
      parent.children!.push(node);
    } else {
      roots.push(node);
    }
  }
  for (const node of nodes.values()) {
    node.leaf = node.children!.length === 0;
  }
  return roots;
}

/**
 * #621: the elements whose name or key has the text in it, in any case, with everything they are
 * inside, so the tree still says where they are. All of them for no text.
 */
export function filterElements(elements: readonly SolutionElementDto[], text: string): readonly SolutionElementDto[] {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return elements;
  const keep = new Set<number>();
  for (const e of elements) {
    if (e.name.toLowerCase().includes(wanted) || e.entityKey?.toLowerCase().includes(wanted)) {
      keep.add(e.id);
      for (const id of ancestorIds(e.id, elements)) keep.add(id);
    }
  }
  return elements.filter(e => keep.has(e.id));
}

/** Each element's parent id, from the list read. */
function parentIds(elements: readonly SolutionElementDto[]): Map<number, number | null> {
  return new Map(elements.map(e => [e.id, e.parent?.id ?? null]));
}

/** The ids above an element, nearest first. */
export function ancestorIds(id: number, elements: readonly SolutionElementDto[]): number[] {
  const parents = parentIds(elements);
  const result: number[] = [];
  let current = parents.get(id) ?? null;
  while (current != null && !result.includes(current)) {
    result.push(current);
    current = parents.get(current) ?? null;
  }
  return result;
}

/** The ids below an element, at any depth. */
export function descendantIds(id: number, elements: readonly SolutionElementDto[]): number[] {
  return elements.filter(e => e.id !== id && ancestorIds(e.id, elements).includes(id)).map(e => e.id);
}

function article(label: string): string {
  return /^[AEIOU]/i.test(label) ? 'an' : 'a';
}

/**
 * Why `element` can't move under `newParent` (null for the root), or null when it can. Mirrors
 * the server's level rules and its own-subtree check, and treats a move to the current parent
 * as nothing to do.
 */
export function moveProblem(
  element: SolutionElementDto,
  newParent: SolutionElementDto | null,
  elements: readonly SolutionElementDto[],
): string | null {
  const kind = SOLUTION_ELEMENT_KIND_LABELS[element.kind].toLowerCase();
  if (newParent == null) {
    return element.kind === 'SYSTEM' ? null : `A ${kind} can't sit at the top; only systems do.`;
  }
  if (newParent.id === element.id || descendantIds(element.id, elements).includes(newParent.id)) {
    return `${element.name} can't move inside itself.`;
  }
  const allowed = ALLOWED_PARENTS[element.kind];
  if (!allowed.includes(newParent.kind)) {
    if (allowed.length === 0) {
      return 'A system has no parent.';
    }
    const where = allowed.map(k => {
      const label = SOLUTION_ELEMENT_KIND_LABELS[k].toLowerCase();
      return `${article(label)} ${label}`;
    }).join(' or ');
    const parentKind = SOLUTION_ELEMENT_KIND_LABELS[newParent.kind].toLowerCase();
    return `${article(kind).replace(/^a/, 'A')} ${kind} sits in ${where}; ${newParent.name} is `
      + `${article(parentKind)} ${parentKind}.`;
  }
  if ((element.parent?.id ?? null) === newParent.id) {
    return `${element.name} is already in ${newParent.name}.`;
  }
  return null;
}

/**
 * #609: where a drop on `dropped` puts `element`: `dropped` itself when it can hold it, otherwise
 * the nearest of its ancestors that can (a component dropped on a component goes into that
 * component's container; a container dropped on a container or a component goes into its system).
 * `problem` is set, and `parent` undefined, when neither `dropped` nor any ancestor fits: the
 * reason `dropped` itself doesn't.
 */
export function resolveDrop(
  element: SolutionElementDto,
  dropped: SolutionElementDto | null,
  elements: readonly SolutionElementDto[],
): { parent: SolutionElementDto | null; problem: null } | { parent: undefined; problem: string } {
  const first = moveProblem(element, dropped, elements);
  if (first == null) return { parent: dropped, problem: null };
  const seen = new Set<number>();
  for (let at = dropped; at?.parent?.id != null && !seen.has(at.id);) {
    seen.add(at.id);
    const up = elements.find(e => e.id === at!.parent!.id) ?? null;
    if (up == null) break;
    if (moveProblem(element, up, elements) == null) return { parent: up, problem: null };
    at = up;
  }
  return { parent: undefined, problem: first };
}

/** The elements `element` may move under, in list (tree) order. */
export function allowedParents(
  element: SolutionElementDto,
  elements: readonly SolutionElementDto[],
): SolutionElementDto[] {
  return elements.filter(p => moveProblem(element, p, elements) == null);
}

/**
 * Whether a tree drop landed between nodes (on a drop point) rather than on a node. Optimus UI's
 * drop event doesn't say, but its drop points are their own elements.
 */
export function isSiblingDrop(event: Event | null | undefined): boolean {
  const target = event?.target as Element | null | undefined;
  return !!target?.closest?.('.p-tree-node-droppoint, .p-tree-node-drop-point');
}

export type EndType = 'Actor' | 'SolutionElement';

export interface EndRef {
  entityType: string;
  id: number | null;
}

/**
 * The ends the rules forbid opposite `other` (#583): with an actor, every other actor; with an
 * element, the element itself and everything above or below it; and, when `direction` and the
 * existing relationships are given, every end that already has a relationship that way.
 */
export function forbiddenEnds(
  other: EntityReferenceDto | null,
  direction: 'from' | 'to',
  actors: readonly EntityReferenceDto[],
  elements: readonly SolutionElementDto[],
  existing: readonly ModelRelationshipDto[] = [],
): EndRef[] {
  if (other?.id == null) {
    return [];
  }
  const forbidden: EndRef[] = [];
  if (other.entityType === 'Actor') {
    for (const a of actors) forbidden.push({ entityType: 'Actor', id: a.id });
  } else {
    forbidden.push({ entityType: 'SolutionElement', id: other.id });
    for (const id of [...ancestorIds(other.id, elements), ...descendantIds(other.id, elements)]) {
      forbidden.push({ entityType: 'SolutionElement', id });
    }
  }
  // `direction` is the end being chosen: choosing `to` with `other` as the from end.
  for (const r of existing) {
    const fixed = direction === 'to' ? r.from : r.to;
    const chosen = direction === 'to' ? r.to : r.from;
    if (fixed.entityType === other.entityType && fixed.id === other.id) {
      forbidden.push({ entityType: chosen.entityType, id: chosen.id });
    }
  }
  return forbidden;
}
