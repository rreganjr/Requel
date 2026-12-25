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
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from '@angular/core';

/** One tab of {@link IconTabsComponent}. */
export interface IconTab {
  value: string;
  label: string;
  icon?: string;
  /** #644: how many the tab holds, shown after its label. */
  count?: number;
  testid?: string;
}

let nextTabsId = 0;

/**
 * #619: a row of tabs, with an icon or a count each. The page draws the panel and ties it to the selected tab:
 *
 * ```html
 * <app-icon-tabs #tabs label="Source" [tabs]="choices" [(value)]="mode" />
 * <div role="tabpanel" [id]="tabs.panelId" [attr.aria-labelledby]="tabs.tabId(mode())">…</div>
 * ```
 *
 * The arrow keys, Home and End move and select, so the selected tab is always the panel shown.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-icon-tabs',
  standalone: true,
  template: `
    <div class="tabs" role="tablist" [attr.aria-label]="label()">
      @for (t of tabs(); track t.value; let i = $index) {
        <button type="button" role="tab" class="tab" [id]="tabId(t.value)" [attr.aria-controls]="panelId"
                [attr.aria-selected]="value() === t.value" [attr.tabindex]="value() === t.value ? 0 : -1"
                [attr.data-testid]="t.testid ?? null" (click)="value.set(t.value)" (keydown)="onKey($event, i)">
          @if (t.icon) { <i [class]="t.icon" aria-hidden="true"></i> }
          {{ t.label }}
          @if (t.count !== undefined) { <span class="rq-tab-count" [class.selected]="value() === t.value">{{ t.count }}</span> }
        </button>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .tabs { display: flex; flex-wrap: wrap; gap: 0 var(--rq-space-6); border-bottom: 1px solid var(--rq-card-border); }
    .tab { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: 2.75rem; padding: 0 var(--rq-space-1);
      margin-bottom: -1px; border: 0; border-bottom: 3px solid transparent; background: none; font: inherit;
      font-weight: var(--rq-font-weight-semibold); color: var(--p-text-secondary-color); cursor: pointer; }
    .tab:hover { color: var(--p-text-color); }
    .tab[aria-selected='true'] { color: var(--p-primary-color); border-bottom-color: var(--p-primary-color); }
    .rq-tab-count.selected { background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg); }
    .tab:focus-visible { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color); outline-offset: -2px; }
  `],
})
export class IconTabsComponent {
  readonly tabs = input.required<IconTab[]>();
  /** The tab list's accessible name. */
  readonly label = input.required<string>();
  readonly value = model.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly uid = `rq-tabs-${++nextTabsId}`;
  readonly panelId = `${this.uid}-panel`;

  tabId(value: string): string {
    return `${this.uid}-${value}`;
  }

  onKey(event: KeyboardEvent, index: number): void {
    const last = this.tabs().length - 1;
    const to = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last : null;
    if (to === null) return;
    event.preventDefault();
    const target = this.tabs()[to];
    this.value.set(target.value);
    this.host.nativeElement.querySelector<HTMLElement>('#' + this.tabId(target.value))?.focus();
  }
}
