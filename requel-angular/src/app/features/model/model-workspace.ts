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
import { ElementRef, Injectable, afterEveryRender, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { DiagramService } from '../../core/diagram.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { PermissionService } from '../../core/permission.service';
import { SolutionElementService } from '../../core/solution-element.service';
import { C4FindingDto, C4ViewDto } from '../../models/diagram';
import { ModelRelationshipDto } from '../../models/model-relationship';
import { CHILD_KIND, SolutionElementDto } from '../../models/solution-element';
import { entityRoute } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { FindingGroup, ModelIndex, ModelItem, groupFindings, shows, viewFor } from './model-items';

export type ModelTab = 'diagram' | 'elements' | 'relationships' | 'findings';
export type ReadState = 'loading' | 'ready' | 'failed';

const TABS: readonly ModelTab[] = ['diagram', 'elements', 'relationships', 'findings'];

/** What a link inside the page changes; whatever it leaves out stays as it is. */
export interface ModelPlace {
  tab?: ModelTab;
  /** The diagram to show; without one, the URL's, unless the place is another tab's item it doesn't show. */
  view?: C4ViewDto | null;
  /** The selected item; null for none. */
  item?: ModelItem | null;
  /** Relationships only: just the ones at this element or actor. */
  at?: ModelItem | null;
}

/**
 * #621: what the Model page's tabs share: the model, its views and findings, and where the user is in
 * it. The tab, the diagram and the selected item are in the URL (`tab`, `system`, `view`, `item`) and
 * nowhere else, so a reload, Back, a copied link and a trip to an editor all agree.
 *
 * The model, the views and the findings are read separately, so each can fail, and be tried again,
 * without the others. An answer for a project that is no longer shown is dropped.
 *
 * Provided by the page, so it lives as long as the page does.
 */
@Injectable()
export class ModelWorkspace {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly elementService = inject(SolutionElementService);
  private readonly relationshipService = inject(ModelRelationshipService);
  private readonly diagramService = inject(DiagramService);
  private readonly permissions = inject(PermissionService);

  /** The Relationships and Findings tabs' filter text and filters, and the way back from an editor. */
  readonly list = listState('model', { sort: 'name', filters: ['at', 'severity', 'type'] });
  readonly projectName = this.list.projectName;

  readonly elements = signal<SolutionElementDto[]>([]);
  readonly elementsState = signal<ReadState>('loading');
  readonly relationships = signal<ModelRelationshipDto[]>([]);
  readonly relationshipsState = signal<ReadState>('loading');
  readonly views = signal<C4ViewDto[]>([]);
  readonly viewsState = signal<ReadState>('loading');
  readonly findings = signal<C4FindingDto[]>([]);
  readonly findingsState = signal<ReadState>('loading');
  private readonly states = [this.elementsState, this.relationshipsState, this.viewsState, this.findingsState];
  private generation = 0;

  readonly canEditElements = computed(() => this.permissions.canEdit('SolutionElement'));
  readonly canEditRelationships = computed(() => this.permissions.canEdit('ModelRelationship'));

  readonly index = computed(() => new ModelIndex(this.elements(), this.relationships()));
  readonly empty = computed(() => this.elementsState() === 'ready' && this.relationshipsState() === 'ready'
    && !this.elements().length && !this.relationships().length);

  /** There is a view for each system the project builds, so the elements already say if there is one. */
  private readonly defaultTab = computed<ModelTab>(() =>
    this.elements().some(e => e.kind === 'SYSTEM' && !e.external) ? 'diagram' : 'elements');
  readonly tab = computed<ModelTab>(() =>
    TABS.find(t => t === this.list.param('tab')) ?? this.defaultTab());

  readonly selected = computed<ModelItem | null>(() => this.index().named(this.list.param('item')) ?? null);
  /**
   * The diagram the URL names. Without a system in it: the one for the selected item, else the first
   * system's, in the kind of view the URL asks for when there is one.
   */
  readonly view = computed<C4ViewDto | null>(() => {
    const views = this.views();
    const [system, type] = [this.list.param('system')?.toLowerCase(), this.list.param('view')];
    const named = views.find(v => systemKey(v).toLowerCase() === system);
    const item = this.selected();
    if (!named && item) {
      const having = viewFor(item, views, null);
      if (having) return having;
    }
    const first = named ?? views[0];
    return views.find(v => v.type === type && v.system.id === first.system.id) ?? first ?? null;
  });

  readonly groups = computed<FindingGroup[]>(() => groupFindings(this.findings(), this.index()));

  /** The findings about an item; none until they are in. */
  findingsOf(item: ModelItem | null): C4FindingDto[] {
    return this.groups().find(g => g.item === item && item !== null)?.findings ?? [];
  }

  /**
   * Reads everything: on opening the page, after a change made on it, and to try again what failed.
   * The views are new objects each time, so the diagram is drawn again too.
   */
  async load(): Promise<void> {
    const generation = ++this.generation;
    const project = this.projectName();
    const current = () => generation === this.generation && project === this.projectName();
    for (const state of this.states) {
      if (state() === 'failed') state.set('loading');
    }
    await Promise.all([
      this.read(this.elementService.listElements(project), this.elements, this.elementsState, current),
      this.read(this.relationshipService.listRelationships(project), this.relationships, this.relationshipsState, current),
      this.read(this.diagramService.c4Views(project), this.views, this.viewsState, current),
      this.read(this.diagramService.c4Findings(project), this.findings, this.findingsState, current),
    ]);
  }

  /** Forgets one project's model before another's is read. */
  clear(): void {
    this.generation++;
    this.elements.set([]);
    this.relationships.set([]);
    this.views.set([]);
    this.findings.set([]);
    for (const state of this.states) state.set('loading');
  }

  /** What is on the screen stays while it is read again, and when that fails says so. */
  private async read<T>(reading: Promise<T[]>, into: { set(value: T[]): void },
      state: { set(value: ReadState): void }, current: () => boolean): Promise<void> {
    try {
      const value = await reading;
      if (!current()) return;
      into.set(value ?? []);
      state.set('ready');
    } catch {
      if (current()) state.set('failed');
    }
  }

  /** The address of a place in the page, for a link: all of it, so a tab's own filters go with the tab. */
  params(place: ModelPlace): Params {
    const tab = place.tab ?? this.tab();
    const params: Record<string, string | null> = {
      // Only the diagram goes without saying. The elements are where a model without one opens, and that
      // changes with its first system; the address has to mean the same afterwards.
      tab: tab === 'diagram' && this.defaultTab() === 'diagram' ? null : tab,
      ...(place.view ? { system: systemKey(place.view), view: place.view.type } : this.diagramFor(tab, place.item)),
      item: place.item === undefined ? this.list.param('item') : place.item?.key ?? null,
      at: place.at?.key ?? null,
    };
    return Object.fromEntries(Object.entries(params).filter(([, value]) => value != null));
  }

  /**
   * The diagram an address names when a link doesn't say. An item chosen on another tab forgets a
   * diagram that doesn't show it when another one does, so the Diagram tab opens on that one.
   */
  private diagramFor(tab: ModelTab, item: ModelItem | null | undefined): Record<'system' | 'view', string | null> {
    const forget = tab !== 'diagram' && !!item && !shows(this.view(), item) && !!this.viewOf(item);
    return forget ? { system: null, view: null } : { system: this.list.param('system'), view: this.list.param('view') };
  }

  /** Goes to a place in the page, as following a link to it would. */
  go(place: ModelPlace): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: this.params(place) });
  }

  /** Selects an item where the user is. On the Diagram tab the diagram stays: it is in the URL from here on. */
  select(item: ModelItem | null): void {
    this.arriving = null;
    if (item?.key !== this.selected()?.key) this.go(this.tab() === 'diagram' ? { item, view: this.view() } : { item });
  }

  /** Opens an item's findings, or closes them for null, where the user is: the filters stay. */
  showFindingsOf(item: ModelItem | null): void {
    this.list.set({ item: item?.key ?? null, ...this.diagramFor('findings', item) });
  }

  /**
   * The tab a link in the page leads to, from when it is followed until that tab has taken the focus to
   * the item ({@link focusOnArrival}): the link itself goes away with its own tab.
   */
  arriving: ModelTab | null = null;

  /** For such a link's click. One that opens in a new browser tab or window leaves this page alone. */
  follow(event: MouseEvent, tab: ModelTab): void {
    this.arriving = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ? null : tab;
  }

  /** The view "Show in diagram" opens for an item, or null when none shows it. */
  viewOf(item: ModelItem): C4ViewDto | null {
    return viewFor(item, this.views(), this.view());
  }

  /** An item's own page: an element's or relationship's editor, or the actor's page. */
  editorRoute(item: ModelItem): string[] | null {
    return entityRoute(this.projectName(), item.ref.entityType, item.ref.id, item.ref.entityKey);
  }

  canEdit(item: ModelItem): boolean {
    return item.element ? this.canEditElements() : item.relationship ? this.canEditRelationships()
      : this.permissions.canEdit('Actor');
  }

  /** "Edit element", "Open relationship", "Open actor". */
  editLabel(item: ModelItem): string {
    const what = item.element ? 'element' : item.relationship ? 'relationship' : 'actor';
    return (item.element || item.relationship) && this.canEdit(item) ? `Edit ${what}` : `Open ${what}`;
  }

  newElement(parent: SolutionElementDto | null): void {
    this.open(['elements', 'new'], parent ? { kind: CHILD_KIND[parent.kind], parentId: parent.id } : { kind: 'SYSTEM' });
  }

  newRelationship(from?: SolutionElementDto): void {
    this.open(['relationships', 'new'], from ? { fromType: 'SolutionElement', fromId: from.id } : {});
  }

  /** Opens one of the model's editors so that it comes back to the page as it is. */
  private open(segments: string[], queryParams: Params): void {
    void this.router.navigate(['/projects', this.projectName(), 'model', ...segments],
      { queryParams, state: this.list.linkState() });
  }
}

/** How the URL names a view's system. */
export function systemKey(view: C4ViewDto): string {
  return view.system.entityKey ?? String(view.system.id);
}

/**
 * For a tab's constructor: once the item a link led to is there, which can be after a read or a drawing,
 * brings it into view and gives it the focus.
 */
export function focusOnArrival(tab: ModelTab, selector: string): void {
  const model = inject(ModelWorkspace);
  const host = inject<ElementRef<HTMLElement>>(ElementRef);
  afterEveryRender(() => {
    const target = model.arriving === tab ? host.nativeElement.querySelector<HTMLElement>(selector) : null;
    if (!target) return;
    model.arriving = null;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest' });
  });
}
