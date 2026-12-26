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
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { AnnouncerService } from '../../../core/announcer.service';
import { ISSUE_SEVERITY_OPTIONS, IssueSeverity } from '../../../models/annotation';
import { ANSWER_TYPE_LABELS, AnswerType, DraftItem, DraftOption, DraftQuestion, answerTypeOf, answersAdding, draftItemName, draftItemType,
  newAnswers, newDraftOption, newDraftQuestion, optionKey, withItem, withOption, withQuestion, withoutItem } from '../../../models/domain-draft';
import { AppFieldComponent, AppFieldControlDirective } from '../../../shared/app-field';
import { ChoiceCard, ChoiceCardsComponent } from '../../../shared/choice-cards';
import { ErrorStateComponent } from '../../../shared/error-state';
import { PageHeaderComponent } from '../../../shared/page-header';
import { NAMED_CLOSE } from './domain-confirm';
import { DomainDraftItemRowComponent } from './domain-draft-item-row';
import { DomainDraftNoticesComponent } from './domain-draft-notices';
import { DomainDraftStore } from './domain-draft-store';
import { DomainItemDialogComponent } from './domain-item-dialog';
import { DomainItemPickerComponent } from './domain-item-picker';
import { DomainItemRemovalComponent } from './domain-item-removal';
import { DomainQuestionTypeDialogComponent } from './domain-question-type-dialog';

/**
 * #646: a question of a draft, at /domains/:key/edit/questions/:question: its text, how it is answered and,
 * one answer at a time, the items the answer adds and the questions it raises.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-question-editor',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputText, SelectModule, AppFieldComponent, AppFieldControlDirective,
    ChoiceCardsComponent, ErrorStateComponent, PageHeaderComponent, DomainDraftItemRowComponent, DomainDraftNoticesComponent, DomainItemDialogComponent,
    DomainItemPickerComponent, DomainItemRemovalComponent, DomainQuestionTypeDialogComponent],
  providers: [ConfirmationService],
  template: `
    @if (store.draft(); as draft) {
      <article data-testid="domain-question-editor">
        <a class="rq-action-link" [routerLink]="['/domains', draft.key, 'edit']" [queryParams]="{ tab: 'questions' }" data-testid="draft-question-back">
          <i class="pi pi-arrow-left" aria-hidden="true"></i> {{ store.content()!.name || draft.name }} questions</a>
        <header class="head">
          <div class="rq-display">
            <app-page-header title="Edit question" />
            <p class="rq-display-text">{{ store.content()!.name || draft.name }} version {{ draft.nextVersion }} draft
              @if (store.dirty()) { <span data-testid="draft-unsaved">· You have unsaved changes.</span> }</p>
          </div>
          @if (question()) {
            <p-button label="Save question" icon="pi pi-check" [loading]="store.working() === 'save'" [disabled]="!!store.working()"
                      data-testid="draft-question-save" (onClick)="save()" />
          }
        </header>
        <app-domain-draft-notices />
        @if (question(); as q) {
          @for (problem of problems(); track problem) { <p class="rq-field-error problem">{{ problem }}</p> }
          <section class="rq-panel ask" aria-label="The question">
            <app-field class="wide" label="Question" [stacked]="true" [divider]="false">
              <input appFieldControl pInputText [ngModel]="q.text" (ngModelChange)="change({ text: $event })" data-testid="draft-question-text" />
            </app-field>
            <app-field label="Answer type" controlId="draftAnswerType" [stacked]="true" [divider]="false">
              <p-select appFieldControl inputId="draftAnswerType" [options]="answerTypes" optionLabel="label" optionValue="value" appendTo="body"
                        [ngModel]="type()" (ngModelChange)="changeType($event)" data-testid="draft-answer-type" />
            </app-field>
            <app-field label="Severity" controlId="draftSeverity" [stacked]="true" [divider]="false">
              <p-select appFieldControl inputId="draftSeverity" [options]="severities" optionLabel="label" optionValue="value" appendTo="body"
                        [ngModel]="q.severity" (ngModelChange)="change({ severity: $event })" data-testid="draft-severity" />
            </app-field>
          </section>
          @if (q.openText; as openText) {
            <section class="rq-panel use" aria-labelledby="draft-use-title" data-testid="draft-open-text">
              <h2 id="draft-use-title" class="rq-heading">How to use the answer</h2>
              <app-choice-cards legend="How to use the answer" [options]="uses" [value]="openText.fills ? 'FIELD' : 'CONTEXT'"
                                (valueChange)="changeUse($event)" />
              @if (openText.fills) {
                <div class="field">
                  <app-field label="Item type" controlId="draftFillsType" [stacked]="true" [divider]="false">
                    <p-select appFieldControl inputId="draftFillsType" [options]="fillTypes" optionLabel="label" optionValue="value" appendTo="body"
                              [ngModel]="openText.fills" data-testid="draft-fills-type" />
                  </app-field>
                  <app-field label="Field to fill" controlId="draftFillsField" [stacked]="true" [divider]="false">
                    <p-select appFieldControl inputId="draftFillsField" [options]="fillFields" optionLabel="label" optionValue="value" appendTo="body"
                              [ngModel]="openText.fills" data-testid="draft-fills-field" />
                  </app-field>
                </div>
                <p class="rq-strip note"><i class="pi pi-info-circle" aria-hidden="true"></i> The original answer is kept with the question.</p>
              }
            </section>
          } @else {
          <div class="answers">
            <section class="rq-panel list" aria-labelledby="draft-answers-title">
              <header>
                <h2 id="draft-answers-title" class="rq-subheading">Answers</h2>
                @if (type() === 'CHOICE') {
                  <p-button label="Add answer" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" data-testid="draft-answer-add"
                            (onClick)="addAnswer()" />
                }
              </header>
              <ul>
                @for (option of q.options; track key(option)) {
                  <li><button type="button" class="pick" [attr.aria-current]="option === answer() ? 'true' : null" (click)="pick(option)"
                              [attr.data-testid]="'draft-answer-' + ($index + 1)">
                    <span><strong>{{ option.text || 'No text yet' }}</strong><span class="count">{{ countOf(option) }}</span></span>
                    <i class="pi pi-chevron-right" aria-hidden="true"></i>
                  </button></li>
                }
              </ul>
            </section>
            @if (answer(); as option) {
              <section class="rq-panel answer" [attr.aria-label]="'The answer ' + (option.text || 'with no text yet')" data-testid="draft-answer-panel">
                @if (type() === 'CHOICE') {
                  <div class="words">
                    <app-field label="Answer" [stacked]="true" [divider]="false">
                      <input appFieldControl pInputText [ngModel]="option.text" (ngModelChange)="changeAnswer({ text: $event })"
                             data-testid="draft-answer-text" />
                    </app-field>
                    <p-button label="Delete answer" severity="danger" [text]="true" data-testid="draft-answer-delete" (onClick)="removeAnswer(option)" />
                  </div>
                } @else { <h2 class="rq-heading">{{ option.text }}</h2> }
                <div class="bar">
                  <p>Items added when this answer is selected.</p>
                  <div>
                    <p-button label="Choose from domain" severity="secondary" [outlined]="true" data-testid="draft-answer-choose" (onClick)="picking.set(true)" />
                    <p-button label="Create item" icon="pi pi-plus" severity="secondary" [outlined]="true" data-testid="draft-answer-create"
                              (onClick)="editing.set('new')" />
                  </div>
                </div>
                @if (items().length > 0) {
                  <ul class="items">
                    @for (item of items(); track item.id) {
                      <li><app-domain-draft-item-row [item]="item" removeLabel="Remove" (edit)="editing.set(item)" (remove)="removeItem(item)" /></li>
                    }
                  </ul>
                } @else { <p class="none">It adds no items.</p> }
                <div class="bar follow-ups">
                  <div>
                    @for (raised of option.questions; track raised.id) {
                      <p><strong>Follow-up</strong>&ngsp;<a class="rq-item-link" [routerLink]="['/domains', draft.key, 'edit', 'questions', raised.id]"
                                                        [attr.data-testid]="'draft-follow-up-' + raised.id">{{ raised.text || 'A question with no text yet' }}</a></p>
                    } @empty { <p>It raises no follow-up question.</p> }
                  </div>
                  <p-button label="Add follow-up" icon="pi pi-plus" severity="secondary" [outlined]="true" data-testid="draft-follow-up-add"
                            (onClick)="raising.set(true)" />
                </div>
              </section>
            }
          </div>
          }
        } @else {
          <app-error-state message="The draft doesn't have this question." [retryable]="false" testid="draft-question-missing" />
        }
      </article>
      @if (editing(); as item) {
        <app-domain-item-dialog [item]="item === 'new' ? null : item" [note]="noteFor(item)" (saved)="saveItem($event)" (cancelled)="editing.set(null)" />
      }
      @if (picking()) {
        <app-domain-item-picker [option]="answer()!" (picked)="addItems($event)" (cancelled)="picking.set(false)" />
      }
      @if (removing(); as item) {
        <app-domain-item-removal [item]="item" (toStarter)="dropFromAnswer(item)" (deleted)="deleteItem(item)" (cancelled)="removing.set(null)" />
      }
      @if (raising()) {
        <app-domain-question-type-dialog (chosen)="addFollowUp($event)" (cancelled)="raising.set(false)" />
      }
      <p-confirmDialog [pt]="namedClose" />
    }
  `,
  styles: [`
    article { display: grid; gap: var(--rq-space-4); grid-template-columns: minmax(0, 1fr); }
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    article > .rq-action-link { justify-self: start; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-3) var(--rq-space-6); }
    .ask { display: grid; grid-template-columns: minmax(0, 3fr) minmax(10rem, 1fr) minmax(8rem, 1fr); gap: 0 var(--rq-space-4); padding: var(--rq-space-2) var(--rq-space-4); }
    .ask input, .ask p-select, .words input { width: 100%; }
    .use { display: grid; gap: var(--rq-space-3); grid-template-columns: minmax(0, 1fr); max-width: 56rem; padding: var(--rq-space-4); }
    .field { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 0 var(--rq-space-4); }
    .field p-select { width: 100%; }
    .note { padding: var(--rq-space-2) var(--rq-space-3); }
    .answers { display: grid; grid-template-columns: minmax(14rem, 1fr) minmax(0, 3fr); align-items: start; gap: var(--rq-space-4); }
    .list header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); }
    .pick { display: flex; justify-content: space-between; align-items: center; gap: var(--rq-space-2); width: 100%; padding: var(--rq-space-3) var(--rq-space-4);
      border: 0; border-top: 1px solid var(--rq-card-border); background: none; font: inherit; text-align: left; overflow-wrap: anywhere; color: inherit; cursor: pointer; }
    .pick:hover { background: var(--rq-tint-bg); }
    .pick:focus-visible { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color); outline-offset: -2px; }
    .pick .pi { flex: none; font-size: 0.75em; }
    .pick[aria-current] { background: var(--rq-tint-bg); box-shadow: inset 3px 0 0 var(--p-primary-color); }
    .pick[aria-current] strong { color: var(--p-primary-color); }
    .count { display: block; color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .answer { display: grid; gap: var(--rq-space-3); grid-template-columns: minmax(0, 1fr); padding: var(--rq-space-4); }
    .words { display: flex; flex-wrap: wrap; align-items: end; gap: 0 var(--rq-space-3); }
    .words app-field { flex: 1 1 16rem; }
    .words p-button { padding-bottom: var(--rq-space-3); }
    .bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-2) var(--rq-space-4); }
    .bar > div { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); min-width: 0; overflow-wrap: anywhere; }
    .follow-ups > div { flex: 1 1 14rem; flex-direction: column; }
    .bar p, .none { color: var(--p-text-secondary-color); }
    .items { border-bottom: 1px solid var(--rq-card-border); }
    .items li { border-top: 1px solid var(--rq-card-border); }
    @media (max-width: 56rem) {
      .answers { grid-template-columns: minmax(0, 1fr); }
      .ask { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .ask .wide { grid-column: 1 / -1; }
    }
    @media (max-width: 40rem) {
      .field { grid-template-columns: minmax(0, 1fr); }
    }
  `],
})
export class DomainQuestionEditorComponent {
  readonly store = inject(DomainDraftStore);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly announcer = inject(AnnouncerService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('question') ?? '')), { requireSync: true });

  readonly key = optionKey;
  readonly namedClose = NAMED_CLOSE;
  readonly severities: { label: string; value: IssueSeverity }[] = ISSUE_SEVERITY_OPTIONS;
  readonly answerTypes = (['YES_NO', 'CHOICE', 'TEXT'] as const).map(value => ({ value, label: ANSWER_TYPE_LABELS[value] }));

  /** #647: a written answer is kept, or fills a field; so far that is one field of one type. */
  readonly uses: ChoiceCard[] = [
    { value: 'CONTEXT', label: 'Save as context', hint: 'Keep the answer with the question in the project.', icon: 'pi pi-comment', testid: 'draft-use-context' },
    { value: 'FIELD', label: 'Fill a field', hint: 'Use the answer in a project item the user can review before adding.', icon: 'pi pi-pen-to-square',
      testid: 'draft-use-field' },
  ];
  readonly fillTypes = [{ value: 'STAKEHOLDER_NAME', label: draftItemType('STAKEHOLDER').label }];
  readonly fillFields = [{ value: 'STAKEHOLDER_NAME', label: 'Name' }];

  readonly question = computed(() => {
    this.store.content();
    return this.store.question(this.id());
  });
  /** Multiple choice as long as the author says so, also while its answers happen to read Yes and No. */
  readonly type = linkedSignal<string, AnswerType>({
    source: this.id, computation: () => { const q = this.store.question(this.id()); return q ? answerTypeOf(q) : 'CHOICE'; },
  });
  readonly answerKey = linkedSignal<string, string | null>({ source: this.id, computation: () => null });
  readonly answer = computed(() => {
    const options = this.question()?.options ?? [];
    return options.find(o => optionKey(o) === this.answerKey()) ?? options[0] ?? null;
  });
  readonly items = computed(() => (this.answer()?.adds ?? []).flatMap(id => this.store.content()!.items.find(i => i.id === id) ?? []));
  readonly problems = computed(() => this.store.problems().filter(p => p.questionId === this.id()).map(p => p.message));

  readonly editing = signal<DraftItem | 'new' | null>(null);
  readonly picking = signal(false);
  readonly removing = signal<DraftItem | null>(null);
  readonly raising = signal(false);

  constructor() {
    let shown = '';
    // going to another question keeps this component, so the one before is let go of here too
    toObservable(this.id).pipe(takeUntilDestroyed()).subscribe(id => {
      if (shown && shown !== id) this.store.dropIfUnwritten(shown);
      shown = id;
    });
    inject(DestroyRef).onDestroy(() => this.store.dropIfUnwritten(shown));
  }

  countOf(option: DraftOption): string {
    const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
    return count(option.adds.length, 'item') + (option.questions.length > 0 ? `, ${count(option.questions.length, 'follow-up')}` : '');
  }

  change(change: Partial<DraftQuestion>): void {
    this.store.change(content => withQuestion(content, this.id(), question => ({ ...question, ...change })));
  }

  async save(): Promise<void> {
    if (!await this.store.save()) return;
    this.announcer.announce('Question saved.');
    await this.router.navigate(['/domains', this.store.draft()!.key, 'edit'], { queryParams: { tab: 'questions' } });
  }

  // ---- answers ----

  /** Shows the answer, and brings it into view where it is under the list rather than beside it. */
  pick(option: DraftOption): void {
    this.answerKey.set(optionKey(option));
    afterNextRender(() => this.find('[data-testid="draft-answer-panel"]')?.scrollIntoView?.({ block: 'nearest' }), { injector: this.injector });
  }

  addAnswer(): void {
    const option = newDraftOption();
    this.change({ options: [...this.question()!.options, option] });
    this.answerKey.set(optionKey(option));
    this.focusAnswer();
  }

  changeAnswer(change: Partial<DraftOption>): void {
    const key = optionKey(this.answer()!);
    this.store.change(content => withOption(content, this.id(), key, option => ({ ...option, ...change })));
  }

  removeAnswer(option: DraftOption): void {
    const remove = () => {
      this.store.change(content => withOption(content, this.id(), optionKey(option), () => null));
      this.answerKey.set(null);
      this.focusAnswer();
    };
    if (option.adds.length === 0 && option.questions.length === 0) {
      remove();
      return;
    }
    this.confirm(`Delete the answer “${option.text || 'No text yet'}”?`, this.whatGoes([option]), 'Delete', remove);
  }

  changeUse(use: string | null): void {
    this.change({ openText: { fills: use === 'FIELD' ? 'STAKEHOLDER_NAME' : null } });
  }

  /** Yes / No has its own two answers; one of these that already says Yes or No stays that answer. Open text has none. */
  changeType(type: AnswerType): void {
    const was = this.type();
    if (type === was) return;
    this.type.set(type);
    if (type === 'CHOICE' && was === 'YES_NO') return;
    const options = this.question()!.options;
    const answers = newAnswers(type);
    if (type === 'YES_NO') {
      answers.options = answers.options.map(fixed => {
        const same = options.find(o => o.text?.trim().toLowerCase() === fixed.text!.toLowerCase());
        return same ? { ...same, text: fixed.text } : fixed;
      });
    }
    const lost = options.filter(o => !answers.options.some(kept => optionKey(kept) === optionKey(o)));
    const change = () => {
      this.change(answers);
      this.answerKey.set(null);
    };
    if (lost.every(o => !o.text?.trim() && o.adds.length === 0 && o.questions.length === 0)) {
      change();
      return;
    }
    this.confirm(type === 'TEXT' ? 'Change this to a written answer?' : 'Change the answers to Yes and No?', `This deletes ${lost.map(o => `“${o.text || 'No text yet'}”`).join(', ')}. ${this.whatGoes(lost)}`,
      'Change', change, () => this.type.set(was));
  }

  private whatGoes(options: DraftOption[]): string {
    const followUps = options.some(o => o.questions.length > 0) ? 'Follow-up questions go too. ' : '';
    return followUps + (options.some(o => o.adds.length > 0) ? 'Items that no other answer adds become starter items.' : '');
  }

  // ---- what an answer adds ----

  noteFor(item: DraftItem | 'new'): string {
    const answer = `Added when “${this.answer()!.text || 'this answer'}” is selected`;
    const others = item === 'new' ? 0 : answersAdding(this.store.content()!, item.id).length - 1;
    return others > 0 ? `${answer}, and by ${others === 1 ? 'one other answer' : others + ' other answers'}. A change here is a change there too.` : answer + '.';
  }

  saveItem(item: DraftItem): void {
    const isNew = this.editing() === 'new';
    this.store.change(content => withItem(content, item));
    if (isNew) this.changeAnswer({ adds: [...this.answer()!.adds, item.id] });
    this.editing.set(null);
  }

  addItems(ids: string[]): void {
    this.changeAnswer({ adds: [...this.answer()!.adds, ...ids] });
    this.picking.set(false);
  }

  /** Taking it from its last answer would quietly give it to every project, so that asks first. */
  removeItem(item: DraftItem): void {
    if (answersAdding(this.store.content()!, item.id).length > 1) this.dropFromAnswer(item);
    else this.removing.set(item);
  }

  dropFromAnswer(item: DraftItem): void {
    this.changeAnswer({ adds: this.answer()!.adds.filter(id => id !== item.id) });
    this.removing.set(null);
  }

  deleteItem(item: DraftItem): void {
    this.store.change(content => withoutItem(content, item.id));
    this.removing.set(null);
  }

  addFollowUp(type: AnswerType): void {
    const question = newDraftQuestion(type);
    this.changeAnswer({ questions: [...this.answer()!.questions, question] });
    this.raising.set(false);
    void this.router.navigate(['/domains', this.store.draft()!.key, 'edit', 'questions', question.id]);
  }

  private confirm(header: string, message: string, acceptLabel: string, accept: () => void, reject?: () => void): void {
    this.confirmation.confirm({
      header, message, acceptLabel, rejectLabel: 'Cancel', acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true }, accept, reject,
    });
  }

  private find(selector: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(selector);
  }

  private focusAnswer(): void {
    afterNextRender(() => this.find('[data-testid="draft-answer-text"]')?.focus(), { injector: this.injector });
  }
}
