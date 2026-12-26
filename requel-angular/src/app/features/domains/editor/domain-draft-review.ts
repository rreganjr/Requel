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
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DomainService } from '../../../core/domain.service';
import { AffectedAnswer, AnswerDecision, ChangeAction, DomainDraftReviewDto, ItemChange, QuestionChange, draftItemType, placedQuestions }
  from '../../../models/domain-draft';
import { AppTagComponent } from '../../../shared/app-tag';
import { ErrorStateComponent } from '../../../shared/error-state';
import { LoadingStateComponent } from '../../../shared/loading-state';
import { PageHeaderComponent } from '../../../shared/page-header';
import { DomainDraftNoticesComponent } from './domain-draft-notices';
import { DomainDraftStore } from './domain-draft-store';

const ACTIONS: Record<ChangeAction, { label: string; tone: 'success' | 'info' | 'danger' }> = {
  ADDED: { label: 'New', tone: 'success' }, CHANGED: { label: 'Changed', tone: 'info' }, REMOVED: { label: 'Deleted', tone: 'danger' },
};

/**
 * #646: what publishing the saved draft does, at /domains/:key/edit/publish: what still has to be fixed, the
 * answers projects have open questions about, each with a decision to make, and every change.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-draft-review',
  standalone: true,
  imports: [RouterLink, ButtonModule, AppTagComponent, ErrorStateComponent, LoadingStateComponent, PageHeaderComponent, DomainDraftNoticesComponent],
  template: `
    @if (store.draft(); as draft) {
      <article data-testid="domain-draft-review">
        <a class="rq-action-link" [routerLink]="edit(draft.key)" data-testid="draft-review-back">
          <i class="pi pi-arrow-left" aria-hidden="true"></i> Edit domain</a>
        <header class="head">
          <div class="rq-display">
            <app-page-header title="Review & publish" />
            <p class="rq-display-text versions" data-testid="draft-review-versions">{{ store.content()!.name || draft.name }}: version {{ draft.loadedVersion }}
              <i class="pi pi-arrow-right" aria-hidden="true"></i><span class="rq-visually-hidden">to</span> version {{ draft.nextVersion }}</p>
          </div>
          <p-button [label]="'Publish version ' + draft.nextVersion" icon="pi pi-check" [loading]="store.working() === 'publish'"
                    [disabled]="!ready()" data-testid="draft-publish" (onClick)="publish()" />
        </header>
        <app-domain-draft-notices />
        @if (review(); as r) {
          @if (r.draft.problems.length > 0) {
            <section class="rq-panel" aria-labelledby="review-problems" data-testid="draft-review-problems">
              <h2 id="review-problems" class="rq-heading">Fix before publishing</h2>
              <ul>
                @for (problem of r.draft.problems; track $index) {
                  <li>{{ problem.message }}
                    @if (problem.questionId) { <a [routerLink]="[...edit(draft.key), 'questions', problem.questionId]">Open the question</a> }</li>
                }
              </ul>
            </section>
          }
          @if (r.affected.length > 0) {
            <section class="rq-panel" aria-labelledby="review-affected" data-testid="draft-review-affected">
              <h2 id="review-affected" class="rq-heading">Questions projects haven't answered yet</h2>
              <p>These answers change, and projects are still being asked. Say what happens there.</p>
              @for (answer of r.affected; track answer.ref) {
                <fieldset class="rq-fieldset affected" [attr.data-testid]="'draft-affected-' + $index">
                  <legend>“{{ answer.answer }}” in “{{ answer.question }}”</legend>
                  <p>{{ whatChanged(answer) }} It's open in {{ answer.projects === 1 ? 'one project' : answer.projects + ' projects' }}.</p>
                  @if (answer.canKeep) {
                    <label><input type="radio" [name]="'affected-' + $index" [checked]="decisions()[answer.ref] === 'KEEP'" (change)="decide(answer, 'KEEP')"
                                  data-testid="draft-keep" /> It means the same. Choosing it there does what this version says.</label>
                  }
                  <label><input type="radio" [name]="'affected-' + $index" [checked]="decisions()[answer.ref] === 'RETIRE'" (change)="decide(answer, 'RETIRE')"
                                data-testid="draft-retire" /> {{ answer.canKeep ? 'It’s a different answer. ' : '' }}Those projects can’t choose the old one any more.</label>
                </fieldset>
              }
            </section>
          }
          <section class="rq-panel" aria-labelledby="review-changes" data-testid="draft-review-changes">
            <h2 id="review-changes" class="rq-heading">Changes</h2>
            @if (nothing()) { <p>Nothing has changed since version {{ draft.loadedVersion }}.</p> }
            @if (r.changes.details.length > 0) {
              <h3 class="rq-subheading">Details</h3>
              <ul><li>The {{ r.changes.details.join(' and ') }} changed.</li></ul>
            }
            @if (r.changes.items.length > 0) {
              <h3 class="rq-subheading">Items</h3>
              <ul>
                @for (item of r.changes.items; track item.id) {
                  <li class="change"><app-tag [tone]="actions[item.action].tone" [label]="actions[item.action].label" />
                    <div><strong>{{ item.name || 'No name yet' }}</strong>&ngsp;<span class="about">{{ typeOf(item) }}</span>
                      @if (aboutItem(item); as about) { <p>{{ about }}</p> }</div></li>
                }
              </ul>
            }
            @if (r.changes.questions.length > 0) {
              <h3 class="rq-subheading">Questions</h3>
              <ul>
                @for (question of r.changes.questions; track question.id) {
                  <li class="change"><app-tag [tone]="actions[question.action].tone" [label]="actions[question.action].label" />
                    <div><strong>{{ question.text || 'No text yet' }}</strong>
                      @for (line of aboutQuestion(question); track $index) { <p>{{ line }}</p> }</div></li>
                }
              </ul>
            }
          </section>
          <p class="after">Version {{ draft.loadedVersion }} stays in use until this one is published. Projects that have the domain keep what they
            have, and are offered the update under Project Domains.</p>
        } @else if (error()) {
          <app-error-state message="Failed to load the review." (retry)="load()" testid="draft-review-error" />
        } @else { <app-loading-state label="Loading the review…" [lines]="6" testid="draft-review-loading" /> }
      </article>
    }
  `,
  styles: [`
    article { display: grid; gap: var(--rq-space-4); grid-template-columns: minmax(0, 1fr); }
    article > .rq-action-link { justify-self: start; }
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--rq-space-3) var(--rq-space-6); }
    .versions .pi { font-size: 0.8em; }
    section { display: grid; gap: var(--rq-space-3); grid-template-columns: minmax(0, 1fr); padding: var(--rq-space-4); overflow-wrap: anywhere; }
    .affected { padding-top: var(--rq-space-3); border-top: 1px solid var(--rq-card-border); }
    .affected legend { float: left; width: 100%; font-weight: var(--rq-font-weight-bold); }
    .affected legend + * { clear: both; }
    .affected label { display: flex; align-items: baseline; gap: var(--rq-space-2); min-height: 2rem; padding-top: var(--rq-space-1); }
    .affected input { flex: none; accent-color: var(--p-primary-color); }
    li + li { margin-top: var(--rq-space-2); }
    .change { display: grid; grid-template-columns: 6rem minmax(0, 1fr); align-items: baseline; gap: var(--rq-space-2); }
    .change app-tag { justify-self: start; }
    .about, .change p, .affected p, .after { color: var(--p-text-secondary-color); }
    @media (max-width: 40rem) { .change { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class DomainDraftReviewComponent {
  readonly store = inject(DomainDraftStore);
  private readonly service = inject(DomainService);
  private readonly router = inject(Router);
  readonly actions = ACTIONS;

  readonly review = signal<DomainDraftReviewDto | null>(null);
  readonly error = signal(false);
  readonly decisions = signal<Record<string, AnswerDecision>>({});

  readonly nothing = computed(() => {
    const changes = this.review()?.changes;
    return !!changes && changes.details.length + changes.items.length + changes.questions.length === 0;
  });
  readonly ready = computed(() => {
    const review = this.review();
    return !!review && !this.store.working() && !this.store.outdated() && !this.nothing() && review.draft.revision !== null
      && review.draft.problems.length === 0 && review.affected.every(a => this.decisions()[a.ref]);
  });

  constructor() {
    void this.load();
  }

  edit(key: string): string[] {
    return ['/domains', key, 'edit'];
  }

  async load(): Promise<void> {
    this.error.set(false);
    try {
      this.review.set(await this.service.reviewDraft(this.store.draft()!.key));
    } catch {
      this.error.set(true);
    }
  }

  decide(answer: AffectedAnswer, decision: AnswerDecision): void {
    this.decisions.update(all => ({ ...all, [answer.ref]: decision }));
  }

  async publish(): Promise<void> {
    const key = this.store.draft()!.key;
    const version = await this.store.publish(this.decisions());
    if (version !== null) {
      await this.router.navigate(['/domains', key], { state: { publishedVersion: version } });
    } else {
      // it may have been refused for something new, such as a project that got the question meanwhile
      await this.load();
    }
  }

  whatChanged(answer: AffectedAnswer): string {
    if (answer.newAnswer === null && answer.newQuestion === null) return 'The draft deletes this answer.';
    if (!answer.canKeep) return 'This answer has no id in its file, so it was known by its place, which has another answer now.';
    return answer.newAnswer !== answer.answer
      ? `It now says “${answer.newAnswer ?? ''}”${answer.newQuestion !== answer.question ? ` in “${answer.newQuestion ?? ''}”` : ''}.`
      : `The question now says “${answer.newQuestion ?? ''}”.`;
  }

  typeOf(item: ItemChange): string {
    return draftItemType(item.type).label;
  }

  aboutItem(item: ItemChange): string {
    const parts = [
      item.previousName ? `Was “${item.previousName}”.` : '',
      item.fields.filter(f => f !== 'name').length > 0 ? `Changed: ${item.fields.filter(f => f !== 'name').join(', ')}.` : '',
      item.place === 'STARTER' ? (item.action === 'ADDED' ? 'A starter item.' : 'Now a starter item, which every project gets.')
        : item.place === 'ANSWER' ? (item.action === 'ADDED' ? 'Comes with an answer.' : 'No longer a starter item. It comes with an answer.') : '',
    ];
    return parts.filter(Boolean).join(' ');
  }

  /** #647: whether it is answered in writing, and what for. */
  private aboutOpenText(question: QuestionChange): string {
    if (question.action === 'REMOVED') return '';
    const openText = placedQuestions(this.review()!.draft.content.questions).find(p => p.question.id === question.id)?.question.openText;
    const typeChanged = question.fields.includes('answer type');
    if (!openText) return typeChanged ? 'It has answers to choose from now.' : '';
    const use = openText.fills ? 'can fill a stakeholder’s name' : 'is only kept with the question';
    return question.action === 'ADDED' || typeChanged ? `It’s answered in writing, and the answer ${use}.`
      : question.fields.includes('use of the answer') ? `Its answer ${use} now.` : '';
  }

  aboutQuestion(question: QuestionChange): string[] {
    const lines = [
      question.previousText ? `Was “${question.previousText}”.` : '',
      question.fields.includes('severity') ? 'Its severity changed.' : '',
      question.fields.includes('place') ? 'Another answer raises it now, or none.' : '',
      this.aboutOpenText(question),
    ];
    for (const answer of question.answers) {
      const adds = answer.adds.length > 0 ? ` adds ${answer.adds.join(', ')}` : '';
      const drops = answer.drops.length > 0 ? ` no longer adds ${answer.drops.join(', ')}` : '';
      const effects = [adds, drops].filter(Boolean).join(' and');
      lines.push(answer.action === 'REMOVED' ? `The answer “${answer.text}” is deleted.`
        : answer.action === 'ADDED' ? `New answer “${answer.text}”${adds ? ', which' + adds : ''}.`
        : `The answer “${answer.text}”${answer.previousText ? ` was “${answer.previousText}”${effects ? ', and now' + effects : ''}` : effects}.`);
    }
    return lines.filter(Boolean);
  }
}
