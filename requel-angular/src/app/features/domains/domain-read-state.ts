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
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { PageHeaderComponent } from '../../shared/page-header';
import { DomainRead } from './domain-read';

/** #644: a page that previews a domain, until it has one to show: loading, or why there is none. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-read-state',
  standalone: true,
  imports: [PageHeaderComponent, ErrorStateComponent, LoadingStateComponent],
  template: `
    @if (!read().domain()) {
      <div class="rq-display title"><app-page-header title="Domain" /></div>
      @if (read().error(); as message) {
        <app-error-state [message]="message" [retryable]="!read().missing()" (retry)="retry.emit()" testid="domain-error" />
      } @else {
        <app-loading-state label="Loading the domain…" testid="domain-loading" [lines]="6" />
      }
    }
  `,
  styles: ['.title { margin-bottom: var(--rq-space-6); }'],
})
export class DomainReadStateComponent {
  readonly read = input.required<DomainRead>();
  readonly retry = output<void>();
}
