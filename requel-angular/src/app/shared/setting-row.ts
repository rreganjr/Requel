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
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';

/** How the last change of a setting went. */
export type SettingState = 'saving' | 'saved' | 'failed';

/**
 * #638: one setting that is applied as soon as its switch is flipped: its name, what it does, On or
 * Off in words, and how the change went. The host sends the change and gives back `on` and `state`;
 * after a refusal it puts `on` back and gives the `error`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-setting-row',
  standalone: true,
  imports: [FormsModule, ToggleSwitchModule],
  template: `
    <div class="text">
      <label class="name" [for]="inputId()">{{ label() }}</label>
      @if (description()) { <p class="description" [id]="inputId() + '-description'">{{ description() }}</p> }
      @if (state() === 'failed' && error()) {
        <p class="rq-field-error" role="alert" [attr.data-testid]="testid() + '-error'">{{ error() }}</p>
      }
    </div>
    <!-- Read-only, the switch ignores a click but its checkbox would still take it. -->
    <div class="control" (click)="holdWhileSaving($event)">
      <span class="feedback" role="status" [attr.data-testid]="testid() + '-state'">{{ feedback() }}</span>
      <span class="value" aria-hidden="true">{{ on() ? 'On' : 'Off' }}</span>
      <!-- Read-only rather than disabled while it saves, so the keyboard focus stays on it. -->
      <p-toggleswitch [inputId]="inputId()" [ngModel]="on()" [disabled]="disabled()" [readonly]="state() === 'saving'"
                      (ngModelChange)="toggled.emit($event)" [attr.data-testid]="testid()" />
    </div>
  `,
  styles: [`
    :host { display: flex; align-items: center; justify-content: space-between; gap: var(--rq-space-4);
      min-height: 4rem; padding: var(--rq-space-3) var(--rq-space-4); }
    .text { min-width: 0; overflow-wrap: anywhere; }
    .name { font-weight: var(--rq-font-weight-bold); }
    .description { margin: 2px 0 0; color: var(--p-text-secondary-color); }
    .control { display: flex; flex: none; align-items: center; gap: var(--rq-space-3); }
    .value { min-width: 1.75rem; text-align: right; color: var(--p-text-secondary-color);
      font-weight: var(--rq-font-weight-semibold); }
    .feedback { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    @media (max-width: 30rem) {
      .control { flex-wrap: wrap; justify-content: flex-end; max-width: 6.5rem; }
      .feedback:not(:empty) { flex-basis: 100%; text-align: right; }
    }
  `],
})
export class SettingRowComponent {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly description = input<string | null | undefined>(null);
  readonly on = input.required<boolean>();
  readonly disabled = input(false);
  readonly state = input<SettingState | null>(null);
  readonly error = input<string | null>(null);
  readonly testid = input('setting');
  readonly toggled = output<boolean>();

  holdWhileSaving(click: Event): void {
    if (this.state() === 'saving') click.preventDefault();
  }

  readonly feedback = computed(() => {
    switch (this.state()) {
      case 'saving': return 'Saving…';
      case 'saved': return 'Saved';
      default: return '';
    }
  });
}
