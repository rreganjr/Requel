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
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';

/** A side of a comparison: what changed `from` one baseline `to` another. */
export type ComparisonSide = 'from' | 'to';

/** A baseline to choose: its title, and when it was taken, which tells two with the same title apart. */
export interface BaselineChoice { id: number; title: string; when: string; text: string }

/**
 * #635: chooses the two baselines to compare, and which one the comparison starts from. The page owns
 * the choices, so that they stay in its URL and don't depend on what the list is filtered to.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-baseline-compare-panel',
  standalone: true,
  imports: [ButtonModule, SelectModule, FormsModule, NgTemplateOutlet],
  template: `
    <section class="rq-strip" aria-label="Compare two baselines" data-testid="baseline-compare-panel">
      <div class="sides">
        @for (side of sides; track side.key) {
          @if (side.key === 'to') { <i class="pi pi-arrow-right arrow" aria-hidden="true"></i> }
          <div class="side">
            <span class="rq-label" [id]="'compare-' + side.key + '-label'">{{ side.label }}</span>
            <p-select [options]="choices()" optionLabel="text" optionValue="id" placeholder="Choose a baseline"
                      [ngModel]="side.key === 'from' ? from() : to()" (ngModelChange)="choose.emit({ side: side.key, id: $event })"
                      [inputId]="'compare-' + side.key" [ariaLabelledBy]="'compare-' + side.key + '-label'"
                      [attr.data-testid]="'baseline-compare-' + side.key">
              <ng-template #selectedItem let-b><ng-container [ngTemplateOutlet]="choice"
                [ngTemplateOutletContext]="{ $implicit: b }" /></ng-template>
              <ng-template #item let-b><ng-container [ngTemplateOutlet]="choice"
                [ngTemplateOutletContext]="{ $implicit: b }" /></ng-template>
            </p-select>
          </div>
        }
        <p-button label="Compare baselines" icon="pi pi-arrows-h" data-testid="baseline-compare-submit"
                  [disabled]="!ready()" (onClick)="compare.emit()" />
      </div>
      <p class="note" role="status" data-testid="baseline-compare-note">{{ note() }}</p>
    </section>
    <ng-template #choice let-b>
      <span class="choice"><span class="choice-title">{{ b.title }}</span> <span class="choice-when">{{ b.when }}</span></span>
    </ng-template>
  `,
  styles: [`
    :host { display: block; margin-bottom: var(--rq-space-4); }
    .rq-strip { border: 1px solid color-mix(in srgb, var(--p-primary-color) 30%, var(--rq-card-bg)); }
    .sides { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--rq-space-3); }
    .side { display: flex; flex-direction: column; flex: 1 1 16rem; gap: var(--rq-space-1); min-width: 0; }
    .arrow { padding-bottom: var(--rq-space-3); color: var(--p-text-secondary-color); }
    .choice { display: flex; flex-wrap: wrap; column-gap: var(--rq-space-2); white-space: normal; }
    .choice-title { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .choice-when { color: var(--p-text-secondary-color); }
    .note { margin: 0; color: var(--p-text-secondary-color); }
    .note:not(:empty) { margin-top: var(--rq-space-2); }
    @media (max-width: 48rem) {
      .side { flex-basis: 100%; }
      .arrow { display: none; }
    }
  `],
})
export class BaselineComparePanelComponent {
  readonly choices = input.required<BaselineChoice[]>();
  readonly from = input<number | null>(null);
  readonly to = input<number | null>(null);
  /** Why a choice was cleared. */
  readonly message = input<string | null>(null);

  readonly choose = output<{ side: ComparisonSide; id: number }>();
  readonly compare = output<void>();

  protected readonly sides: readonly { key: ComparisonSide; label: string }[] =
    [{ key: 'from', label: 'From' }, { key: 'to', label: 'To' }];

  private readonly same = computed(() => this.from() != null && this.from() === this.to());
  protected readonly ready = computed(() => !this.same()
    && [this.from(), this.to()].every(id => this.choices().some(b => b.id === id)));
  protected readonly note = computed(() => this.message() ?? (this.same() ? 'Choose two different baselines.' : ''));
}
