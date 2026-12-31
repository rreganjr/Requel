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
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ActorRoleChoice } from '../../shared/actor-role';
import { StepFieldsComponent, StepForm, stepForm } from './step-fields';
import { SequenceRow, StepContent } from './step-sequence';

/**
 * #628: a step that only this scenario uses, or that isn't saved yet, is edited here as part of the
 * scenario's own changes. A shared one is edited on its page, where the scenarios it changes are listed.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-edit-step-dialog',
  standalone: true,
  imports: [ButtonModule, DialogModule, StepFieldsComponent],
  template: `
    <p-dialog [visible]="row() !== null" (visibleChange)="!$event && closed.emit()" header="Edit step" [modal]="true"
              [focusOnShow]="true" [dismissableMask]="false" closeAriaLabel="Close" appendTo="body" [style]="{ width: '36rem' }"
              [breakpoints]="{ '38rem': '95vw' }" data-testid="scenario-step-edit-dialog">
      @if (row()) {
        <form (submit)="$event.preventDefault(); apply()">
          <app-step-fields [form]="form()" [roleChoices]="roleChoices()" [submitted]="submitted()" idPrefix="edit-step" />
          @if (blocked() ?? problem(); as message) {
            <p class="rq-field-error" role="alert" data-testid="scenario-step-edit-error">{{ message }}</p>
          }
          <p class="rq-helper">The change is applied when you save the scenario.</p>
          <button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
        </form>
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="scenario-step-edit-cancel" (onClick)="closed.emit()" />
        <p-button label="Apply" icon="pi pi-check" data-testid="scenario-step-edit-apply" [disabled]="blocked() !== null"
                  (onClick)="apply()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`.rq-helper { margin: var(--rq-space-3) 0 0; }`],
})
export class EditStepDialogComponent {
  /** The row being edited, or null while the dialog is closed. */
  readonly row = input.required<SequenceRow | null>();
  readonly roleChoices = input.required<ActorRoleChoice[]>();
  /** What is wrong with a name, or null. */
  readonly checkName = input.required<(name: string, row: SequenceRow) => string | null>();

  /** Why the step can't be edited here any more, or null: it can change elsewhere while the dialog is open. */
  readonly blocked = input<string | null>(null);

  readonly applied = output<StepContent>();
  readonly closed = output<void>();

  readonly submitted = signal(false);
  readonly problem = signal<string | null>(null);
  readonly form = signal<StepForm>(stepForm({ who: '', name: '', type: 'Primary', text: '' }));
  private readonly uid = computed(() => this.row()?.uid ?? null);

  constructor() {
    // Only when another row is opened: a refresh of the page behind it doesn't undo what was typed.
    effect(() => {
      if (this.uid() === null) return;
      untracked(() => {
        this.form.set(stepForm(this.row()!.content));
        this.submitted.set(false);
        this.problem.set(null);
      });
    });
  }

  apply(): void {
    const row = this.row();
    if (!row || this.blocked()) return;
    this.submitted.set(true);
    this.problem.set(null);
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }
    const content = this.form().getRawValue();
    const name = content.name.trim();
    // Its own name isn't in the way, even where older data has another step with the same one.
    const problem = name === row.content.name ? null : this.checkName()(name, row);
    if (problem) {
      this.problem.set(problem);
      return;
    }
    this.applied.emit({ ...content, name });
  }
}
