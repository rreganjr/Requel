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
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DraftItem, draftItemName, draftItemType } from '../../../models/domain-draft';
import { AppChipComponent } from '../../../shared/app-chip';
import { AppTagComponent } from '../../../shared/app-tag';
import { DomainDraftStore } from './domain-draft-store';

/** #646: an item of a draft in a list: its name, which opens it, its type and what is wrong with it. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-draft-item-row',
  standalone: true,
  imports: [ButtonModule, AppChipComponent, AppTagComponent],
  template: `
    <i class="icon" [class]="type().icon" aria-hidden="true"></i>
    <div class="text">
      <button type="button" class="rq-item-link name" [attr.data-testid]="'draft-item-' + item().id" (click)="edit.emit()">{{ name() }}</button>
      @if (item().tags.includes('constraint')) { <app-chip label="constraint" tone="warning" /> }
      @if (item().text) { <p class="description">{{ item().text }}</p> }
      @for (problem of problems(); track problem) { <p class="rq-field-error">{{ problem }}</p> }
    </div>
    <app-tag tone="neutral" [label]="type().label" />
    <p-button icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true" [ariaLabel]="removeLabel() + ' ' + name()"
              [attr.data-testid]="'draft-item-remove-' + item().id" (onClick)="remove.emit()" />
  `,
  styles: [`
    :host { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: var(--rq-space-1) var(--rq-space-3);
      padding: var(--rq-space-2) 0; }
    .icon { color: var(--p-primary-color); }
    .text { min-width: 0; overflow-wrap: anywhere; }
    app-chip { margin-left: var(--rq-space-2); }
    .name { padding: 0; border: 0; background: none; font: inherit; font-weight: var(--rq-font-weight-bold); text-align: left; cursor: pointer; }
    .description { margin: 0; color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm);
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    @media (max-width: 40rem) {
      :host { grid-template-columns: auto minmax(0, 1fr) auto; }
      app-tag { grid-column: 2; grid-row: 2; justify-self: start; }
    }
  `],
})
export class DomainDraftItemRowComponent {
  private readonly store = inject(DomainDraftStore);
  readonly item = input.required<DraftItem>();
  /** What the button at the end does, such as "Delete". */
  readonly removeLabel = input.required<string>();
  readonly edit = output<void>();
  readonly remove = output<void>();

  readonly type = computed(() => draftItemType(this.item().type));
  readonly name = computed(() => draftItemName(this.store.content()!, this.item()));
  readonly problems = computed(() => this.store.problems().filter(p => p.itemId === this.item().id).map(p => p.message));
}
