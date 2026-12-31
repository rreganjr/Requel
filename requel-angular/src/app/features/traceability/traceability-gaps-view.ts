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
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { EmptyStateComponent } from '../../shared/empty-state';
import { entityRoute } from '../../shared/entity-routes';
import { EntityReferenceDto } from '../../models/entity-reference';
import { TRACE_CHECKED_TYPES, TRACE_GAP_KINDS, TraceGapDto, TraceGapKind } from '../../models/traceability';
import { applicableKinds, gapsParams, traceRoute } from './trace-links';

/**
 * Gaps (#497, #586, reworked in #617): every finding, grouped by the missing link. The kinds shown are
 * in the URL; the buttons pick a type's kinds, and one of them for a type with several. The search is
 * local. An item with two gaps is listed under both.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability-gaps-view',
  standalone: true,
  imports: [RouterLink, IconField, InputIcon, InputText, EmptyStateComponent],
  template: `
    <section aria-labelledby="trace-gaps-title">
      <div class="head rq-wrap rq-between rq-gap-3">
        <div>
          <h2 id="trace-gaps-title" class="rq-heading">Gaps to review</h2>
          <p class="intro rq-quiet" role="status" data-testid="trace-gaps-count">{{ countText() }}</p>
        </div>
        @if (gaps().length) {
          <p-iconfield class="search">
            <p-inputicon styleClass="pi pi-search" />
            <input pInputText type="search" placeholder="Find a gap" aria-label="Find a gap by name or key"
                   [value]="search()" (input)="search.set($any($event.target).value)" data-testid="trace-gap-search" />
          </p-iconfield>
        }
      </div>

      @if (!gaps().length) {
        <app-empty-state icon="pi-check-circle" testid="trace-no-gaps"
                         [title]="checked() === 0 ? 'Nothing to check yet' : 'No gaps'"
                         [message]="checked() === 0 ? 'Add goals, stories and use cases, then link them.'
                                                    : 'Every checked item has the links it needs.'" />
      } @else {
        <nav class="chips rq-wrap" aria-label="Filter gaps by item type">
          <a class="rq-filter-chip" [routerLink]="route()" [queryParams]="paramsFor([])" [replaceUrl]="true"
             [attr.aria-current]="kinds().length ? null : 'true'" data-testid="trace-type-all">
            All gaps <span class="rq-count">{{ gaps().length }}</span>
          </a>
          @for (t of typeChips(); track t.entityType) {
            <a class="rq-filter-chip" [routerLink]="route()" [queryParams]="paramsFor(t.kinds)" [replaceUrl]="true"
               [attr.aria-current]="activeType()?.entityType === t.entityType ? 'true' : null"
               [attr.data-testid]="'trace-type-' + t.entityType">
              {{ t.label }} <span class="rq-count">{{ t.count }}</span>
            </a>
          }
        </nav>
        @if (kindChips().length) {
          <nav class="chips kinds rq-wrap" [attr.aria-label]="'Filter ' + activeType()!.label.toLowerCase() + ' by missing link'">
            @for (k of kindChips(); track k.label) {
              <a class="rq-filter-chip" [routerLink]="route()" [queryParams]="paramsFor(k.kinds)" [replaceUrl]="true"
                 [attr.aria-current]="k.active ? 'true' : null" [attr.data-testid]="k.testid">
                {{ k.label }} <span class="rq-count">{{ k.count }}</span>
              </a>
            }
          </nav>
        }

        @for (group of groups(); track group.kind) {
          <section class="rq-panel group" [attr.aria-labelledby]="'gap-' + group.kind"
                   [attr.data-testid]="'trace-gap-' + group.kind">
            <h3 class="group-title" [id]="'gap-' + group.kind">
              <button type="button" class="rq-row rq-gap-3 rq-focus-inset" [attr.aria-expanded]="!closed().has(group.kind)"
                      [attr.aria-controls]="'gap-list-' + group.kind" (click)="toggle(group.kind)">
                <span class="group-icon" aria-hidden="true"><i [class]="group.icon"></i></span>
                <span class="rq-subheading">{{ group.label }}</span>
                <span class="rq-count">{{ group.gaps.length }}</span>
                <i class="pi group-chevron" [class.pi-chevron-up]="!closed().has(group.kind)"
                   [class.pi-chevron-down]="closed().has(group.kind)" aria-hidden="true"></i>
              </button>
            </h3>
            <div class="group-body" [id]="'gap-list-' + group.kind" [hidden]="closed().has(group.kind)">
              <p class="help rq-quiet">{{ group.help }}</p>
              <ul class="rq-plain-list">
                @for (gap of group.gaps; track gap.entity.entityType + gap.entity.id) {
                  <li class="rq-row-wrap rq-between" data-testid="trace-gap-item">
                    <span class="item">
                      <span class="item-name rq-item-name">{{ gap.entity.name }}</span>
                      @if (gap.entity.entityKey) {
                        <code class="rq-key" data-testid="trace-gap-key">{{ gap.entity.entityKey }}</code>
                      }
                    </span>
                    @if (linkFor(gap.entity); as link) {
                      <a class="rq-action-link" [routerLink]="link" data-testid="trace-gap-link"
                         [attr.aria-label]="'Open ' + group.singular + ': ' + gap.entity.name">
                        Open {{ group.singular }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
                      </a>
                    }
                  </li>
                }
              </ul>
            </div>
          </section>
        } @empty {
          <app-empty-state icon="pi-filter-slash" title="No gaps match" testid="trace-no-filtered-gaps"
                           [message]="search().trim() ? 'No gap matches that name or key here.' : 'There are no gaps of this kind.'"
                           [showAction]="true" actionLabel="Show all gaps" actionIcon="pi pi-times" (action)="reset()" />
        }
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .head { align-items: flex-start;
      margin-bottom: var(--rq-space-4); }
    .intro { margin: var(--rq-space-1) 0 0; }
    .search { flex: 0 1 16rem; }
    .search input { width: 100%; }
    .chips { margin-bottom: var(--rq-space-3); }
    .kinds .rq-filter-chip { min-height: var(--rq-target-min); font-size: var(--rq-font-size-sm); }
    .group { margin-bottom: var(--rq-space-4); }
    .group-title { margin: 0; }
    .group-title button { width: 100%; border: 0;
      padding: var(--rq-space-2) var(--rq-space-4); background: var(--rq-tint-bg); color: inherit; font: inherit;
      text-align: left; cursor: pointer; }
    .group-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 2.25rem;
      height: 2.25rem; border-radius: var(--rq-radius-md); background: var(--rq-tag-warning-bg);
      color: var(--rq-tag-warning-fg); }
    .group-chevron { margin-left: auto; font-size: var(--rq-icon-sm); }
    .group-body { padding: var(--rq-space-3) var(--rq-space-4) var(--rq-space-2); }
    .help { margin: 0 0 var(--rq-space-3); }
    li { gap: var(--rq-space-1) var(--rq-space-3); padding: var(--rq-space-2) 0; border-top: 1px solid var(--rq-card-border); }
    .item { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
    .item-name { display: block; }
  `],
})
export class TraceabilityGapsViewComponent {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projectName = input.required<string>();
  readonly gaps = input.required<readonly TraceGapDto[]>();
  /** The kinds to show, in kind order; none shows every kind. */
  readonly kinds = input.required<readonly TraceGapKind[]>();
  readonly modeled = input(false);
  /** How many items the checks looked at, or null when that isn't known. */
  readonly checked = input<number | null>(null);
  /** Take the focus when first shown: the link that led here is gone from the page. */
  readonly takeFocus = input(false);
  readonly focused = output<void>();

  readonly search = signal('');
  /** The groups folded away; a new filter opens them all again. */
  readonly closed = linkedSignal<string, ReadonlySet<TraceGapKind>>(
    { source: () => this.kinds().join(), computation: () => new Set() });

  readonly route = computed(() => traceRoute(this.projectName()));
  private readonly ofKinds = computed(() => this.kinds().length
    ? this.gaps().filter(g => this.kinds().includes(g.kind)) : this.gaps());
  private readonly shown = computed(() => {
    const text = this.search().trim().toLowerCase();
    return text ? this.ofKinds().filter(g => g.entity.name.toLowerCase().includes(text)
      || !!g.entity.entityKey?.toLowerCase().includes(text)) : this.ofKinds();
  });
  readonly countText = computed(() => {
    const [shown, all] = [this.shown().length, this.gaps().length];
    return shown === all ? `${all} ${all === 1 ? 'finding' : 'findings'}` : `Showing ${shown} of ${all} findings`;
  });

  /** The gaps by missing link, in the server's kind order; kinds without any are left out. */
  readonly groups = computed(() => TRACE_GAP_KINDS
    .map(k => {
      const type = TRACE_CHECKED_TYPES.find(t => t.kinds.includes(k.kind))!;
      return { ...k, icon: type.icon, singular: type.singular, gaps: this.shown().filter(g => g.kind === k.kind) };
    })
    .filter(g => g.gaps.length > 0));

  /** The one type all the chosen kinds belong to; an older link can name kinds of several. */
  readonly activeType = computed(() => this.kinds().length
    ? TRACE_CHECKED_TYPES.find(t => this.kinds().every(k => t.kinds.includes(k))) : undefined);
  readonly typeChips = computed(() => TRACE_CHECKED_TYPES
    .map(t => ({ ...t, kinds: applicableKinds(t, this.modeled()), count: this.count(t.kinds) }))
    .filter(t => t.count > 0 || t.entityType === this.activeType()?.entityType));
  /** The chosen type's kinds, when it has gaps of more than one. */
  readonly kindChips = computed(() => {
    const type = this.activeType();
    const found = TRACE_GAP_KINDS.filter(k => type?.kinds.includes(k.kind) && this.count([k.kind]) > 0);
    if (!type || found.length < 2) return [];
    const only = this.kinds().length === 1 ? this.kinds()[0] : null;
    return [
      { label: 'Any missing link', kinds: applicableKinds(type, this.modeled()), count: this.count(type.kinds),
        active: !only, testid: 'trace-kind-any' },
      ...found.map(k => ({ label: k.missing, kinds: [k.kind], count: this.count([k.kind]), active: only === k.kind,
        testid: 'trace-kind-' + k.kind })),
    ];
  });

  constructor() {
    afterNextRender(() => {
      if (!this.takeFocus()) return;
      this.host.nativeElement.querySelector<HTMLElement>('.group-title button')?.focus();
      this.focused.emit();
    });
  }

  private count(kinds: readonly TraceGapKind[]): number {
    return this.gaps().filter(g => kinds.includes(g.kind)).length;
  }

  paramsFor(kinds: readonly TraceGapKind[]) {
    return gapsParams(kinds);
  }

  toggle(kind: TraceGapKind): void {
    this.closed.update(closed => {
      const next = new Set(closed);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  }

  reset(): void {
    this.search.set('');
    void this.router.navigate(this.route(), { queryParams: gapsParams(), replaceUrl: true });
  }

  linkFor(ref: EntityReferenceDto): string[] | null {
    return entityRoute(this.projectName(), ref.entityType, ref.id ?? null, ref.entityKey);
  }
}
