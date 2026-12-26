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
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginatorModule } from '@openng/optimus-ui/paginator';
import { SelectModule } from '@openng/optimus-ui/select';
import { QueryStateService } from '../../core/query-state.service';
import { DomainDto } from '../../models/domain';
import { EntitySourceLinkDto } from '../../models/provenance';
import { AppTagComponent } from '../../shared/app-tag';
import { entityRoute, entityTypeLabel } from '../../shared/entity-routes';
import { domainPart } from '../../shared/sources-section';

/** A project item with its links to the source, one for each fragment. */
export interface SourceItem {
  key: string;
  type: string;
  name: string;
  route: string[] | null;
  links: EntitySourceLinkDto[];
}

/**
 * #640: the project items linked to a source, one row each however many of its fragments they are linked to;
 * the fragments are listed beside the item. {@link derived} adds when each was imported and what has changed
 * since, which a citation doesn't record. The item type and the page are in the URL.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-source-items',
  standalone: true,
  imports: [RouterLink, DatePipe, FormsModule, SelectModule, PaginatorModule, AppTagComponent],
  template: `
    @if (items().length === 0) {
      <p class="rq-panel empty" data-testid="source-items-empty">{{ derived()
        ? 'No project items were derived from this source.' : 'No project items cite this source.' }}</p>
    } @else {
      <div class="bar">
        <p>{{ derived() ? 'These items were created from this source.' : 'These items refer to this source for context or evidence.' }}</p>
        @if (types().length > 2) {
          <p-select [options]="types()" optionLabel="label" optionValue="value" [ngModel]="type()" (ngModelChange)="showType($event)"
                    ariaLabel="Item type" data-testid="source-items-type" />
        }
      </div>
      <!-- The roles keep it a table to assistive technology when a narrow page lays the rows out as blocks. -->
      <div class="rq-panel">
        <table role="table" [attr.aria-label]="derived() ? 'Items derived from this source' : 'Items that cite this source'"
               data-testid="source-items">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Project item</th>
              <th role="columnheader" scope="col">{{ derived() ? 'Source section' : 'Cited section' }}</th>
              @if (derived()) {
                <th role="columnheader" scope="col">Imported</th>
                <th role="columnheader" scope="col">Source link status</th>
              }
            </tr>
          </thead>
          @for (item of pageItems(); track item.key) {
            <tbody role="rowgroup" data-testid="source-item">
              @for (link of item.links; track link.id; let first = $first) {
                <tr role="row" [class.first]="first">
                  @if (first) {
                    <th role="rowheader" scope="rowgroup" [attr.rowspan]="item.links.length">
                      @if (item.route; as route) {
                        <a class="rq-item-link" [routerLink]="route" data-testid="source-item-link">{{ item.name }}</a>
                      } @else { <span class="name" data-testid="source-item-name">{{ item.name }}</span> }
                      <span class="type">{{ typeName(item.type) }}</span>
                    </th>
                  }
                  <td role="cell" class="fragment" data-testid="source-item-fragment">{{ fragmentOf(link) }}</td>
                  @if (derived()) {
                    <td role="cell" class="imported"><span class="narrow">Imported </span>{{ (link.ingestedAt | date: 'mediumDate') ?? '—' }}</td>
                    <td role="cell" class="status" [class.none]="!link.editedSinceIngest && !link.notInLatestSource">
                      @if (link.notInLatestSource) {
                        <app-tag tone="warning" label="Not in latest source" data-testid="source-item-absent" />
                      }
                      @if (link.editedSinceIngest) {
                        <app-tag tone="primary" label="Edited after import" data-testid="source-item-edited" />
                      }
                      @if (!link.editedSinceIngest && !link.notInLatestSource) {
                        <span aria-hidden="true">—</span><span class="rq-visually-hidden">No changes</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          }
        </table>
        <div class="foot">
          <span role="status" data-testid="source-items-count">{{ countText() }}</span>
          @if (shown().length > pageSize) {
            <p-paginator [first]="(page() - 1) * pageSize" [rows]="pageSize" [totalRecords]="shown().length"
                         (onPageChange)="showPage(($event.page ?? 0) + 1)" />
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    p { margin: 0; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2) var(--rq-space-4);
      min-height: 2.75rem; margin-bottom: var(--rq-space-3); color: var(--p-text-secondary-color); }
    .bar p-select { min-width: 11rem; }
    .empty { padding: var(--rq-space-6) var(--rq-space-4); color: var(--p-text-secondary-color); }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: var(--rq-space-3) var(--rq-space-4); text-align: left; vertical-align: top; font-weight: var(--rq-font-weight-normal); }
    thead th { background: var(--rq-tint-bg); font-weight: var(--rq-font-weight-semibold); white-space: nowrap; }
    tr.first > * { border-top: 1px solid var(--rq-card-border); }
    tbody tr:not(.first) > * { padding-top: 0; }
    tbody th { width: 42%; overflow-wrap: anywhere; }
    .fragment { overflow-wrap: anywhere; }
    .name { font-weight: var(--rq-font-weight-semibold); }
    .type { display: block; margin-top: 2px; }
    .type, .imported { color: var(--p-text-secondary-color); }
    .imported { white-space: nowrap; }
    .status app-tag { margin-right: var(--rq-space-1); }
    .narrow { display: none; }
    .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2); min-height: 2.75rem;
      padding: 0 var(--rq-space-4); border-top: 1px solid var(--rq-card-border); color: var(--p-text-secondary-color); }
    @container (max-width: 40rem) {
      thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      table, tbody, tr, tbody th, td { display: block; width: auto; }
      tbody { padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
      tbody tr.first > *, tbody tr > *, tbody tr:not(.first) > * { padding: 0; border: 0; }
      tbody th { margin-bottom: var(--rq-space-2); }
      tbody tr:not(.first) { margin-top: var(--rq-space-2); }
      .narrow { display: inline; }
      .status.none { display: none; }
      .status { margin-top: var(--rq-space-1); }
    }
  `],
})
export class SourceItemsComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly queryState = inject(QueryStateService);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly projectName = input.required<string>();
  readonly items = input.required<SourceItem[]>();
  /** The items were derived from the source, rather than citing it. */
  readonly derived = input(false);
  /** The domain the source is, for the wording of its fragments. */
  readonly domain = input<DomainDto | null>(null);

  protected readonly pageSize = 20;
  /** The item types there are, for the filter; blank for all of them. */
  readonly types = computed(() => [{ label: 'All item types', value: '' },
    ...[...new Set(this.items().map(i => i.type))].map(type => ({ label: entityTypeLabel(type), value: type }))
      .sort((a, b) => a.label.localeCompare(b.label))]);
  readonly type = computed(() => this.types().find(t => t.value === this.query().get('type'))?.value ?? '');
  readonly shown = computed(() => this.type() ? this.items().filter(i => i.type === this.type()) : this.items());
  readonly page = computed(() => Math.min(Math.max(1, Math.trunc(Number(this.query().get('page'))) || 1),
    Math.max(1, Math.ceil(this.shown().length / this.pageSize))));
  readonly pageItems = computed(() => this.shown().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize));
  readonly countText = computed(() => {
    const [shown, total] = [this.shown().length, this.items().length];
    const noun = total === 1 ? 'item' : 'items';
    return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
  });

  showType(type: string): void {
    void this.queryState.update(this.route, { type: type || null, page: null });
  }

  showPage(page: number): void {
    void this.queryState.update(this.route, { page: page > 1 ? String(page) : null });
  }

  typeName(type: string): string {
    return entityTypeLabel(type);
  }

  fragmentOf(link: EntitySourceLinkDto): string {
    if (!link.fragment) return 'Whole source';
    const domain = this.domain();
    const part = domain && domainPart(domain, link.fragment);
    return part ? `Version ${part.version}: ${part.option}` : link.fragment;
  }
}

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** The links of one relation by the item they are on, in the order of the source's sections. */
export function sourceItems(projectName: string, links: readonly EntitySourceLinkDto[], relation: 'DERIVED_FROM' | 'CITES'): SourceItem[] {
  const items = new Map<string, SourceItem>();
  const inOrder = links.filter(l => l.relation === relation).sort((a, b) => COLLATOR.compare(a.fragment ?? '', b.fragment ?? ''));
  for (const link of inOrder) {
    const key = `${link.entityType}:${link.entityId}`;
    const item = items.get(key);
    if (item) {
      item.links.push(link);
    } else {
      items.set(key, { key, type: link.entityType, links: [link],
        // Without a name it is gone, and has no page to open.
        name: link.entityName ?? `Deleted ${entityTypeLabel(link.entityType).toLowerCase()}`,
        route: link.entityName === null ? null : entityRoute(projectName, link.entityType, link.entityId, link.entityKey) });
    }
  }
  return [...items.values()];
}
