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
import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { DirtyCheckable } from '../../../core/dirty-check.guard';
import { ErrorStateComponent } from '../../../shared/error-state';
import { LoadingStateComponent } from '../../../shared/loading-state';
import { PageHeaderComponent } from '../../../shared/page-header';
import { DomainDraftStore } from './domain-draft-store';

/**
 * #646: a domain being edited, at /domains/:key/edit, for a system administrator. Its pages (the editor, a
 * question, the preview and the publish review) come and go inside it and share its draft, so moving
 * between them keeps unsaved changes; leaving them all asks.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-draft-shell',
  standalone: true,
  imports: [RouterOutlet, PageHeaderComponent, ErrorStateComponent, LoadingStateComponent],
  providers: [DomainDraftStore],
  template: `
    @if (store.content()) {
      <router-outlet />
    } @else {
      <div class="rq-display title"><app-page-header title="Edit domain" /></div>
      @if (store.loadError(); as message) {
        <app-error-state [message]="message" [retryable]="!store.missing()" (retry)="load()" testid="draft-load-error" />
      } @else {
        <app-loading-state label="Loading the draft…" testid="draft-loading" [lines]="6" />
      }
    }
  `,
  styles: ['.title { margin-bottom: var(--rq-space-6); }'],
})
export class DomainDraftShellComponent implements DirtyCheckable {
  readonly store = inject(DomainDraftStore);
  private key = '';

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.key = params.get('key') ?? '';
      this.load();
    });
  }

  load(): void {
    void this.store.load(this.key);
  }

  hasUnsavedChanges(): boolean {
    return this.store.dirty();
  }

  /** Closing or reloading the tab, which no route guard sees. */
  @HostListener('window:beforeunload', ['$event'])
  onUnload(event: BeforeUnloadEvent): void {
    if (this.store.dirty()) event.preventDefault();
  }
}
