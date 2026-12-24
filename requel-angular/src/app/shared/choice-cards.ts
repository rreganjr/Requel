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
import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** One card of {@link ChoiceCardsComponent}. */
export interface ChoiceCard {
  value: string;
  label: string;
  hint: string;
  icon: string;
  disabled?: boolean;
  testid?: string;
}

let nextGroupId = 0;

/**
 * #619: a choice of one, as cards: an icon, a name and a line about each. Native radio buttons, so
 * the arrow keys, the group's name and the checked state are the browser's.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-choice-cards',
  standalone: true,
  template: `
    <fieldset class="rq-fieldset choice-cards" [class.across]="across()">
      <legend class="rq-visually-hidden">{{ legend() }}</legend>
      @for (o of options(); track o.value) {
        <label class="choice" [class.checked]="value() === o.value" [class.disabled]="o.disabled">
          <i class="choice-icon" [class]="o.icon" aria-hidden="true"></i>
          <span class="choice-text">
            <span class="choice-label">{{ o.label }}</span>
            <span class="choice-hint" [id]="group + '-' + o.value">{{ o.hint }}</span>
          </span>
          <input type="radio" [name]="group" [value]="o.value" [checked]="value() === o.value"
                 [disabled]="o.disabled ?? false" [attr.aria-describedby]="group + '-' + o.value"
                 [attr.data-testid]="o.testid ?? null" (change)="value.set(o.value)" />
        </label>
      }
    </fieldset>
  `,
  styles: [`
    :host { display: block; }
    .choice-cards { display: grid; gap: var(--rq-space-2); }
    .choice-cards.across { grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); }
    .choice { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-lg); background: var(--rq-card-bg);
      cursor: pointer; }
    .choice:hover { background: var(--rq-tint-bg); }
    .choice.checked { background: var(--rq-tint-bg); border-color: var(--p-primary-color); }
    .choice.disabled { cursor: default; color: var(--rq-text-muted-color); background: none; }
    .choice:focus-within { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color);
      outline-offset: var(--rq-focus-ring-offset); }
    .choice-icon { flex: none; font-size: 1.25rem; color: var(--p-text-secondary-color); }
    .checked .choice-icon { color: var(--p-primary-color); }
    .choice-text { flex: 1 1 auto; min-width: 0; }
    .choice-label, .choice-hint { display: block; }
    .choice-label { font-weight: var(--rq-font-weight-bold); }
    .choice-hint { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .choice input { flex: none; width: 1.15rem; height: 1.15rem; margin: 0; accent-color: var(--p-primary-color); }
    .choice input:focus-visible { outline: none; }
  `],
})
export class ChoiceCardsComponent {
  readonly legend = input.required<string>();
  readonly options = input.required<ChoiceCard[]>();
  /** Side by side where there is room, rather than stacked. */
  readonly across = input(false);
  readonly value = model<string | null>(null);
  readonly group = `rq-choice-${++nextGroupId}`;
}
