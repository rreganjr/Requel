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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ANSWER_TYPE_LABELS, AnswerType, DraftQuestion, answerTypeOf, newDraftQuestion, placedQuestions, withQuestion }
  from '../../../models/domain-draft';
import { AppTagComponent } from '../../../shared/app-tag';
import { DomainDraftStore } from './domain-draft-store';
import { DomainQuestionTypeDialogComponent } from './domain-question-type-dialog';

/** #646: a draft's questions, each follow-up under the question whose answer raises it. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-question-list',
  standalone: true,
  imports: [RouterLink, ButtonModule, AppTagComponent, DomainQuestionTypeDialogComponent],
  template: `
    <section class="rq-panel" aria-labelledby="draft-questions-title" data-testid="draft-questions">
      <header>
        <h2 id="draft-questions-title" class="rq-heading">Questions</h2>
        <p-button label="Add question" icon="pi pi-plus" data-testid="draft-question-add" (onClick)="adding.set(true)" />
      </header>
      @if (rows().length > 0) {
        <ul>
          @for (row of rows(); track row.question.id) {
            <li [class.follow-up]="row.depth > 0" [style.--depth]="row.depth" [attr.data-testid]="'draft-question-' + row.question.id">
              <span class="rq-icon-tile" aria-hidden="true"><i [class]="row.depth > 0 ? 'pi pi-arrow-right' : 'pi pi-question-circle'"></i></span>
              <div class="text">
                <strong>{{ row.question.text || 'A question with no text yet' }}</strong>
                <p>{{ row.about }}</p>
                @for (problem of row.problems; track problem) { <p class="rq-field-error">{{ problem }}</p> }
              </div>
              <app-tag tone="neutral" [label]="row.type" />
              <div class="buttons">
                <a class="p-button p-button-outlined p-button-secondary" [routerLink]="['questions', row.question.id]" [relativeTo]="route"
                   [attr.aria-label]="'Edit: ' + (row.question.text || 'the question with no text')"
                   [attr.data-testid]="'draft-question-edit-' + row.question.id"><i class="pi pi-pencil" aria-hidden="true"></i> Edit</a>
                <p-button icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true"
                          [ariaLabel]="'Delete: ' + (row.question.text || 'the question with no text')"
                          [attr.data-testid]="'draft-question-delete-' + row.question.id" (onClick)="remove(row.question)" />
              </div>
            </li>
          }
        </ul>
      } @else { <p class="none">No questions yet. A project that adds this domain gets its starter items and nothing to decide.</p> }
    </section>
    @if (adding()) {
      <app-domain-question-type-dialog (chosen)="add($event)" (cancelled)="adding.set(false)" />
    }
  `,
  styles: [`
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2); padding: var(--rq-space-4); }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: var(--rq-space-2) var(--rq-space-4);
      padding: var(--rq-space-3) var(--rq-space-4); padding-left: calc(var(--rq-space-4) + min(var(--depth), 5) * 2.5rem);
      border-top: 1px solid var(--rq-card-border); overflow-wrap: anywhere; }
    .text p { margin: 0; }
    .text p:not(.rq-field-error), .none { color: var(--p-text-secondary-color); }
    .buttons { display: flex; align-items: center; gap: var(--rq-space-1); }
    .none { margin: 0; padding: 0 var(--rq-space-4) var(--rq-space-4); }
    @media (max-width: 48rem) {
      li { grid-template-columns: auto minmax(0, 1fr); padding-left: calc(var(--rq-space-4) + min(var(--depth), 3) * 1rem); }
      app-tag, .buttons { grid-column: 2; justify-self: start; }
    }
  `],
})
export class DomainQuestionListComponent {
  private readonly store = inject(DomainDraftStore);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  readonly route = inject(ActivatedRoute);
  readonly adding = signal(false);

  readonly rows = computed(() => {
    const problems = this.store.problems();
    return placedQuestions(this.store.content()!.questions).map(({ question, depth, raisedBy }) => ({
      question, depth, type: ANSWER_TYPE_LABELS[answerTypeOf(question)],
      about: raisedBy ? `Follow-up for ${raisedBy.text || 'an answer with no text yet'}`
        : question.openText ? (question.openText.fills ? 'Can fill a stakeholder name' : 'The answer is kept with the question')
        : `${question.options.length} ${question.options.length === 1 ? 'answer' : 'answers'}`,
      problems: problems.filter(p => p.questionId === question.id).map(p => p.message),
    }));
  });

  add(type: AnswerType): void {
    const question = newDraftQuestion(type);
    this.store.change(content => ({ ...content, questions: [...content.questions, question] }));
    this.adding.set(false);
    void this.router.navigate(['questions', question.id], { relativeTo: this.route });
  }

  remove(question: DraftQuestion): void {
    const followUps = placedQuestions([question]).length - 1;
    this.confirmation.confirm({
      header: 'Delete this question?',
      message: `“${question.text || 'A question with no text yet'}”${followUps > 0 ? ` and its ${followUps === 1 ? 'follow-up' : followUps + ' follow-ups'}` : ''}`
        + ' will go. An item that only its answers add becomes a starter item.',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.store.change(content => withQuestion(content, question.id, () => null)),
    });
  }
}
