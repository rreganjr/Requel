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
import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { DomainService } from '../../core/domain.service';
import { DomainSummaryDto, ProjectDomainDto } from '../../models/domain';

/**
 * #516: the project overview's Domains panel: the domains added to the project, each with its
 * version, "update available" when the server has a later one, and "not loaded" when it has none
 * (a project imported from another server). Add domain copies a domain's base set and raises its
 * first questions; it needs Annotation[Edit] (and Edit on what the domain adds, checked by the
 * server). Adding a domain the project has at an earlier version brings it up to date.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-domains-panel',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, SelectModule],
  template: `
    <section aria-labelledby="domains-title" class="ws-panel" data-testid="workspace-domains">
      <h2 id="domains-title" class="ws-panel-title">Domains</h2>
      @if (domains().length === 0) {
        <p class="ws-empty" data-testid="workspace-domains-empty">No domains added.</p>
      } @else {
        <ul class="ws-domains">
          @for (d of domains(); track d.key) {
            <li [attr.data-testid]="'workspace-domain-' + d.key">
              @if (d.loadedVersion != null) {
                <a [routerLink]="['/domains', d.key]">{{ d.name }}</a>
              } @else {
                <span>{{ d.name }}</span>
              }
              <span class="ws-meta">version {{ d.version }}</span>
              @if (d.loadedVersion == null) {
                <span class="ws-meta" [attr.data-testid]="'workspace-domain-missing-' + d.key">· not
                  loaded on this server</span>
              } @else if (d.loadedVersion > d.version) {
                <span class="ws-meta" [attr.data-testid]="'workspace-domain-update-' + d.key">· version
                  {{ d.loadedVersion }} available</span>
                @if (canEdit() && !d.hidden) {
                  <p-button label="Update" size="small" [text]="true" [loading]="adding() === d.key"
                            [attr.data-testid]="'workspace-domain-apply-update-' + d.key"
                            (onClick)="add(d.key)" />
                }
              }
            </li>
          }
        </ul>
      }
      @if (canEdit() && addable().length > 0) {
        @if (picking()) {
          <label for="domain-pick" class="ws-label">Domain</label>
          <p-select inputId="domain-pick" [options]="addable()" optionLabel="name" optionValue="key"
                    [ngModel]="choice()" (ngModelChange)="choice.set($event)"
                    placeholder="Choose a domain" data-testid="workspace-domain-pick" />
          <div class="ws-actions-row">
            <p-button label="Add" size="small" [disabled]="!choice()" [loading]="adding() != null"
                      data-testid="workspace-domain-add-confirm" (onClick)="add(choice()!)" />
            <p-button label="Cancel" size="small" severity="secondary" [outlined]="true"
                      data-testid="workspace-domain-add-cancel" (onClick)="picking.set(false)" />
          </div>
        } @else {
          <p-button label="Add domain" icon="pi pi-plus" size="small" [outlined]="true"
                    data-testid="workspace-domain-add" (onClick)="picking.set(true)" />
        }
      }
      <div role="status" aria-live="polite">
        @if (message()) {
          <p class="ws-meta" data-testid="workspace-domain-message">{{ message() }}</p>
        }
      </div>
      @if (error()) {
        <p class="ws-error" role="alert" data-testid="workspace-domain-error">{{ error() }}</p>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .ws-panel {
      height: 100%; box-sizing: border-box; display: flex; flex-direction: column;
      gap: var(--rq-space-2);
      padding: var(--rq-card-pad); background: var(--rq-card-bg);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-card-radius);
      box-shadow: var(--rq-card-shadow);
    }
    .ws-panel-title { margin: 0; font-size: var(--rq-font-size-lg); }
    .ws-domains { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column;
      gap: var(--rq-space-1); }
    .ws-meta, .ws-empty { color: var(--rq-text-muted); font-size: var(--rq-font-size-sm); }
    .ws-label { display: block; font-weight: 600; }
    .ws-actions-row { display: flex; gap: var(--rq-space-2); }
    .ws-error { color: var(--rq-field-error-fg); margin: 0; }
  `]
})
export class ProjectDomainsPanelComponent implements OnChanges {
  readonly projectName = input.required<string>();
  readonly canEdit = input(false);
  /** After a domain is added: its questions are new open issues. */
  readonly changed = output<void>();

  readonly domains = signal<ProjectDomainDto[]>([]);
  readonly available = signal<DomainSummaryDto[]>([]);
  readonly picking = signal(false);
  readonly choice = signal<string | null>(null);
  readonly adding = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  /** Loaded, shown domains the project hasn't. */
  readonly addable = computed(() => {
    const have = new Set(this.domains().map(d => d.key));
    return this.available().filter(d => !d.hidden && !have.has(d.key));
  });

  private readonly domainService = inject(DomainService);

  ngOnChanges(): void {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const [mine, all] = await Promise.all([
        this.domainService.projectDomains(this.projectName()),
        this.domainService.list(),
      ]);
      this.domains.set(mine);
      this.available.set(all);
    } catch {
      this.error.set('Failed to load the project\'s domains.');
    }
  }

  async add(key: string): Promise<void> {
    this.adding.set(key);
    this.error.set(null);
    this.message.set(null);
    try {
      const result = await this.domainService.add(this.projectName(), key);
      if (!result.success) {
        this.error.set(result.error ?? 'The domain could not be added.');
        return;
      }
      const r = result.entity;
      if (r) {
        this.message.set(r.outcome === 'UNCHANGED'
          ? `${r.name} is already at version ${r.version}.`
          : `Added ${r.name} version ${r.version}: ${r.created} new, ${r.linked} matched, `
            + `${r.questionsRaised} ${r.questionsRaised === 1 ? 'question' : 'questions'} to answer.`);
      }
      this.picking.set(false);
      this.choice.set(null);
      await this.load();
      this.changed.emit();
    } finally {
      this.adding.set(null);
    }
  }
}
