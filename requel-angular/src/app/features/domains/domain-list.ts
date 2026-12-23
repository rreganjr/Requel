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
import { ButtonModule } from '@openng/optimus-ui/button';
import { AuthService } from '../../core/auth.service';
import { RouterLink } from '@angular/router';
import { DomainService } from '../../core/domain.service';
import { DomainSummaryDto } from '../../models/domain';
import { AppCardComponent } from '../../shared/app-card';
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
  imports: [ListPageComponent, AppCardComponent, SubmitErrorComponent, RouterLink, ButtonModule],
  template: `
    <app-list-page title="Domains" layout="open" [showSearch]="false" data-testid="domains"
                   description="A domain is a starter for a project: goals, actors, stories, use cases and glossary terms, and questions whose answers each add more of them.">
      <app-submit-error [message]="errorMessage()" testid="domains-error"
                        [retryable]="errorMessage() != null" (retry)="load()" />
      @if (!loading() && domains().length === 0 && errorMessage() == null) {
        <p class="ws-empty" data-testid="domains-empty">No domains are loaded. A system
          administrator loads one from a domain file.</p>
      }
      @if (domains().length) {
      <app-card><ul class="domain-list">
        @for (d of domains(); track d.key) {
          <li [attr.data-testid]="'domain-' + d.key">
            <a [routerLink]="['/domains', d.key]" class="name"
               [attr.data-testid]="'domain-link-' + d.key">{{ d.name }}</a>
            <span class="meta">{{ d.key }} · version {{ d.version }} · {{ d.entityCount }}
              {{ d.entityCount === 1 ? 'entity' : 'entities' }} · {{ d.questionCount }}
              {{ d.questionCount === 1 ? 'question' : 'questions' }}</span>
            @if (d.hidden) {
              <span class="hidden-tag" [attr.data-testid]="'domain-hidden-' + d.key">Hidden: not
                offered for new projects</span>
            }
            @if (d.description) {
              <p class="description">{{ d.description }}</p>
            }
            @if (isAdmin()) {
              <!-- #516: a system administrator hides a domain from new projects, or shows it -->
              <p-button [label]="d.hidden ? 'Show' : 'Hide'" size="small" [text]="true"
                        [loading]="toggling() === d.key" class="toggle"
                        [attr.data-testid]="'domain-toggle-' + d.key"
                        (onClick)="toggleHidden(d)" />
            }
          </li>
        }
      </ul></app-card>
      }
    </app-list-page>
  `,
  styles: [`
    .ws-empty { color: var(--p-text-secondary-color); }
    .domain-list { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 1rem; }
    .domain-list li { display: flex; flex-direction: column; gap: 0.25rem; }
    .name { font-weight: 600; }
    .meta { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .description { margin: 0; }
    .hidden-tag { color: var(--p-text-muted-color); font-size: 0.875rem; font-style: italic; }
    .toggle { align-self: flex-start; }
  `]
})
export class DomainListComponent implements OnInit {
  readonly domains = signal<DomainSummaryDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly toggling = signal<string | null>(null);
  private readonly domainService = inject(DomainService);
  private readonly authService = inject(AuthService);
  /** #516: hiding a domain is a system administrator's. */
  readonly isAdmin = computed(() =>
    this.authService.user()?.roles?.includes('SystemAdminUserRole') ?? false);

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

  /** #516: hide a domain from new projects, or show it again. */
  async toggleHidden(domain: DomainSummaryDto): Promise<void> {
    this.toggling.set(domain.key);
    this.errorMessage.set(null);
    try {
      const result = await this.domainService.setHidden(domain.key, !domain.hidden);
      if (!result.success) {
        this.errorMessage.set(result.error ?? 'The domain could not be changed.');
        return;
      }
      this.domains.update(list => list.map(d => d.key === domain.key ? { ...d, hidden: !domain.hidden } : d));
    } finally {
      this.toggling.set(null);
    }
  }
}
