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
import {
  ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, output, signal, untracked, viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { actionOf } from '../../shared/actor-role';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { notBlank } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { SequenceRow, roleOf } from './step-sequence';

/** The row to use a copy for, its place, and where else its step is used. */
export interface CopyRequest {
  row: SequenceRow;
  /** From 1. */
  position: number;
  /** The other scenarios that use the step. */
  others: string[];
}

/**
 * #628: Use a copy here. The scenario gets a step of its own in place of a shared one, starting from the
 * same actor, type and notes, under a name of its own. It is made when the scenario is saved.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-copy-step-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputText, AppFieldComponent, AppFieldControlDirective],
  template: `
    <p-dialog [visible]="request() !== null" (visibleChange)="!$event && closed.emit()" header="Use a copy in this scenario"
              [modal]="true" [focusOnShow]="false" [dismissableMask]="false" closeAriaLabel="Close" appendTo="body"
              [style]="{ width: '40rem' }" [breakpoints]="{ '42rem': '95vw' }" data-testid="copy-step-dialog" (onShow)="focusName()">
      @if (request(); as r) {
        <p class="what" data-testid="copy-step-what">
          Replace step {{ r.position }} in <strong>{{ scenarioName() }}</strong> with a new step.
          <strong>{{ othersText() }}</strong> {{ r.others.length === 1 ? 'keeps' : 'keep' }} using the shared step
          <strong>{{ stepName() }}</strong>.
        </p>
        <form (submit)="$event.preventDefault(); apply()">
          <app-field label="Action for the new step" controlId="copy-step-name" [control]="name" [stacked]="true" [divider]="false"
                     [submitted]="submitted()" [errorMessages]="nameErrors">
            <input #nameInput appFieldControl pInputText id="copy-step-name" class="w-full" [formControl]="name"
                   [attr.maxlength]="nameMaxLength" autocomplete="off" data-testid="copy-step-name" />
          </app-field>
          @if (blocked() ?? problem(); as message) {
            <p class="rq-field-error" role="alert" data-testid="copy-step-error">{{ message }}</p>
          }
          <p class="rq-helper">The replacement is applied when you save the scenario. Issues and annotations stay with the shared
            step.</p>
          <button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
        </form>
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="copy-step-cancel" (onClick)="closed.emit()" />
        <p-button label="Use copy" icon="pi pi-copy" data-testid="copy-step-apply" [disabled]="blocked() !== null" (onClick)="apply()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .what { margin: 0 0 var(--rq-space-3); line-height: 1.6; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .what strong { color: var(--p-text-color); }
    .rq-helper { margin: var(--rq-space-2) 0 0; }
  `],
})
export class CopyStepDialogComponent {
  /** What to copy, or null while the dialog is closed. */
  readonly request = input.required<CopyRequest | null>();
  readonly scenarioName = input.required<string>();
  /** What is wrong with a name, or null. */
  readonly checkName = input.required<(name: string) => string | null>();

  /** Why a copy can't take the step's place any more, or null: it can change while the dialog is open. */
  readonly blocked = input<string | null>(null);

  /** The copy's name. */
  readonly applied = output<string>();
  readonly closed = output<void>();

  readonly name = new FormControl('', {
    validators: [notBlank(), Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)], nonNullable: true,
  });
  readonly submitted = signal(false);
  readonly problem = signal<string | null>(null);
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'The new step needs an action.' };
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly uid = computed(() => this.request()?.row.uid ?? null);

  readonly stepName = computed(() => {
    const row = this.request()?.row;
    return row ? actionOf(row.content.name, roleOf(row)) : '';
  });
  readonly othersText = computed(() => listed(this.request()?.others ?? []));

  constructor() {
    effect(() => {
      if (this.uid() === null) return;
      untracked(() => {
        this.name.reset(this.request()!.row.content.name);
        this.submitted.set(false);
        this.problem.set(null);
      });
    });
  }

  /** The shared step's wording is there to be changed. */
  focusName(): void {
    this.nameInput()?.nativeElement.focus();
    this.nameInput()?.nativeElement.select();
  }

  apply(): void {
    if (this.blocked()) return;
    this.submitted.set(true);
    this.problem.set(null);
    if (this.name.invalid) {
      this.name.markAsTouched();
      return;
    }
    const name = this.name.value.trim();
    const shared = this.request()?.row.content.name.trim().toLowerCase();
    const problem = name.toLowerCase() === shared
      ? 'The shared step has this name. Give the copy a different one.' : this.checkName()(name);
    if (problem) {
      this.problem.set(problem);
      this.nameInput()?.nativeElement.focus();
      return;
    }
    this.applied.emit(name);
  }
}

/** "A", "A and B", "A, B and C". */
export function listed(names: readonly string[]): string {
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
