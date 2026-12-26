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
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, linkedSignal, signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { InputText } from '@openng/optimus-ui/inputtext';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { CorpusScopeDto } from '../../models/corpus';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ENTITY_ICONS, entityRoute } from '../../shared/entity-routes';

/** The items of one type, as the preview shows them. */
interface ScopeGroup {
  type: string;
  label: string;
  icon: string;
  items: EntityReferenceDto[];
  open: boolean;
  /** The items to show: the first few until all are asked for, or every match of a search. */
  shown: EntityReferenceDto[];
}

/** How many items of a type show before "View all". */
const FIRST = 5;

const PLURALS: Readonly<Record<string, string>> = {
  Goal: 'Goals', Story: 'Stories', Actor: 'Actors', UseCase: 'Use cases', Scenario: 'Scenarios', Step: 'Steps',
  GlossaryTerm: 'Glossary terms',
};

let nextId = 0;

/**
 * #639: the items a consistency review would compare, by type, each type opening on its own, with a
 * search. Neither the search nor what is open changes what a run compares.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scope-items',
  standalone: true,
  imports: [RouterLink, InputText, IconField, InputIcon],
  template: `
    @if (searchable()) {
      <div class="search">
        <p-iconfield>
          <p-inputicon styleClass="pi pi-search" />
          <input pInputText type="search" [value]="query()" placeholder="Find an item in this scope"
                 aria-label="Find an item in this scope" data-testid="scope-search"
                 (input)="query.set($any($event.target).value)" />
        </p-iconfield>
      </div>
    }
    <p class="rq-visually-hidden" role="status">{{ matchText() }}</p>
    @for (g of groups(); track g.type) {
      <section [attr.data-testid]="'scope-' + g.type">
        <h3>
          <button type="button" [class.open]="g.open" [attr.aria-expanded]="g.open" [attr.aria-controls]="uid + g.type"
                  [attr.data-testid]="'scope-' + g.type + '-toggle'" (click)="toggle(g)">
            <i class="icon" [class]="g.icon" aria-hidden="true"></i>
            <span class="label">{{ g.label }}</span>
            <span class="rq-tab-count">{{ g.items.length }}</span>
            <i class="pi" [class.pi-chevron-up]="g.open" [class.pi-chevron-down]="!g.open" aria-hidden="true"></i>
          </button>
        </h3>
        <div [id]="uid + g.type" [hidden]="!g.open">
          <ul [attr.aria-label]="g.label">
            @for (item of g.shown; track item.id) {
              <li><a [routerLink]="routeFor(item)">{{ item.name }}</a></li>
            }
          </ul>
          @if (g.shown.length < g.items.length) {
            <button type="button" class="rq-action-link all" [attr.data-testid]="'scope-' + g.type + '-all'"
                    (click)="showAll(g.type)">View all {{ g.items.length }} {{ g.label.toLowerCase() }}</button>
          }
        </div>
      </section>
    } @empty {
      <p class="none" data-testid="scope-no-match">{{ query().trim() ? 'No item in this scope matches.' : 'There are no items yet.' }}</p>
    }
  `,
  styles: [`
    :host { display: block; }
    h3, ul, p { margin: 0; }
    ul { padding: 0; list-style: none; }
    .search { padding: 0 var(--rq-space-4) var(--rq-space-4); }
    .search input { width: 100%; }
    section { border-top: 1px solid var(--rq-card-border); }
    h3 button { display: flex; align-items: center; gap: var(--rq-space-3); width: 100%; min-height: 2.75rem;
      padding: var(--rq-space-2) var(--rq-space-4); border: 0; background: none; font: inherit; text-align: left;
      color: var(--p-text-color); cursor: pointer; }
    h3 button.open, h3 button:hover { background: var(--rq-tint-bg); }
    h3 button:focus-visible { outline-offset: -2px; }
    .icon { flex: none; color: var(--p-primary-color); }
    .label { flex: 1; font-size: var(--rq-text-body-size); font-weight: var(--rq-font-weight-bold); }
    h3 .pi:last-child { flex: none; font-size: 0.8em; color: var(--p-primary-color); }
    section > div { padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-3) calc(var(--rq-space-4) + 1rem + var(--rq-space-3)); }
    li { padding: var(--rq-space-1) 0; overflow-wrap: anywhere; }
    li a { color: var(--p-text-secondary-color); text-decoration: none; }
    li a:hover { text-decoration: underline; color: var(--p-primary-color); }
    .none { padding: var(--rq-space-4); color: var(--p-text-secondary-color); }
  `],
})
export class ScopeItemsComponent {
  readonly projectName = input.required<string>();
  readonly scope = input.required<CorpusScopeDto>();
  readonly searchable = input(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly uid = `rq-scope-${++nextId}-`;
  readonly query = signal('');

  /** The types open: to start with, the first that has more in it than what is being reviewed. */
  private readonly open = linkedSignal<CorpusScopeDto, ReadonlySet<string>>({
    source: this.scope,
    computation: ({ groups }) => {
      const first = groups.find(g => g.items.length > 1) ?? groups[0];
      return new Set(first ? [first.entityType] : []);
    },
  });
  private readonly all = linkedSignal<CorpusScopeDto, ReadonlySet<string>>({ source: this.scope, computation: () => new Set() });
  /** What was closed while searching, which otherwise opens every type with a match. */
  private readonly closed = linkedSignal<string, ReadonlySet<string>>({ source: this.query, computation: () => new Set() });

  readonly groups = computed<ScopeGroup[]>(() => {
    const { set, groups } = this.scope();
    const text = this.query().trim().toLowerCase();
    return groups.map(({ entityType: type, items }) => {
      const matches = text ? items.filter(item => item.name.toLowerCase().includes(text)) : items;
      return {
        type, items: matches, label: labelOf(type, set), icon: ENTITY_ICONS[type],
        open: text ? !this.closed().has(type) : this.open().has(type),
        shown: text || this.all().has(type) || matches.length <= FIRST + 1 ? matches : matches.slice(0, FIRST),
      };
    }).filter(g => g.items.length);
  });

  protected readonly matchText = computed(() => {
    if (!this.query().trim()) return '';
    const count = this.groups().reduce((sum, g) => sum + g.items.length, 0);
    return count === 1 ? '1 item matches' : `${count} items match`;
  });

  toggle(group: ScopeGroup): void {
    if (this.query().trim()) this.closed.update(set => toggled(set, group.type));
    else this.open.update(set => toggled(set, group.type));
  }

  /** Shows the rest, and moves the focus from the button, which goes, to the first of them. */
  showAll(type: string): void {
    this.all.update(set => new Set(set).add(type));
    afterNextRender(() => this.host.nativeElement
      .querySelector<HTMLElement>(`#${this.uid}${type} li:nth-child(${FIRST + 1}) a`)?.focus(), { injector: this.injector });
  }

  routeFor(item: EntityReferenceDto): string[] | null {
    return entityRoute(this.projectName(), item.entityType, item.id, item.entityKey);
  }
}

/** A use case's scope has the use case itself and the one actor, which are named for what they are. */
function labelOf(type: string, set: CorpusScopeDto['set']): string {
  if (set === 'USE_CASE' && type === 'UseCase') return 'Use case';
  if (set === 'USE_CASE' && type === 'Actor') return 'Primary actor';
  return PLURALS[type] ?? type;
}

function toggled(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}
