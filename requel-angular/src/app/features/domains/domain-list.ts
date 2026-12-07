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
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomainService } from '../../core/domain.service';
import { DomainSummaryDto } from '../../models/domain';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';

/**
 * #514: the domains loaded on the server, at /domains, for anyone signed in. A domain is a project
 * starter; browse one to see what it brings and the questions it asks.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-list',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, RouterLink],
  template: `
    <app-list-page title="Domains" [showSearch]="false" data-testid="domains">
      <p class="intro">A domain is a starter for a project: goals, actors, stories, use cases and
        glossary terms, and questions whose answers each add more of them.</p>
      <app-submit-error [message]="errorMessage()" testid="domains-error"
                        [retryable]="errorMessage() != null" (retry)="load()" />
      @if (!loading() && domains().length === 0 && errorMessage() == null) {
        <p class="ws-empty" data-testid="domains-empty">No domains are loaded. A system
          administrator loads one from a domain file.</p>
      }
      <ul class="domain-list">
        @for (d of domains(); track d.key) {
          <li [attr.data-testid]="'domain-' + d.key">
            <a [routerLink]="['/domains', d.key]" class="name"
               [attr.data-testid]="'domain-link-' + d.key">{{ d.name }}</a>
            <span class="meta">{{ d.key }} · version {{ d.version }} · {{ d.entityCount }}
              {{ d.entityCount === 1 ? 'entity' : 'entities' }} · {{ d.questionCount }}
              {{ d.questionCount === 1 ? 'question' : 'questions' }}</span>
            @if (d.description) {
              <p class="description">{{ d.description }}</p>
            }
          </li>
        }
      </ul>
    </app-list-page>
  `,
  styles: [`
    .intro { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .ws-empty { color: var(--p-text-secondary-color); }
    .domain-list { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 1rem; }
    .domain-list li { display: flex; flex-direction: column; gap: 0.25rem; }
    .name { font-weight: 600; }
    .meta { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .description { margin: 0; }
  `]
})
export class DomainListComponent implements OnInit {
  readonly domains = signal<DomainSummaryDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private readonly domainService = inject(DomainService);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.domains.set(await this.domainService.list());
    } catch {
      this.errorMessage.set('Failed to load the domains.');
    } finally {
      this.loading.set(false);
    }
  }
}
