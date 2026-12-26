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
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { DomainOptionDto, DomainQuestionDto, domainEntityGroups } from '../../models/domain';
import { severityLabel } from '../../models/annotation';
import { AppChipComponent } from '../../shared/app-chip';
import { AppTagComponent } from '../../shared/app-tag';
import { issueSeverityTone } from '../../shared/severity';

/**
 * #514, redesigned in #644: a domain's question and its answers. An answer opens to what it adds and
 * the questions it raises, each shown by this component again. Opening one only shows it: a project
 * chooses its answers in Open Issues.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-question',
  standalone: true,
  imports: [AppChipComponent, AppTagComponent],
  template: `
    <div class="question" [class.follow-up]="followUp()" [attr.data-testid]="'domain-question-' + question().id">
      @if (followUp()) { <p class="label">Follow-up question</p> }
      <div class="head">
        @if (followUp()) { <p class="rq-subheading">{{ question().text }}</p> }
        @else { <h3 class="rq-heading">{{ question().text }}</h3> }
        <app-tag [label]="severity()" [tone]="tone()" />
      </div>
      @if (question().openText) {
        <p class="nothing" [attr.data-testid]="'domain-question-' + question().id + '-open-text'">Answered in your own words.
          @if (question().fills) { The answer can name a stakeholder to add. }</p>
      } @else {
      <ul class="answers">
        @for (option of question().options; track option.id) {
          <li [attr.data-testid]="'domain-option-' + option.id">
            <button type="button" class="answer" [attr.aria-expanded]="isOpen(option)"
                    [attr.aria-controls]="isOpen(option) ? panelId(option) : null" (click)="toggle(option)">
              <span>{{ option.text }}</span>
              <i class="pi" [class.pi-chevron-up]="isOpen(option)" [class.pi-chevron-down]="!isOpen(option)" aria-hidden="true"></i>
            </button>
            @if (isOpen(option)) {
              <div class="effects" [id]="panelId(option)">
                @if (adds(option); as items) {
                  @if (items.length > 0) {
                    <p class="label" [id]="panelId(option) + '-adds'">Adds</p>
                    <ul class="adds" [attr.aria-labelledby]="panelId(option) + '-adds'"
                        [attr.data-testid]="'domain-option-' + option.id + '-adds'">
                      @for (item of items; track item.key) {
                        <li>{{ item.name }} <span class="type">{{ item.type }}</span>
                          @for (tag of item.tags; track tag) {
                            <app-chip [label]="tag" [tone]="tag === 'constraint' ? 'warning' : 'neutral'" />
                          }
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="nothing">{{ option.questions.length > 0 ? 'Adds no items.' : 'Adds nothing.' }}</p>
                  }
                }
                @for (raised of option.questions; track raised.id) {
                  <app-domain-question [question]="raised" [followUp]="true" />
                }
              </div>
            }
          </li>
        }
      </ul>
      }
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3);
      margin-bottom: var(--rq-space-3); overflow-wrap: anywhere; }
    .answers { border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-lg); overflow: hidden; }
    .answers > li + li { border-top: 1px solid var(--rq-card-border); }
    .answer { display: flex; justify-content: space-between; align-items: center; gap: var(--rq-space-3); width: 100%;
      min-height: 2.75rem; padding: var(--rq-space-2) var(--rq-space-4); border: 0; background: none; font: inherit;
      font-weight: var(--rq-font-weight-bold); text-align: left; overflow-wrap: anywhere; color: var(--p-text-color);
      cursor: pointer; }
    .answer:hover, .answer[aria-expanded='true'] { background: var(--rq-tint-bg); }
    .answer[aria-expanded='true'] { color: var(--p-primary-color); }
    .answer:focus-visible { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color); outline-offset: -2px; }
    .answer .pi { flex: none; font-size: 0.85em; }
    .effects { display: flex; flex-direction: column; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4) var(--rq-space-4); }
    .label { font-weight: var(--rq-font-weight-bold); }
    .adds { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
      gap: var(--rq-space-1) var(--rq-space-4); overflow-wrap: anywhere; }
    .type, .nothing, .follow-up > .label { color: var(--p-text-secondary-color); }
    .type { margin-left: var(--rq-space-1); }
    .follow-up { margin-top: var(--rq-space-2); padding-top: var(--rq-space-3); border-top: 1px solid var(--rq-card-border); }
  `],
})
export class DomainQuestionComponent {
  readonly question = input.required<DomainQuestionDto>();
  /** Raised by an answer, rather than asked when the domain is added. */
  readonly followUp = input(false);

  readonly severity = computed(() => `${severityLabel(this.question().severity)} severity`);
  readonly tone = computed(() => issueSeverityTone(this.question().severity));
  /** The answer that is open, by its id; none once another question is shown. */
  private readonly open = linkedSignal<DomainQuestionDto, number | null>({ source: this.question, computation: () => null });

  isOpen(option: DomainOptionDto): boolean {
    return this.open() === option.id;
  }

  toggle(option: DomainOptionDto): void {
    this.open.set(this.isOpen(option) ? null : option.id);
  }

  panelId(option: DomainOptionDto): string {
    return `domain-answer-${option.id}`;
  }

  adds(option: DomainOptionDto): { key: string; name: string; type: string; tags: string[] }[] {
    return domainEntityGroups(option.adds).flatMap(group => group.entities.map(e =>
      ({ key: `${group.key}-${e.id}`, name: e.name, type: group.singular, tags: e.tags })));
  }
}
