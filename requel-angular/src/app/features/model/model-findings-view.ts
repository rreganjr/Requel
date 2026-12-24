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
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { C4FindingDto } from '../../models/diagram';
import { AppTagComponent } from '../../shared/app-tag';
import { EmptyStateComponent } from '../../shared/empty-state';
import { entityRoute } from '../../shared/entity-routes';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { RqTone } from '../../shared/severity';
import {
  FINDING_SEVERITIES, FindingGroup, FindingSeverity, ModelItem, countFindings, describeItem, severityOf, whyNotDrawn,
} from './model-items';
import { ModelWorkspace, focusOnArrival } from './model-workspace';

const TONES: Readonly<Record<FindingSeverity, RqTone>> = { ERROR: 'warning', WARNING: 'info', INFO: 'neutral' };
const ICONS: Readonly<Record<FindingSeverity, string>> = {
  ERROR: 'pi pi-exclamation-circle', WARNING: 'pi pi-exclamation-triangle', INFO: 'pi pi-info-circle',
};
const NO_ITEM = 'Other';

/**
 * #621: what Structurizr found to fix in the model (#585), grouped by the item it is about. The open
 * group is the page's selected item, so a link from the diagram or an element opens the right one. The
 * findings are advice; nothing waits on them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-findings-view',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, IconField, InputIcon, InputText, SelectModule, AppTagComponent,
    EmptyStateComponent, ErrorStateComponent, LoadingStateComponent],
  template: `
    <section aria-labelledby="model-findings-title" data-testid="c4-findings">
      <div class="head">
        <div>
          <h2 id="model-findings-title" class="rq-heading">Model findings</h2>
          @if (model.findingsState() === 'ready') {
            <p class="muted intro" role="status" data-testid="model-findings-count">{{ summary() }}</p>
          }
        </div>
        @if (model.groups().length) {
          <p-iconfield class="search">
            <p-inputicon styleClass="pi pi-search" />
            <input pInputText type="search" placeholder="Find an item or a finding" aria-label="Find an item or a finding"
                   autocomplete="off" [value]="model.list.query()" (input)="model.list.setQuery($any($event.target).value)"
                   data-testid="model-findings-search" />
          </p-iconfield>
        }
      </div>

      @if (model.findingsState() === 'failed') {
        <app-error-state message="Failed to load the findings." detail="The other tabs still work." testid="c4-findings-error"
                         (retry)="model.load()" />
      } @else if (model.findingsState() === 'loading') {
        <app-loading-state label="Loading the findings…" testid="c4-findings-loading" [lines]="5" />
      } @else if (!model.groups().length) {
        <div class="rq-panel">
          <app-empty-state icon="pi-check-circle" title="Nothing to fix" testid="c4-findings-none"
                           message="Every element and relationship has what a C4 diagram needs." />
        </div>
      } @else {
        <div class="filters">
          <p-button [label]="'All findings · ' + model.findings().length" [severity]="filtered() ? 'secondary' : 'primary'" [outlined]="true"
                    (onClick)="clear()" data-testid="model-findings-all" />
          <p-select [options]="severities()" optionLabel="label" optionValue="value" [ngModel]="severity()"
                    (ngModelChange)="model.list.set({ severity: $event })" ariaLabel="Severity" data-testid="model-findings-severity" />
          <p-select [options]="types()" optionLabel="label" optionValue="value" [ngModel]="type()"
                    (ngModelChange)="model.list.set({ type: $event })" ariaLabel="Item type" data-testid="model-findings-type" />
        </div>
        @if (groups().length) {
          <ul class="rq-panel groups">
            @for (group of groups(); track group.id) {
              <li data-testid="c4-finding-group" [attr.data-item]="group.item?.key">
                @if (group.item; as item) {
                  <h3 class="group-title">
                    <button type="button" class="group-toggle" [class.is-open]="isOpen(group)" [attr.aria-expanded]="isOpen(group)"
                            [attr.aria-controls]="'model-findings-' + $index" (click)="toggle(group)" [attr.data-arrival]="isOpen(group) ? '' : null" data-testid="c4-finding-toggle">
                      <span class="rq-icon-tile" aria-hidden="true"><i [class]="item.icon"></i></span>
                      <span class="group-text">
                        <span class="group-name">{{ item.ref.name }}</span>
                        <span class="muted group-kind">{{ describe(item) }}</span>
                      </span>
                      <app-tag [tone]="tone(group)" [label]="count(group)" />
                      <i [class]="'pi ' + (isOpen(group) ? 'pi-chevron-up' : 'pi-chevron-down')" aria-hidden="true"></i>
                    </button>
                  </h3>
                } @else {
                  <div class="group-toggle is-plain">
                    <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-info-circle"></i></span>
                    <span class="group-text"><h3 class="group-title group-name">{{ group.name }}</h3></span>
                    <app-tag [tone]="tone(group)" [label]="count(group)" />
                  </div>
                }
                @if (isOpen(group)) {
                  <div class="group-body" [id]="'model-findings-' + $index">
                    <ul class="messages">
                      @for (f of group.findings; track $index) {
                        <li data-testid="c4-finding">
                          <i [class]="icon(f)" aria-hidden="true"></i>
                          <span><span class="rq-visually-hidden">{{ severityLabel(f) }}: </span>{{ f.message }}</span>
                        </li>
                      }
                    </ul>
                    @if (group.item; as item) {
                      <div class="group-actions">
                        @if (model.viewOf(item); as view) {
                          <a class="p-button p-component p-button-outlined p-button-secondary" [routerLink]="[]"
                             [queryParams]="model.params({ tab: 'diagram', item, view })" (click)="model.follow($event, 'diagram')"
                             data-testid="model-show-in-diagram">
                            <i class="pi pi-eye" aria-hidden="true"></i> Show in diagram</a>
                        }
                        <a class="p-button p-component" [routerLink]="model.editorRoute(item)" [state]="model.list.linkState()"
                           data-testid="c4-finding-edit">
                          <i [class]="'pi ' + (model.canEdit(item) ? 'pi-pencil' : 'pi-arrow-right')" aria-hidden="true"></i>
                          {{ model.editLabel(item) }}</a>
                      </div>
                      @if (model.viewsState() === 'ready' && !model.viewOf(item)) {
                        <p class="muted not-drawn">{{ notDrawn(item) }}</p>
                      }
                    } @else if (routeOf(group); as route) {
                      <a class="p-button p-component p-button-outlined p-button-secondary" [routerLink]="route"
                         [state]="model.list.linkState()" data-testid="c4-finding-edit">
                        <i class="pi pi-arrow-right" aria-hidden="true"></i> Open item</a>
                    }
                  </div>
                }
              </li>
            }
          </ul>
        } @else {
          <div class="rq-panel">
            <app-empty-state icon="pi-filter-slash" title="No findings match" testid="c4-findings-no-match"
                             message="Try another name, severity or item type." [showAction]="true"
                             actionLabel="Show all findings" actionIcon="pi pi-times" (action)="clear()" />
          </div>
        }
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--rq-space-3); margin-bottom: var(--rq-space-4); }
    .intro { margin: var(--rq-space-1) 0 0; }
    .search { flex: 0 1 22rem; min-width: 14rem; }
    .search input { width: 100%; }
    .filters { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-bottom: var(--rq-space-3); }
    .groups { margin: 0; padding: 0; list-style: none; }
    .groups > li + li { border-top: 1px solid var(--rq-card-border); }
    .group-title { margin: 0; font: inherit; }
    .group-toggle { display: flex; align-items: center; gap: var(--rq-space-3); width: 100%; box-sizing: border-box;
      padding: var(--rq-space-3) var(--rq-space-4); border: 0; background: none; color: inherit; font: inherit; text-align: left; }
    button.group-toggle { cursor: pointer; }
    button.group-toggle:hover, .group-toggle.is-open { background: var(--rq-tint-bg); }
    .group-toggle:focus-visible { outline-offset: -2px; }
    .group-toggle > .pi { font-size: 0.8rem; color: var(--p-text-secondary-color); }
    .group-text { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .group-name { font-weight: var(--rq-font-weight-bold); }
    .group-kind { font-size: var(--rq-font-size-sm); }
    .group-body { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-3);
      padding: var(--rq-space-3) var(--rq-space-4) var(--rq-space-4) calc(var(--rq-space-4) + 2.35rem + var(--rq-space-3)); }
    .messages { display: flex; flex-direction: column; gap: var(--rq-space-2); flex: 1 1 16rem; min-width: 0; margin: 0; padding: 0; list-style: none; }
    .messages li { display: flex; align-items: baseline; gap: var(--rq-space-2); overflow-wrap: anywhere; }
    .messages .pi { color: var(--rq-tag-warning-fg); }
    .group-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .not-drawn { flex: 1 1 100%; margin: 0; font-size: var(--rq-font-size-sm); }
    .muted { color: var(--p-text-secondary-color); }
    @media (max-width: 40rem) { .group-body { padding-left: var(--rq-space-4); } }
  `],
})
export class ModelFindingsViewComponent {
  protected readonly model = inject(ModelWorkspace);

  readonly severity = computed(() => FINDING_SEVERITIES.find(s => s.value === this.model.list.param('severity'))?.value ?? null);
  readonly type = computed(() => this.types().find(t => t.value === this.model.list.param('type'))?.value ?? null);
  readonly filtered = computed(() => !!this.severity() || !!this.type() || !!this.model.list.query().trim());

  readonly severities = computed(() => [{ value: null, label: 'Any severity' },
    ...FINDING_SEVERITIES.filter(s => this.model.findings().some(f => severityOf(f) === s.value))
      .map(s => ({ value: s.value, label: s.many[0].toUpperCase() + s.many.slice(1) }))]);
  readonly types = computed<{ value: string | null; label: string }[]>(() => [{ value: null, label: 'Any item type' },
    ...[...new Set(this.model.groups().map(typeOf))].map(type => ({ value: type, label: type }))]);

  /** The groups the filters leave, each with the findings they leave. A match on the item keeps them all. */
  readonly groups = computed<FindingGroup[]>(() => {
    const text = this.model.list.query().trim().toLowerCase();
    const [severity, type] = [this.severity(), this.type()];
    return this.model.groups().filter(g => !type || typeOf(g) === type).map(g => {
      const named = !text || g.name.toLowerCase().includes(text) || !!g.item?.key.toLowerCase().includes(text);
      return { ...g, findings: g.findings.filter(f => (!severity || severityOf(f) === severity)
        && (named || f.message.toLowerCase().includes(text))) };
    }).filter(g => g.findings.length);
  });

  readonly summary = computed(() => {
    const [all, groups] = [this.model.findings(), this.groups()];
    const shown = groups.reduce((sum, g) => sum + g.findings.length, 0);
    const items = groups.length;
    const across = `across ${items} ${items === 1 ? 'item' : 'items'}`;
    return !all.length ? 'Nothing to fix' : this.filtered() ? `${shown} of ${all.length} findings ${across}`
      : `${countFindings(all)} ${across}`;
  });

  constructor() {
    focusOnArrival('findings', '[data-arrival]');
  }

  protected readonly describe = describeItem;
  protected readonly notDrawn = whyNotDrawn;

  /** The page of an item the model's lists don't have: they are still loading, or failed to. */
  routeOf(group: FindingGroup): string[] | null {
    const s = group.findings[0]?.subject;
    return s ? entityRoute(this.model.projectName(), s.entityType, s.id, s.entityKey) : null;
  }

  /** Findings about nothing in the lists can't be selected, so they always show. */
  isOpen(group: FindingGroup): boolean {
    return !group.item || group.item.key === this.model.selected()?.key;
  }

  /** Opening a group selects its item, so it is still selected on the other tabs. The filters stay. */
  toggle(group: FindingGroup): void {
    const item: ModelItem | null = this.isOpen(group) ? null : group.item;
    this.model.showFindingsOf(item);
  }

  clear(): void {
    this.model.list.set({ q: null, severity: null, type: null });
  }

  count(group: FindingGroup): string {
    return countFindings(group.findings);
  }

  tone(group: FindingGroup): RqTone {
    return TONES[FINDING_SEVERITIES.find(s => group.findings.some(f => severityOf(f) === s.value))?.value ?? 'INFO'];
  }

  icon(f: C4FindingDto): string {
    return ICONS[severityOf(f)];
  }

  severityLabel(f: C4FindingDto): string {
    const one = FINDING_SEVERITIES.find(s => s.value === severityOf(f))!.one;
    return one[0].toUpperCase() + one.slice(1);
  }
}

/** What the item type filter goes by: an element's kind, "Actor" or "Relationship". */
function typeOf(group: FindingGroup): string {
  return group.item?.kind.split(' · ')[0] ?? NO_ITEM;
}
