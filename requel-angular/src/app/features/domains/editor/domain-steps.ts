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
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { DraftStep, newDraftId } from '../../../models/domain-draft';
import { ActorRole, actorRoleChoices } from '../../../shared/actor-role';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../../shared/validation-limits';

/** #646: the steps of a scenario in a draft, in order: who does each one, and what they do. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-steps',
  standalone: true,
  imports: [FormsModule, ButtonModule, InputText, SelectModule],
  template: `
    <fieldset class="rq-fieldset" data-testid="draft-steps">
      <legend>Steps</legend>
      <ol>
        @for (step of steps(); track step.id; let i = $index; let first = $first; let last = $last) {
          <li [attr.data-testid]="'draft-step-' + (i + 1)">
            <span class="number" aria-hidden="true">{{ i + 1 }}</span>
            @if (step.scenario) {
              <span class="scenario">The scenario {{ scenarioName(step.id) }}</span>
            } @else {
              <p-select class="who" [options]="roles()" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="role(step)"
                        [ngModelOptions]="alone" (ngModelChange)="setRole(i, $event)" [ariaLabel]="'Who does step ' + (i + 1)" />
              <input pInputText class="what" [ngModel]="step.name" [ngModelOptions]="alone" (ngModelChange)="set(i, { name: $event })" [attr.maxlength]="nameMax"
                     [attr.aria-label]="'Step ' + (i + 1)" [placeholder]="step.role ? 'opens the page' : 'The customer opens the page'"
                     (keydown.enter)="$event.preventDefault(); add(i + 1)" />
            }
            <span class="tools">
              <p-button icon="pi pi-arrow-up" severity="secondary" [text]="true" [rounded]="true" [disabled]="first"
                        [ariaLabel]="'Move step ' + (i + 1) + ' up'" (onClick)="move(i, -1)" />
              <p-button icon="pi pi-arrow-down" severity="secondary" [text]="true" [rounded]="true" [disabled]="last"
                        [ariaLabel]="'Move step ' + (i + 1) + ' down'" (onClick)="move(i, 1)" />
              <p-button icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true" [ariaLabel]="'Remove step ' + (i + 1)"
                        (onClick)="remove(i)" />
            </span>
          </li>
        }
      </ol>
      <p-button label="Add step" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" data-testid="draft-step-add"
                (onClick)="add(steps().length)" />
    </fieldset>
  `,
  styles: [`
    :host { display: block; }
    ol { display: grid; gap: var(--rq-space-2); margin: 0 0 var(--rq-space-2); padding: 0; list-style: none; }
    li { display: grid; grid-template-columns: 1.5rem 11rem minmax(0, 1fr) auto; align-items: center; gap: var(--rq-space-2); }
    .number { color: var(--p-text-secondary-color); text-align: right; }
    .who, .what { width: 100%; min-width: 0; }
    .scenario { grid-column: 2 / 4; overflow-wrap: anywhere; }
    .tools { display: flex; }
    @media (max-width: 40rem) {
      li { grid-template-columns: 1.5rem minmax(0, 1fr); padding-bottom: var(--rq-space-2); border-bottom: 1px solid var(--rq-card-border); }
      .who, .what, .tools, .scenario { grid-column: 2; }
      .tools { justify-content: flex-end; }
    }
  `],
})
export class DomainStepsComponent {
  readonly steps = model.required<DraftStep[]>();
  readonly actors = input.required<{ label: string; value: string }[]>();
  readonly scenarios = input.required<{ label: string; value: string }[]>();
  readonly nameMax = ARTIFACT_NAME_MAX_LENGTH;
  /** The item's form isn't theirs to join: the steps are given to it as a list. */
  readonly alone = { standalone: true };
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The project's own choices, with a named actor by its id: two could share a name while they are written. */
  readonly roles = computed(() => [...actorRoleChoices([]), ...this.actors().map(a => ({ label: a.label, value: 'NAMED:' + a.value }))]);

  role(step: DraftStep): string {
    return step.role === 'NAMED' ? 'NAMED:' + (step.actor ?? '') : step.role ?? '';
  }

  setRole(index: number, choice: string): void {
    const [role, actor] = choice.split(':');
    this.set(index, { role: (role || null) as ActorRole | null, actor: actor || null });
  }

  scenarioName(id: string): string {
    return this.scenarios().find(s => s.value === id)?.label ?? id;
  }

  set(index: number, change: Partial<DraftStep>): void {
    this.steps.update(steps => steps.map((step, i) => i === index ? { ...step, ...change } : step));
  }

  add(at: number): void {
    const step: DraftStep = { id: newDraftId('step'), name: null, text: null, role: null, actor: null, scenario: false };
    this.steps.update(steps => [...steps.slice(0, at), step, ...steps.slice(at)]);
    this.focus(at);
  }

  remove(index: number): void {
    this.steps.update(steps => steps.filter((_, i) => i !== index));
    this.focus(Math.min(index, this.steps().length - 1));
  }

  move(index: number, by: number): void {
    this.steps.update(steps => {
      const moved = [...steps];
      [moved[index], moved[index + by]] = [moved[index + by], moved[index]];
      return moved;
    });
    this.focus(index + by);
  }

  /** The step's words or, with no step left, Add step. */
  private focus(index: number): void {
    afterNextRender(() => {
      const row = this.host.nativeElement.querySelector(`[data-testid="draft-step-${index + 1}"]`);
      (row?.querySelector<HTMLElement>('.what, button') ?? this.host.nativeElement.querySelector<HTMLElement>('[data-testid="draft-step-add"] button'))?.focus();
    }, { injector: this.injector });
  }
}
