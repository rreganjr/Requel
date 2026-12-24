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
import { C4FindingDto, C4ViewDto } from '../../models/diagram';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ModelRelationshipDto } from '../../models/model-relationship';
import {
  SOLUTION_ELEMENT_KIND_ICONS, SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto,
} from '../../models/solution-element';
import { ENTITY_ICONS } from '../../shared/entity-routes';

/**
 * #621: an item of the model that can be selected: a solution element, an actor with a relationship,
 * or a relationship. Two items can have the same name, so they are told apart by type and id, and
 * named in the URL by key.
 */
export interface ModelItem {
  ref: EntityReferenceDto;
  /** What the `item` parameter holds: the item's key, or its id when it has none. */
  key: string;
  icon: string;
  /** "Container", "System · external", "Actor", "Relationship". */
  kind: string;
  /** What it is inside, outermost first: "Storefront / API"; empty at the top. */
  path: string;
  element?: SolutionElementDto;
  relationship?: ModelRelationshipDto;
}

/** Whether two references are the same item. Ids of different types overlap. */
export function sameItem(a: EntityReferenceDto | null | undefined, b: EntityReferenceDto | null | undefined): boolean {
  return !!a && !!b && a.entityType === b.entityType && a.id === b.id;
}

/** The items of a model, by reference and by what the URL calls them. */
export class ModelIndex {
  readonly items: readonly ModelItem[];
  private readonly byRef = new Map<string, ModelItem>();
  private readonly byKey = new Map<string, ModelItem>();

  constructor(elements: readonly SolutionElementDto[], relationships: readonly ModelRelationshipDto[]) {
    const byId = new Map(elements.map(e => [e.id, e]));
    for (const element of elements) {
      this.add({ entityType: 'SolutionElement', id: element.id, name: element.name, entityKey: element.entityKey }, {
        icon: SOLUTION_ELEMENT_KIND_ICONS[element.kind] ?? 'pi pi-box',
        kind: (SOLUTION_ELEMENT_KIND_LABELS[element.kind] ?? element.kind) + (element.external ? ' · external' : ''),
        path: pathOf(element, byId), element,
      });
    }
    for (const relationship of relationships) {
      for (const end of [relationship.from, relationship.to]) {
        if (end.entityType === 'Actor') this.add(end, { icon: ENTITY_ICONS['Actor'], kind: 'Actor', path: '' });
      }
    }
    for (const r of relationships) {
      this.add({ entityType: 'ModelRelationship', id: r.id, name: `${r.from.name} → ${r.to.name}`, entityKey: r.entityKey },
        { icon: ENTITY_ICONS['ModelRelationship'], kind: 'Relationship', path: '', relationship: r });
    }
    this.items = [...this.byRef.values()];
  }

  /** The item a reference names, or undefined when the model no longer has it. */
  of(ref: EntityReferenceDto | null | undefined): ModelItem | undefined {
    return ref ? this.byRef.get(`${ref.entityType}:${ref.id}`) : undefined;
  }

  /** The item the URL names, by key in any case, or undefined. */
  named(param: string | null): ModelItem | undefined {
    return param ? this.byKey.get(param.toLowerCase()) : undefined;
  }

  private add(ref: EntityReferenceDto, rest: Omit<ModelItem, 'ref' | 'key'>): void {
    const id = `${ref.entityType}:${ref.id}`;
    if (this.byRef.has(id)) return;
    const item: ModelItem = { ref, key: ref.entityKey ?? id, ...rest };
    this.byRef.set(id, item);
    this.byKey.set(item.key.toLowerCase(), item);
  }
}

function pathOf(element: SolutionElementDto, byId: ReadonlyMap<number, SolutionElementDto>): string {
  const names: string[] = [];
  const seen = new Set([element.id]);
  for (let at = element.parent?.id; at != null && !seen.has(at);) {
    seen.add(at);
    const parent = byId.get(at);
    if (!parent) break;
    names.unshift(parent.name);
    at = parent.parent?.id;
  }
  return names.join(' / ');
}

/** "Container · Storefront": what an item is and what it is in. */
export function describeItem(item: ModelItem): string {
  return item.path ? `${item.kind} · ${item.path}` : item.kind;
}

/** Whether a view shows an item. */
export function shows(view: C4ViewDto | null | undefined, item: ModelItem | null | undefined): boolean {
  return !!view && !!item && view.items.some(i => sameItem(i, item.ref));
}

/**
 * The view to open for an item, or null when none shows it. The view being looked at comes first.
 * Then a system's own context view, then a container's own system, then the same system's other view,
 * then any.
 */
export function viewFor(item: ModelItem, views: readonly C4ViewDto[], current: C4ViewDto | null): C4ViewDto | null {
  if (shows(current, item)) return current;
  const having = views.filter(v => shows(v, item));
  const element = item.element;
  const owner = element?.kind === 'SYSTEM' ? element.id : element?.kind === 'CONTAINER' ? element.parent?.id : null;
  return having.find(v => owner != null && v.system.id === owner)
    ?? having.find(v => v.system.id === current?.system.id) ?? having[0] ?? null;
}

/** Why no view shows an item, for beside the actions that still work on it. */
export function whyNotDrawn(item: ModelItem): string {
  if (item.relationship) {
    return 'No line in a diagram stands for this relationship alone.';
  }
  switch (item.element?.kind) {
    case 'COMPONENT': return "Components aren't drawn. The diagrams stop at containers.";
    case 'MODULE': return "Modules aren't drawn. The diagrams stop at containers.";
    case 'CONTAINER': return "Not in a diagram: its system is external, so what's inside isn't drawn.";
    default: return "Not in a diagram: nothing in a system this project builds has a relationship with it.";
  }
}

export type FindingSeverity = 'ERROR' | 'WARNING' | 'INFO';

export const FINDING_SEVERITIES: readonly { value: FindingSeverity; one: string; many: string }[] = [
  { value: 'ERROR', one: 'error', many: 'errors' },
  { value: 'WARNING', one: 'warning', many: 'warnings' },
  { value: 'INFO', one: 'note', many: 'notes' },
];

/** Structurizr has these three severities for a finding; anything newer reads as a note. */
export function severityOf(finding: C4FindingDto): FindingSeverity {
  return finding.severity === 'ERROR' || finding.severity === 'WARNING' ? finding.severity : 'INFO';
}

/** The findings about one item, or the ones about nothing in the model. */
export interface FindingGroup {
  id: string;
  /** Null when the findings name nothing that is still in the model. */
  item: ModelItem | null;
  name: string;
  findings: C4FindingDto[];
}

/** Groups findings by the item they are about, by type and id, in the order the first one came. */
export function groupFindings(findings: readonly C4FindingDto[], index: ModelIndex): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const finding of findings) {
    const s = finding.subject;
    const id = s ? `${s.entityType}:${s.id}` : 'model';
    let group = groups.get(id);
    if (!group) {
      groups.set(id, group = { id, item: index.of(s) ?? null, name: s?.name ?? 'The model', findings: [] });
    }
    group.findings.push(finding);
  }
  return [...groups.values()];
}

/** "2 errors", "1 error, 3 warnings". */
export function countFindings(findings: readonly C4FindingDto[]): string {
  return FINDING_SEVERITIES.map(s => {
    const n = findings.filter(f => severityOf(f) === s.value).length;
    return n ? `${n} ${n === 1 ? s.one : s.many}` : '';
  }).filter(Boolean).join(', ');
}
