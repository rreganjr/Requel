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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { DomainService } from '../../core/domain.service';
import { DomainDto, domainEntityCount } from '../../models/domain';
import { ListPageComponent } from '../../shared/list-page';
import { ErrorStateComponent } from '../../shared/error-state';
import { DomainEntitiesComponent } from './domain-entities';
import { DomainQuestionComponent } from './domain-question';

/**
 * #514: one domain, browse-only, at /domains/:key: its base set (what it brings to any project)
 * and its questions as a tree of options and what each adds. Applying it to a project is #515.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-view',
  standalone: true,
  imports: [ListPageComponent, ErrorStateComponent, DomainEntitiesComponent, DomainQuestionComponent],
  template: `
    <app-list-page [title]="domain()?.name ?? key()" eyebrow="Domain" [showSearch]="false"
                   data-testid="domain-view">
      @if (errorMessage(); as message) {
        <app-error-state [message]="message" [retryable]="!notFound()" (retry)="load()"
                         testid="domain-error" />
      }
      @if (domain(); as d) {
        <p class="meta" data-testid="domain-meta">{{ d.key }} · version {{ d.version }}</p>
        @if (d.description) {
          <p class="description">{{ d.description }}</p>
        }
        <section aria-labelledby="domain-base-heading">
          <h2 id="domain-base-heading">Base set</h2>
          <p class="hint">What the domain brings to any project, whatever the answers.</p>
          @if (baseCount() === 0) {
            <p class="ws-empty" data-testid="domain-base-empty">Everything in this domain comes
              with an answer.</p>
          } @else {
            <app-domain-entities [entities]="d.base" testid="domain-base" />
          }
        </section>
        <section aria-labelledby="domain-questions-heading">
          <h2 id="domain-questions-heading">Questions</h2>
          @if (d.questions.length === 0) {
            <p class="ws-empty" data-testid="domain-questions-empty">This domain asks no
              questions.</p>
          } @else {
            <p class="hint">Each answer adds what it lists, and can raise more questions.</p>
            @for (q of d.questions; track q.id) {
              <app-domain-question [question]="q" />
            }
          }
        </section>
      }
    </app-list-page>
  `,
  styles: [`
    .meta { margin: 0 0 0.5rem; color: var(--p-text-muted-color); }
    .description { margin: 0 0 1rem; }
    h2 { font-size: 1.125rem; margin: 1rem 0 0.25rem; }
    .hint { margin: 0 0 0.5rem; color: var(--p-text-muted-color); font-size: 0.875rem; }
    .ws-empty { color: var(--p-text-secondary-color); }
  `]
})
export class DomainViewComponent implements OnInit {
  readonly domain = signal<DomainDto | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly notFound = signal(false);
  readonly key = signal('');
  readonly baseCount = computed(() => {
    const d = this.domain();
    return d ? domainEntityCount(d.base) : 0;
  });
  private readonly route = inject(ActivatedRoute);
  private readonly domainService = inject(DomainService);

  ngOnInit(): void {
    this.key.set(this.route.snapshot?.paramMap?.get('key') ?? '');
    void this.load();
  }

  async load(): Promise<void> {
    this.errorMessage.set(null);
    this.notFound.set(false);
    try {
      this.domain.set(await this.domainService.get(this.key()));
    } catch (e) {
      this.domain.set(null);
      if (e instanceof HttpErrorResponse && e.status === 404) {
        this.notFound.set(true);
        this.errorMessage.set(`No domain has the key "${this.key()}".`);
      } else {
        this.errorMessage.set('Failed to load the domain.');
      }
    }
  }
}
