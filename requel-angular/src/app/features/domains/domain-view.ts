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
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomainPreviewComponent } from './domain-preview';
import { DomainRead } from './domain-read';
import { DomainReadStateComponent } from './domain-read-state';

/** #514, redesigned in #644: a domain in the catalog, at /domains/:key, for anyone signed in to read. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-view',
  standalone: true,
  imports: [RouterLink, DomainReadStateComponent, DomainPreviewComponent],
  template: `
    <div data-testid="domain-view">
      <a class="rq-action-link back" routerLink="/domains" [queryParams]="{ q: params().get('q') }" data-testid="domain-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Domains
      </a>
      <app-domain-read-state [read]="read" (retry)="load()" />
      @if (read.domain(); as domain) {
        <app-domain-preview [domain]="domain"
                            note="A project gets the starter items when the domain is added. It answers the questions in" />
      }
    </div>
  `,
  styles: ['.back { margin-bottom: var(--rq-space-3); }'],
})
export class DomainViewComponent {
  readonly read = new DomainRead();
  private readonly route = inject(ActivatedRoute);
  /** `q` is what the catalog was filtered by, for the way back to it. */
  readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private key = '';

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.key = params.get('key') ?? '';
      this.load();
    });
  }

  load(): void {
    void this.read.load(this.key);
  }
}
