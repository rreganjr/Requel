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
import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { isNetworkError, refusalMessage } from '../../core/command.service';
import { DomainService } from '../../core/domain.service';
import { AddDomainResultDto, DOMAIN_VERSION_CHANGED, ProjectDomainDto } from '../../models/domain';
import { SubmitErrorComponent } from '../../shared/app-submit-error';

/**
 * #644: reviews a newer version of a domain the project has, and applies it: the two versions and what
 * an update does. If the server has another version by the time it is confirmed, nothing is applied and
 * the dialog shows that one to review.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-update-dialog',
  standalone: true,
  imports: [DialogModule, ButtonModule, SubmitErrorComponent],
  // The dialog's own handling of Escape can't be turned off while it is open, so an update would be hidden.
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancel()" [modal]="true" [closable]="!working()"
              [closeOnEscape]="false" [focusOnShow]="true" [header]="'Update ' + domain().name" closeAriaLabel="Close"
              [style]="{ width: '36rem' }" [breakpoints]="{ '640px': '95vw' }">
      <div class="review" data-testid="domain-update-dialog">
        <p class="project">{{ projectName() }}</p>
        <app-submit-error [message]="error()" testid="domain-update-error" />
        <p class="rq-strip versions" data-testid="domain-update-versions">Version {{ domain().version }}
          <i class="pi pi-arrow-right" aria-hidden="true"></i><span class="rq-visually-hidden">to</span>
          Version {{ available() }}</p>
        <ul>
          <li>Adds missing starter items and links or fills gaps in matching items. What you wrote stays as it is.</li>
          <li>New questions and any scenario differences appear in Open Issues.</li>
        </ul>
      </div>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" [disabled]="working()"
                  data-testid="domain-update-cancel" (onClick)="cancel()" />
        <p-button label="Update domain" icon="pi pi-refresh" [loading]="working()"
                  data-testid="domain-update-confirm" (onClick)="update()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .review { display: flex; flex-direction: column; gap: var(--rq-space-3); overflow-wrap: anywhere; }
    p, ul { margin: 0; }
    ul { padding-left: 1.25rem; }
    .project, ul { color: var(--p-text-secondary-color); }
    .versions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2);
      font-weight: var(--rq-font-weight-bold); color: var(--p-primary-color); }
  `],
})
export class DomainUpdateDialogComponent {
  private readonly service = inject(DomainService);

  readonly projectName = input.required<string>();
  readonly domain = input.required<ProjectDomainDto>();
  readonly updated = output<AddDomainResultDto>();
  readonly cancelled = output<void>();

  /** The version under review, which is the only one Update applies. */
  readonly available = linkedSignal<number>(() => this.domain().loadedVersion!);
  readonly working = signal(false);
  readonly error = signal<string | null>(null);

  cancel(): void {
    if (!this.working()) this.cancelled.emit();
  }

  async update(): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    this.error.set(null);
    try {
      const result = await this.service.add(this.projectName(), this.domain().key, this.available());
      if (result.success && result.entity) {
        this.updated.emit(result.entity);
      } else if (result.code === DOMAIN_VERSION_CHANGED) {
        await this.reviewAgain();
      } else {
        this.error.set(isNetworkError(result) ? "Requel didn't get an answer. Try again: it won't be applied twice."
          : refusalMessage(result, "The domain wasn't updated."));
      }
    } finally {
      this.working.set(false);
    }
  }

  private async reviewAgain(): Promise<void> {
    let now: number | null | undefined;
    try {
      now = (await this.service.projectDomains(this.projectName())).find(d => d.key === this.domain().key)?.loadedVersion;
    } catch {
      // said below
    }
    if (now) {
      this.available.set(now);
      this.error.set(`${this.domain().name} changed while you were reviewing it, so nothing was updated. The server now `
        + `has version ${now}. Update to that one instead?`);
    } else {
      this.error.set(`${this.domain().name} changed while you were reviewing it, so nothing was updated. Close this and `
        + 'reload the page to see the version the server has now.');
    }
  }
}
