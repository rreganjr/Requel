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
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AuthService } from '../../core/auth.service';
import { refusalMessage } from '../../core/command.service';
import { DomainService } from '../../core/domain.service';
import { DomainSummaryDto } from '../../models/domain';
import { AppTagComponent } from '../../shared/app-tag';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { EmptyStateComponent } from '../../shared/empty-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { ListPageComponent } from '../../shared/list-page';
import { LoadingStateComponent } from '../../shared/loading-state';
import { listState } from '../../shared/list-state';
import { DomainCountsComponent } from './domain-counts';

/**
 * #514, redesigned in #644: the catalog of domains loaded on the server, at /domains, for anyone signed
 * in. The filter's text is in the URL, so coming back from a preview shows the same ones.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-list',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, ErrorStateComponent, EmptyStateComponent, LoadingStateComponent, AppTagComponent,
    DomainCountsComponent, RouterLink, ButtonModule],
  template: `
    <app-list-page title="Domains" layout="open" data-testid="domains"
                   description="Starting points with shared requirements and questions for your project."
                   [showSearch]="domains().length > 0" searchPlaceholder="Filter domains" [searchText]="list.query()"
                   (search)="list.setQuery($event)">
      <app-submit-error [message]="errorMessage()" testid="domains-action-error" />
      @if (loadError(); as message) {
        <app-error-state [message]="message" (retry)="load()" testid="domains-error" />
      } @else if (loading()) {
        <app-loading-state label="Loading the domains…" testid="domains-loading" [lines]="6" />
      } @else if (domains().length === 0) {
        <app-empty-state icon="pi-box" title="No domains yet" testid="domains-empty"
                         message="A system administrator loads one from a domain file." />
      } @else if (shown().length === 0) {
        <div role="status">
          <app-empty-state icon="pi-search" [title]="'No domains match “' + list.query().trim() + '”'"
                           testid="domains-no-match" />
        </div>
        <div class="clear">
          <p-button label="Clear filter" severity="secondary" [outlined]="true" data-testid="domains-clear-filter"
                    (onClick)="list.setQuery('')" />
        </div>
      }
      <ul class="cards">
        @for (d of shown(); track d.key) {
          <li class="rq-panel card" [attr.data-testid]="'domain-' + d.key">
            <div class="body">
              <div class="head">
                <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-box"></i></span>
                <h2 class="rq-heading">{{ d.name }}</h2>
                <app-tag tone="neutral" [label]="'Version ' + d.version" />
              </div>
              @if (d.description) { <p class="description">{{ d.description }}</p> }
              <app-domain-counts [domain]="d" />
              @if (d.hidden) {
                <p class="hidden-note" [attr.data-testid]="'domain-hidden-' + d.key">Hidden: projects can't add it.</p>
              }
            </div>
            <div class="foot">
              @if (isAdmin()) {
                <!-- #516: a system administrator hides a domain from new projects, or shows it -->
                <p-button [label]="d.hidden ? 'Show' : 'Hide'" severity="secondary" [text]="true"
                          [ariaLabel]="(d.hidden ? 'Show ' : 'Hide ') + d.name" [loading]="toggling() === d.key"
                          [attr.data-testid]="'domain-toggle-' + d.key" (onClick)="toggleHidden(d)" />
              }
              <a class="p-button p-button-outlined preview" [routerLink]="['/domains', d.key]" [queryParams]="previewParams()"
                 [attr.aria-label]="'Preview domain: ' + d.name" [attr.data-testid]="'domain-link-' + d.key">
                Preview domain <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
          </li>
        }
      </ul>
    </app-list-page>
  `,
  styles: [`
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr)); gap: var(--rq-space-4);
      margin: 0; padding: 0; list-style: none; }
    .card { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
    .body { flex: 1; display: flex; flex-direction: column; gap: var(--rq-space-3); padding: var(--rq-space-4); }
    .head { display: flex; align-items: center; gap: var(--rq-space-3); }
    .head h2 { flex: 1; min-width: 0; }
    .description, .hidden-note { margin: 0; color: var(--p-text-secondary-color); }
    .hidden-note { font-style: italic; }
    .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--rq-space-2);
      padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .clear { display: flex; justify-content: center; }
  `],
})
export class DomainListComponent implements OnInit {
  readonly list = listState('domains');
  readonly domains = signal<DomainSummaryDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Why the last hide or show failed. */
  readonly errorMessage = signal<string | null>(null);
  readonly toggling = signal<string | null>(null);
  private readonly domainService = inject(DomainService);
  private readonly authService = inject(AuthService);
  /** #516: hiding a domain is a system administrator's. */
  readonly isAdmin = computed(() =>
    this.authService.user()?.roles?.includes('SystemAdminUserRole') ?? false);

  /** So the preview's way back leads to the same list. */
  readonly previewParams = computed(() => ({ q: this.list.query().trim() || null }));

  readonly shown = computed(() => {
    const text = this.list.query().trim().toLowerCase();
    return this.domains().filter(d => [d.name, d.key, d.description ?? ''].some(s => s.toLowerCase().includes(text)));
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.domains.set(await this.domainService.list());
    } catch {
      this.loadError.set('Failed to load the domains.');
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
        this.errorMessage.set(refusalMessage(result, 'The domain could not be changed.'));
        return;
      }
      this.domains.update(list => list.map(d => d.key === domain.key ? { ...d, hidden: !domain.hidden } : d));
    } finally {
      this.toggling.set(null);
    }
  }
}
