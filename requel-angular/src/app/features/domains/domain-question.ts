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
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { DomainQuestionDto, domainEntityCount } from '../../models/domain';
import { AppTagComponent } from '../../shared/app-tag';
import { issueSeverityTone } from '../../shared/severity';
import { DomainEntitiesComponent } from './domain-entities';

/**
 * #514: one domain question and its options, each with what it adds and the questions it raises
 * (rendered by this component again, one level deeper).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-question',
  standalone: true,
  imports: [AppTagComponent, DomainEntitiesComponent],
  template: `
    <div class="question" [attr.data-testid]="'domain-question-' + question.id">
      <p class="question-text">
        <app-tag [label]="question.severity" [tone]="tone()" />
        <span>{{ question.text }}</span>
      </p>
      <ul class="options">
        @for (option of question.options; track option.id) {
          <li [attr.data-testid]="'domain-option-' + option.id">
            <span class="option-text">{{ option.text }}</span>
            @if (count(option) === 0 && option.questions.length === 0) {
              <span class="adds-nothing">adds nothing</span>
            }
            @if (count(option) > 0) {
              <div class="adds">
                <span class="adds-label">Adds</span>
                <app-domain-entities [entities]="option.adds"
                                     [testid]="'domain-option-' + option.id + '-adds'" />
              </div>
            }
            @for (raised of option.questions; track raised.id) {
              <app-domain-question [question]="raised" />
            }
          </li>
        }
      </ul>
    </div>
  `,
  styles: [`
    .question { margin: 0 0 0.75rem; }
    .question-text { margin: 0 0 0.25rem; display: flex; gap: 0.5rem; align-items: baseline; }
    .options { margin: 0; padding-left: 1.25rem; }
    .options > li { margin: 0 0 0.5rem; }
    .option-text { font-weight: 600; }
    .adds-nothing, .adds-label { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .adds-nothing { margin-left: 0.5rem; }
    .adds { margin: 0.25rem 0 0.25rem 0.5rem; }
  `]
})
export class DomainQuestionComponent {
  @Input({ required: true }) question!: DomainQuestionDto;

  tone() {
    return issueSeverityTone(this.question.severity);
  }

  count(option: DomainQuestionDto['options'][number]): number {
    return domainEntityCount(option.adds);
  }
}
