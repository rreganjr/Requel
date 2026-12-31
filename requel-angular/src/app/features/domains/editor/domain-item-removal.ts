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
import { DialogModule } from '@openng/optimus-ui/dialog';
import { DraftItem, draftItemName, removedWith } from '../../../models/domain-draft';
import { DomainDraftStore } from './domain-draft-store';

/**
 * #646: takes an item out of the last answer that adds it. An item no answer adds is a starter item, so the
 * author says whether every project should get it now or it should go.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-item-removal',
  standalone: true,
  imports: [DialogModule, ButtonModule],
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancelled.emit()" [modal]="true" [focusOnShow]="true" appendTo="body"
              [header]="'Remove ' + name() + '?'" closeAriaLabel="Close" [style]="{ width: '34rem' }" [breakpoints]="{ '640px': '96vw' }">
      <div class="body" data-testid="draft-removal">
        <p>No other answer adds it. Kept in the domain, it becomes a starter item, which every project gets.</p>
        @if (others().length > 0) { <p>Deleting it also deletes {{ others().join(', ') }}.</p> }
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="cancelled.emit()" />
        <p-button label="Delete it" severity="danger" [outlined]="true" data-testid="draft-removal-delete" (onClick)="deleted.emit()" />
        <p-button label="Make it a starter item" data-testid="draft-removal-starter" (onClick)="toStarter.emit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    p { margin: 0; }
    .body { display: grid; gap: var(--rq-space-2); overflow-wrap: anywhere; }
  `],
})
export class DomainItemRemovalComponent {
  private readonly content = inject(DomainDraftStore).content;
  readonly item = input.required<DraftItem>();
  readonly toStarter = output<void>();
  readonly deleted = output<void>();
  readonly cancelled = output<void>();

  readonly name = computed(() => draftItemName(this.content()!, this.item()));
  readonly others = computed(() => removedWith(this.content()!, this.item().id).filter(i => i.id !== this.item().id)
    .map(i => draftItemName(this.content()!, i)));
}
