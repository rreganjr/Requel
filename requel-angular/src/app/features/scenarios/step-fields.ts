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
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ActorRoleChoice } from '../../shared/actor-role';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { notBlank } from '../../shared/form-errors';
import { SCENARIO_TYPE_OPTIONS } from '../../shared/scenario-type';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { StepContent } from './step-sequence';

export type StepForm = FormGroup<{ [K in keyof StepContent]: FormControl<string> }>;

export function stepForm(content: StepContent): StepForm {
  return new FormGroup({
    who: new FormControl(content.who, { nonNullable: true }),
    name: new FormControl(content.name, {
      validators: [notBlank(), Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)], nonNullable: true,
    }),
    type: new FormControl(content.type, { nonNullable: true }),
    text: new FormControl(content.text, { nonNullable: true }),
  });
}

/** #628: a step's fields, in the dialogs that write a new step and edit one in a scenario's sequence. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-step-fields',
  standalone: true,
  imports: [ReactiveFormsModule, InputText, SelectModule, TextareaModule, AppFieldComponent, AppFieldControlDirective,
    AutoGrowDirective],
  template: `
    <div class="step-fields">
      <app-field label="Who does it" [controlId]="idPrefix() + '-who'" [control]="form().controls.who" [stacked]="true"
                 [divider]="false" [submitted]="submitted()">
        <p-select appFieldControl [inputId]="idPrefix() + '-who'" data-testid="step-form-who" [formControl]="form().controls.who"
                  [options]="roleChoices()" optionLabel="label" optionValue="value" appendTo="body" styleClass="w-full" />
      </app-field>
      <app-field label="Type" [controlId]="idPrefix() + '-type'" [control]="form().controls.type" [stacked]="true"
                 [divider]="false" [submitted]="submitted()">
        <p-select appFieldControl [inputId]="idPrefix() + '-type'" data-testid="step-form-type" [formControl]="form().controls.type"
                  [options]="typeOptions" optionLabel="label" optionValue="value" appendTo="body" styleClass="w-full" />
      </app-field>
    </div>
    <app-field [label]="form().controls.who.value ? 'Action' : 'Name'" [controlId]="idPrefix() + '-name'"
               [control]="form().controls.name" [stacked]="true" [divider]="false" [submitted]="submitted()"
               [errorMessages]="nameErrors">
      <input appFieldControl pInputText class="w-full" [id]="idPrefix() + '-name'" data-testid="step-form-name"
             [formControl]="form().controls.name" [attr.maxlength]="nameMaxLength" autocomplete="off"
             [placeholder]="form().controls.who.value ? 'taps the card' : 'The rider taps the card'" />
    </app-field>
    <app-field label="Notes" [controlId]="idPrefix() + '-text'" [control]="form().controls.text" [stacked]="true"
               [divider]="false" [submitted]="submitted()">
      <textarea appFieldControl pTextarea [id]="idPrefix() + '-text'" data-testid="step-form-text" rows="3" appAutoGrow
                [formControl]="form().controls.text"></textarea>
    </app-field>
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    .step-fields { display: grid; grid-template-columns: 3fr 2fr; gap: 0 var(--rq-space-4); }
    @container (max-width: 26rem) { .step-fields { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class StepFieldsComponent {
  readonly form = input.required<StepForm>();
  readonly roleChoices = input.required<ActorRoleChoice[]>();
  readonly submitted = input(false);
  /** Sets this form's ids apart from another's on the page. */
  readonly idPrefix = input('step-form');

  readonly typeOptions = SCENARIO_TYPE_OPTIONS;
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'A step needs a name.' };
}
