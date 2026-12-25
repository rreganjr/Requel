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
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AppTagComponent } from './app-tag';
import { RqTone } from './severity';
import { PermissionService } from '../core/permission.service';
import { ReviewService } from '../core/review.service';
import { isNetworkError, isStaleVersion, refusalMessage } from '../core/command.service';
import { CommandResult } from '../models/command';
import { REVIEW_STATUS_LABELS, ReviewDto, ReviewableType, ReviewedEntity } from '../models/review';

/**
 * #501: an entity editor's review status and the actions on it, shown under the editor's header.
 *
 * - The status (Draft, In review, Approved) and, once approved, who approved it and when; a
 *   "Changed since approval" tag when the wording no longer matches what was approved.
 * - Submit for review and Back to draft, for someone with Edit on the type.
 * - Approve (Re-approve when changed) and Revoke approval, for someone with Approve on the type.
 *   Approve is disabled while must-resolve issues are open, and they are listed.
 *
 * Each action sends its command with the editor's current version and emits the returned entity
 * through `changed`, so the editor takes the new version and status without reloading its form.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-status',
  standalone: true,
  imports: [ButtonModule, DatePipe, AppTagComponent],
  template: `
    @if (review(); as r) {
      <section class="review-status" aria-label="Review status" data-testid="review-status">
        <div class="review-status__row">
          <app-tag [tone]="tone()" variant="pill" [label]="statusLabel()" data-testid="review-status-badge" />
          @if (r.changedSinceApproval) {
            <app-tag tone="warning" variant="icon" label="Changed since approval"
                     data-testid="review-status-changed" />
          }
          @if (r.status === 'Approved') {
            <span class="review-status__by" data-testid="review-status-approved-by">
              Approved by {{ r.approvedBy || 'an unknown user' }}@if (r.approvedAt) { on {{ r.approvedAt | date: 'mediumDate' }}}
            </span>
          }
          <span class="review-status__actions">
            @if (canEdit() && r.status === 'Draft') {
              <p-button label="Submit for review" size="small" severity="secondary" [outlined]="true"
                        [disabled]="busy()" data-testid="review-submit" (onClick)="submitForReview()" />
            }
            @if (canEdit() && r.status === 'InReview') {
              <p-button label="Back to draft" size="small" severity="secondary" [text]="true"
                        [disabled]="busy()" data-testid="review-back-to-draft" (onClick)="backToDraft()" />
            }
            @if (canApprove() && (r.status !== 'Approved' || r.changedSinceApproval)) {
              <p-button [label]="r.status === 'Approved' ? 'Re-approve' : 'Approve'" size="small"
                        icon="pi pi-check" [disabled]="busy() || blocked()"
                        [attr.aria-describedby]="blocked() ? 'review-blockers-' + entityId() : null"
                        data-testid="review-approve" (onClick)="approve()" />
            }
            @if (canApprove() && r.status === 'Approved') {
              <p-button label="Revoke approval" size="small" severity="secondary" [text]="true"
                        [disabled]="busy()" data-testid="review-revoke" (onClick)="revoke()" />
            }
          </span>
        </div>
        @if (canApprove() && blocked() && (r.status !== 'Approved' || r.changedSinceApproval)) {
          <div class="review-status__blockers" [id]="'review-blockers-' + entityId()"
               data-testid="review-blockers">
            <p class="review-status__blockers-title">
              Approve is blocked while {{ blockers().length === 1 ? 'this must-resolve issue is' : 'these must-resolve issues are' }} open:
            </p>
            <ul>
              @for (b of blockers(); track b.issueId) {
                <li data-testid="review-blocker">
                  {{ b.text }}@if (b.entityType === 'Step') { <span class="review-status__on"> (on step “{{ b.entityName }}”)</span>}
                </li>
              }
            </ul>
          </div>
        }
        @if (error()) {
          <p class="review-status__error" role="alert" data-testid="review-status-error">{{ error() }}</p>
        }
      </section>
    }
  `,
  styles: [`
    .review-status { display: flex; flex-direction: column; gap: var(--rq-space-2);
      margin-bottom: var(--rq-review-status-gap, var(--rq-space-4)); }
    .review-status__row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .review-status__by { font-size: var(--rq-text-caption-size); color: var(--rq-text-muted-color); }
    .review-status__actions { display: inline-flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-left: auto; }
    .review-status__blockers { font-size: var(--rq-text-caption-size); color: var(--rq-text-muted-color); }
    .review-status__blockers-title { margin: 0; }
    .review-status__blockers ul { margin: var(--rq-space-1) 0 0; padding-left: var(--rq-space-4); }
    .review-status__on { color: var(--rq-text-muted-color); }
    .review-status__error { margin: 0; color: var(--rq-field-error-fg); font-size: var(--rq-text-caption-size); }
  `],
})
export class ReviewStatusComponent {
  private readonly reviewService = inject(ReviewService);
  private readonly permissionService = inject(PermissionService);

  readonly projectName = input.required<string>();
  readonly entityType = input.required<ReviewableType>();
  readonly entityId = input<number | null>(null);
  /** The editor's current version, sent with each command (409 when stale). */
  readonly version = input<number | null>(null);
  readonly review = input<ReviewDto | null | undefined>(null);

  /** The entity the command returned; the editor takes its version and review from it. */
  readonly changed = output<ReviewedEntity>();

  /** #627: both are about the entity shown, so another one in the same page starts without them. */
  readonly busy = linkedSignal({ source: this.entityId, computation: () => false });
  readonly error = linkedSignal<number | null, string | null>({ source: this.entityId, computation: () => null });

  readonly canEdit = computed(() => this.permissionService.canEdit(this.entityType()));
  readonly canApprove = computed(() => this.permissionService.canApprove(this.entityType()));
  readonly blockers = computed(() => this.review()?.blockingIssues ?? []);
  readonly blocked = computed(() => this.blockers().length > 0);
  readonly statusLabel = computed(() => REVIEW_STATUS_LABELS[this.review()?.status ?? 'Draft']);
  readonly tone = computed<RqTone>(() => {
    switch (this.review()?.status) {
      case 'Approved': return 'success';
      case 'InReview': return 'info';
      default: return 'neutral';
    }
  });

  submitForReview(): Promise<void> {
    return this.run(id => this.reviewService.setStatus(this.projectName(), this.entityType(), id,
      this.version(), 'InReview'));
  }

  backToDraft(): Promise<void> {
    return this.run(id => this.reviewService.setStatus(this.projectName(), this.entityType(), id,
      this.version(), 'Draft'));
  }

  approve(): Promise<void> {
    return this.run(id => this.reviewService.approve(this.projectName(), this.entityType(), id,
      this.version()));
  }

  revoke(): Promise<void> {
    return this.run(id => this.reviewService.revoke(this.projectName(), this.entityType(), id,
      this.version()));
  }

  private async run(send: (id: number) => Promise<CommandResult<ReviewedEntity>>): Promise<void> {
    const id = this.entityId();
    if (id == null || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await send(id);
      // Another entity is on the page by now.
      if (id !== this.entityId()) return;
      if (result.success && result.entity) {
        this.changed.emit(result.entity);
      } else if (isStaleVersion(result)) {
        this.error.set('Someone else changed this since you opened it. Reload to see the latest, then try again.');
      } else if (isNetworkError(result)) {
        this.error.set("Couldn't reach the server. Check your connection and try again.");
      } else {
        this.error.set(refusalMessage(result, 'The review status could not be changed.'));
      }
    } finally {
      if (id === this.entityId()) this.busy.set(false);
    }
  }
}
