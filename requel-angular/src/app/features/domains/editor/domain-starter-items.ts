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
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { DRAFT_ITEM_TYPES, DraftItem, draftItemName, removedWith, starterItems, withItem, withoutItem } from '../../../models/domain-draft';
import { DomainDraftItemRowComponent } from './domain-draft-item-row';
import { DomainDraftStore } from './domain-draft-store';
import { DomainItemDialogComponent } from './domain-item-dialog';

/** #646: the items every project gets when the domain is added: the ones no answer adds. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-starter-items',
  standalone: true,
  imports: [FormsModule, ButtonModule, InputText, DomainDraftItemRowComponent, DomainItemDialogComponent],
  template: `
    <section class="rq-panel" aria-labelledby="draft-items-title" data-testid="draft-items">
      <header>
        <div>
          <h2 id="draft-items-title" class="rq-heading">Starter items</h2>
          <p>Every project gets these when it adds the domain.
            @if (withAnswers(); as n) { {{ n === 1 ? 'One more item comes' : n + ' more items come' }} with an answer, under Questions. }</p>
        </div>
        <p-button label="Add item" icon="pi pi-plus" data-testid="draft-item-add" (onClick)="editing.set('new')" />
      </header>
      @if (items().length > 10) {
        <div class="filter"><input pInputText type="search" placeholder="Filter starter items" aria-label="Filter starter items"
                                   [ngModel]="filter()" (ngModelChange)="filter.set($event)" data-testid="draft-items-filter" /></div>
      }
      @if (shown().length > 0) {
        <ul>
          @for (item of shown(); track item.id) {
            <li><app-domain-draft-item-row [item]="item" removeLabel="Delete" (edit)="editing.set(item)" (remove)="remove(item)" /></li>
          }
        </ul>
      } @else {
        <p class="none" role="status">{{ items().length > 0 ? 'No starter items match the filter.' : 'No starter items yet. A domain can also add everything with its answers.' }}</p>
      }
    </section>
    @if (editing(); as item) {
      <app-domain-item-dialog [item]="item === 'new' ? null : item" note="A starter item: every project that adds the domain gets it."
                              (saved)="save($event)" (cancelled)="editing.set(null)" />
    }
  `,
  styles: [`
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2) var(--rq-space-4);
      padding: var(--rq-space-4); }
    header p, .none { margin: 0; color: var(--p-text-secondary-color); }
    .filter { padding: 0 var(--rq-space-4) var(--rq-space-3); }
    .filter input { width: min(100%, 24rem); }
    ul { margin: 0; padding: 0; list-style: none; }
    li { padding: 0 var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .none { padding: 0 var(--rq-space-4) var(--rq-space-4); }
  `],
})
export class DomainStarterItemsComponent {
  private readonly store = inject(DomainDraftStore);
  private readonly confirmation = inject(ConfirmationService);

  readonly filter = signal('');
  readonly editing = signal<DraftItem | 'new' | null>(null);

  readonly items = computed(() => {
    const content = this.store.content()!;
    const order = DRAFT_ITEM_TYPES.map(t => t.type);
    return [...starterItems(content)].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  });
  readonly shown = computed(() => {
    const text = this.filter().trim().toLowerCase();
    return text ? this.items().filter(i => draftItemName(this.store.content()!, i).toLowerCase().includes(text)) : this.items();
  });
  readonly withAnswers = computed(() => this.store.content()!.items.length - this.items().length);

  save(item: DraftItem): void {
    this.store.change(content => withItem(content, item));
    this.editing.set(null);
  }

  remove(item: DraftItem): void {
    const content = this.store.content()!;
    const others = removedWith(content, item.id).filter(i => i.id !== item.id).map(i => draftItemName(content, i));
    this.confirmation.confirm({
      header: `Delete ${draftItemName(content, item)}?`,
      message: others.length > 0 ? `This also deletes ${others.join(', ')}.`
        : 'It goes from the draft. Projects that already have it keep it.',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.store.change(c => withoutItem(c, item.id)),
    });
  }
}
