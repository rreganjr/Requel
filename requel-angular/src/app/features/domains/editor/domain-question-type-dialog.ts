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
import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ANSWER_TYPE_LABELS, AnswerType } from '../../../models/domain-draft';
import { ChoiceCard, ChoiceCardsComponent } from '../../../shared/choice-cards';

/** #646: how a new question is answered. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-question-type-dialog',
  standalone: true,
  imports: [DialogModule, ButtonModule, ChoiceCardsComponent],
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancelled.emit()" [modal]="true" [focusOnShow]="true" appendTo="body"
              header="Add question" closeAriaLabel="Close" [style]="{ width: '34rem' }" [breakpoints]="{ '640px': '96vw' }">
      <app-choice-cards legend="How it is answered" [options]="types" [value]="type()" (valueChange)="choose($event)"
                        data-testid="draft-question-types" />
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" (onClick)="cancelled.emit()" />
        <p-button label="Continue" icon="pi pi-arrow-right" data-testid="draft-question-continue" (onClick)="chosen.emit(type())" />
      </ng-template>
    </p-dialog>
  `,
})
export class DomainQuestionTypeDialogComponent {
  readonly chosen = output<AnswerType>();
  readonly cancelled = output<void>();
  readonly type = signal<AnswerType>('CHOICE');

  readonly types: ChoiceCard[] = [
    { value: 'YES_NO', label: ANSWER_TYPE_LABELS.YES_NO, hint: 'Give each answer its own items and follow-up questions.',
      icon: 'pi pi-check-square', testid: 'draft-question-yes-no' },
    { value: 'CHOICE', label: ANSWER_TYPE_LABELS.CHOICE, hint: 'Choose one answer from a list you define.', icon: 'pi pi-list',
      testid: 'draft-question-choice' },
    { value: 'TEXT', label: ANSWER_TYPE_LABELS.TEXT, hint: 'Keep the answer with the question, or fill a field with it.', icon: 'pi pi-align-left',
      testid: 'draft-question-open-text' },
  ];

  choose(type: string | null): void {
    if (type) this.type.set(type as AnswerType);
  }
}
