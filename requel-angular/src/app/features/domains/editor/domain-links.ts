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

/** #646: which of the domain's other items one is linked to, as a list of checkboxes. Nothing when there are none to choose. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-links',
  standalone: true,
  template: `
    @if (options().length > 0) {
      <fieldset class="rq-fieldset" [attr.data-testid]="testid()">
        <legend>{{ label() }}</legend>
        <div class="options">
          @for (option of options(); track option.value) {
            <label><input type="checkbox" [checked]="value().includes(option.value)" (change)="toggle(option.value)" /> {{ option.label }}</label>
          }
        </div>
      </fieldset>
    }
  `,
  styles: [`
    :host { display: block; }
    .options { max-height: 10rem; overflow-y: auto; padding: var(--rq-space-1) var(--rq-space-3); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-md); }
    label { display: flex; align-items: center; gap: var(--rq-space-2); min-height: 2rem; overflow-wrap: anywhere; }
    input { flex: none; width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--p-primary-color); }
  `],
})
export class DomainLinksComponent {
  readonly label = input.required<string>();
  readonly options = input.required<{ label: string; value: string }[]>();
  readonly testid = input<string | null>(null);
  readonly value = model.required<string[]>();

  toggle(id: string): void {
    this.value.update(ids => ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]);
  }
}
