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
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomainService } from '../../../core/domain.service';
import { DomainDto } from '../../../models/domain';
import { ErrorStateComponent } from '../../../shared/error-state';
import { LoadingStateComponent } from '../../../shared/loading-state';
import { DomainPreviewComponent } from '../domain-preview';
import { DomainDraftStore } from './domain-draft-store';

/** #646: the saved draft as the domain's page will show it, at /domains/:key/edit/preview. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-draft-preview',
  standalone: true,
  imports: [RouterLink, DomainPreviewComponent, ErrorStateComponent, LoadingStateComponent],
  template: `
    <div data-testid="domain-draft-preview">
      <a class="rq-action-link back" [routerLink]="['/domains', store.draft()!.key, 'edit']" data-testid="draft-preview-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Edit domain</a>
      @if (domain(); as preview) {
        @if (store.problems().length > 0) {
          <p class="rq-strip problems" data-testid="draft-preview-problems">This draft isn't ready to publish. Its review lists what's missing.</p>
        }
        <app-domain-preview [domain]="preview" note="A preview of the draft. A project will get the starter items when the domain is added, and answer the questions in" />
      } @else if (error()) {
        <app-error-state message="Failed to load the preview." (retry)="load()" testid="draft-preview-error" />
      } @else { <app-loading-state label="Loading the preview…" [lines]="6" testid="draft-preview-loading" /> }
    </div>
  `,
  styles: ['.back { margin-bottom: var(--rq-space-3); } .problems { margin: 0 0 var(--rq-space-4); }'],
})
export class DomainDraftPreviewComponent {
  readonly store = inject(DomainDraftStore);
  private readonly service = inject(DomainService);
  readonly domain = signal<DomainDto | null>(null);
  readonly error = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(false);
    try {
      this.domain.set(await this.service.previewDraft(this.store.draft()!.key));
    } catch {
      this.error.set(true);
    }
  }
}
