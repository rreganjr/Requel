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
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { DRAFT_ITEM_TYPES, DraftItem, DraftOption, answersAdding, draftItemName, draftItemType } from '../../../models/domain-draft';
import { DomainDraftStore } from './domain-draft-store';

/**
 * #646: chooses items the domain has for an answer to add. A use case or story brings its scenarios along,
 * since one left behind would stay a starter item; they can be unticked.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-item-picker',
  standalone: true,
  imports: [FormsModule, DialogModule, ButtonModule, InputText],
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancelled.emit()" [modal]="true" [focusOnShow]="true" appendTo="body"
              header="Choose from domain" closeAriaLabel="Close" [style]="{ width: '40rem' }" [breakpoints]="{ '640px': '96vw' }">
      <div class="picker" data-testid="draft-picker">
        <p>A starter item you choose is no longer given to every project. It's added when this answer is selected.</p>
        <input pInputText type="search" placeholder="Filter items" aria-label="Filter items" [ngModel]="filter()"
               (ngModelChange)="filter.set($event)" data-testid="draft-picker-filter" />
        @if (rows().length > 0) {
          <ul aria-label="Items in the domain">
            @for (row of rows(); track row.item.id) {
              <li><label>
                <input type="checkbox" [checked]="chosen().has(row.item.id)" (change)="toggle(row.item)" [attr.data-testid]="'draft-pick-' + row.item.id" />
                <span class="name">{{ row.name }}</span>
                <span class="about">{{ row.type }}, {{ row.place }}</span>
              </label></li>
            }
          </ul>
        } @else { <p role="status">{{ filter().trim() ? 'No items match the filter.' : 'This answer already adds every item the domain has.' }}</p> }
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" (onClick)="cancelled.emit()" />
        <p-button [label]="chosen().size > 0 ? 'Add ' + chosen().size + (chosen().size === 1 ? ' item' : ' items') : 'Add items'" icon="pi pi-check"
                  [disabled]="chosen().size === 0" data-testid="draft-picker-add" (onClick)="picked.emit([...chosen()])" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .picker { display: grid; gap: var(--rq-space-3); grid-template-columns: minmax(0, 1fr); }
    p { margin: 0; color: var(--p-text-secondary-color); }
    ul { max-height: 24rem; overflow-y: auto; margin: 0; padding: 0; list-style: none; border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md); }
    li + li { border-top: 1px solid var(--rq-card-border); }
    label { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--rq-space-1) var(--rq-space-3);
      min-height: 2.75rem; padding: var(--rq-space-2) var(--rq-space-3); overflow-wrap: anywhere; cursor: pointer; }
    label:hover { background: var(--rq-tint-bg); }
    label input { width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--p-primary-color); }
    .name { font-weight: var(--rq-font-weight-semibold); }
    .about { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    @media (max-width: 40rem) { .about { grid-column: 2; } }
  `],
})
export class DomainItemPickerComponent {
  private readonly content = inject(DomainDraftStore).content;
  readonly option = input.required<DraftOption>();
  readonly picked = output<string[]>();
  readonly cancelled = output<void>();

  readonly filter = signal('');
  readonly chosen = signal<ReadonlySet<string>>(new Set());

  readonly rows = computed(() => {
    const content = this.content()!;
    const text = this.filter().trim().toLowerCase();
    const order = DRAFT_ITEM_TYPES.map(t => t.type);
    return content.items.filter(item => !this.option().adds.includes(item.id)).map(item => {
      const answers = answersAdding(content, item.id).length;
      return { item, name: draftItemName(content, item), type: draftItemType(item.type).label,
        place: answers === 0 ? 'starter item' : answers === 1 ? 'in another answer' : `in ${answers} other answers` };
    }).filter(row => row.name.toLowerCase().includes(text) || row.type.toLowerCase().includes(text))
      .sort((a, b) => order.indexOf(a.item.type) - order.indexOf(b.item.type) || a.name.localeCompare(b.name));
  });

  toggle(item: DraftItem): void {
    const chosen = new Set(this.chosen());
    if (!chosen.delete(item.id)) {
      chosen.add(item.id);
      const content = this.content()!;
      item.scenarios.filter(id => !this.option().adds.includes(id) && answersAdding(content, id).length === 0).forEach(id => chosen.add(id));
    }
    this.chosen.set(chosen);
  }
}
