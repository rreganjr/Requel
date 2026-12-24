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
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { PageHeaderComponent } from '../../shared/page-header';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { LoadingStateComponent } from '../../shared/loading-state';
import { EmptyStateComponent } from '../../shared/empty-state';
import { AppTagComponent } from '../../shared/app-tag';
import { isNetworkError } from '../../core/command.service';
import { DocumentImportService } from '../../core/document-import.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import {
  ApplyDocumentImportResultDto, IMPORT_ENTITY_TYPES, IMPORT_TYPE_LABELS, ImportCandidateDto, ImportDecision,
  ImportPayload, ImportSessionDto, effectivePayload, isApplied,
} from '../../models/document-import';
import { ReviewEditDialogComponent } from './review-edit-dialog';
import { ReviewInspectorComponent } from './review-inspector';
import {
  candidateOrigin, candidateState, count, isModelItem, isReadyToApply, isToReview, isUnresolved, isUpdate,
  outcomeName, sessionOrigin, typeName,
} from './review-text';

/** One group of the list: the shown candidates of one entity type. */
interface CandidateGroup {
  type: string;
  label: string;
  candidates: ImportCandidateDto[];
}

type FilterKey = 'all' | 'review' | 'updates' | 'inferred' | 'unchanged' | 'applied' | 'resolve';

interface Filter {
  key: FilterKey;
  label: string;
  count: number;
}

/** A decision to save, for one candidate or several. */
interface Change {
  ids: number[];
  decision: ImportDecision;
  edited?: ImportPayload;
}

const APPLY_UNANSWERED = 'The server could not be reached. Reload the page to see what was applied.';

/** How often the page reads an extracting session, besides the stream's nudge. */
export const IMPORT_POLL_MS = 3000;

/**
 * #503: review a document import; #619 redesigned it as a list of candidates beside the selected one.
 * Each candidate is included, edited then included, or excluded, and a type's shown candidates all at
 * once; the server saves each decision as it is made. Apply changes adds or updates the included ones.
 * For a document or a #511 idea the others stay for a later review; a #587 model proposal closes.
 * Discard drops the import.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-document-import-review',
  standalone: true,
  imports: [PageHeaderComponent, SubmitErrorComponent, LoadingStateComponent, EmptyStateComponent, AppTagComponent,
    ButtonModule, ConfirmDialogModule, IconField, InputIcon, InputText, RouterLink, ReviewEditDialogComponent,
    ReviewInspectorComponent],
  providers: [ConfirmationService],
  template: `
    <header class="page-head">
      <div class="rq-display">
        <app-page-header [title]="session()?.mode === 'MODEL' ? 'Review model' : 'Review requirements'" />
        @if (session(); as s) {
          <p class="rq-display-text" data-testid="import-origin">{{ s.sourceTitle }} · {{ origin() }}</p>
        }
      </div>
      <div class="page-actions">
        @if (canEdit() && session() && !result()) {
          <p-button label="Discard" severity="secondary" [text]="true" data-testid="import-discard"
                    (onClick)="confirmDiscard()" />
        }
        <a class="rq-action-link" [routerLink]="['/projects', projectName, 'imports']" data-testid="import-back">
          <i class="pi pi-chevron-left" aria-hidden="true"></i> All imports
        </a>
      </div>
    </header>

    <app-submit-error class="page-error" [message]="errorMessage()" testid="import-review-error"
                      [retryable]="loadFailed()" (retry)="load()" />

    @if (result(); as r) {
      <section class="rq-panel result" data-testid="import-result" aria-labelledby="import-result-title">
        <h2 #resultHeading class="rq-heading" id="import-result-title" tabindex="-1">
          {{ r.created + r.updated > 0 ? 'Changes applied' : 'Nothing was changed' }}</h2>
        <p data-testid="import-result-counts">{{ resultCounts() }}</p>
        @for (g of resultNames(); track g.label) {
          <p><strong>{{ g.label }}:</strong> {{ g.names }}</p>
        }
        @if (resultMessages().length) {
          <ul class="messages">
            @for (c of resultMessages(); track c.id) {
              <li data-testid="import-result-message">
                <strong>{{ typeName(c.entityType) }} “{{ payload(c).name }}”: {{ outcomeName(c.applyStatus!) }}.</strong>
                {{ c.applyMessage }}
              </li>
            }
          </ul>
        }
        @if (r.sessionKept) {
          <p data-testid="import-remaining">
            {{ r.remaining ? count(r.remaining, 'candidate') + (r.remaining === 1 ? ' is' : ' are') : 'Some candidates are' }}
            left to review or resolve.
          </p>
        }
        <div class="result-actions">
          @if (r.sessionKept) {
            <p-button label="Continue review" icon="pi pi-arrow-right" data-testid="import-continue"
                      (onClick)="continueReview()" />
          }
          <a class="p-button" [class.p-button-outlined]="r.sessionKept" [class.p-button-secondary]="r.sessionKept"
             [routerLink]="['/projects', projectName]" data-testid="import-done">Back to project</a>
        </div>
      </section>
    } @else if (loading()) {
      <app-loading-state testid="import-review-loading" />
    } @else if (session(); as s) {
      @if (s.status === 'EXTRACTING') {
        <p class="rq-panel state" role="status" data-testid="import-extracting">
          <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
          <span>{{ s.mode === 'MODEL' ? 'Proposing a model from the requirements.'
            : s.mode === 'PROPOSE' ? 'Drafting requirements from the idea.' : 'Reading the document.' }}
            The candidates appear here when the AI assistant is done.</span>
        </p>
      } @else if (s.status === 'FAILED') {
        <p class="rq-panel state" role="alert" data-testid="import-failed">
          <i class="pi pi-times-circle" aria-hidden="true"></i>
          <span>The {{ s.mode === 'MODEL' ? 'proposal' : s.mode === 'PROPOSE' ? 'draft' : 'extraction' }} failed:
            {{ s.errorSummary ?? 'no reason given' }}. Discard this import and try again.</span>
        </p>
      } @else {
        @for (w of s.warnings; track $index) {
          <p class="warning" data-testid="import-warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ w }}</p>
        }
        @if (s.candidates.length === 0) {
          <p class="rq-panel state" data-testid="import-empty">The assistant found no requirements in this {{ source() }}.</p>
        } @else {
          <div class="review" [class.detail-open]="detailOpen()">
            <div class="list-head">
              <div>
                <h2 #listHeading class="rq-heading" tabindex="-1">Candidates</h2>
                <p class="muted" data-testid="import-summary">{{ toReview() }} to review · {{ s.candidates.length }} total</p>
              </div>
              <p-iconfield class="find">
                <p-inputicon styleClass="pi pi-search" />
                <input pInputText type="search" placeholder="Find a candidate" aria-label="Find a candidate"
                       [value]="search()" (input)="search.set($any($event.target).value)" data-testid="import-find" />
              </p-iconfield>
            </div>
            <div class="columns">
              <section class="rq-panel list" aria-label="Candidates">
                <div class="chips" role="group" aria-label="Show">
                  @for (f of filters(); track f.key) {
                    <button type="button" class="chip" [attr.aria-pressed]="filter() === f.key"
                            [attr.data-testid]="'import-filter-' + f.key" (click)="filter.set(f.key)">{{ f.label }} {{ f.count }}</button>
                  }
                </div>
                @for (g of groups(); track g.type) {
                  <section class="group" [attr.data-testid]="'import-group-' + g.type">
                    <header class="group-head">
                      <h3>{{ g.label }} ({{ g.candidates.length }})</h3>
                      @if (editable() && canDecide(g)) {
                        <button type="button" class="rq-action-link" [attr.data-testid]="'import-accept-all-' + g.type"
                                [attr.aria-label]="'Include all: ' + g.label" (click)="decideAll(g, 'ACCEPTED')">Include all</button>
                        <button type="button" class="rq-action-link" [attr.data-testid]="'import-reject-all-' + g.type"
                                [attr.aria-label]="'Exclude all: ' + g.label" (click)="decideAll(g, 'REJECTED')">Exclude all</button>
                      }
                    </header>
                    <ul>
                      @for (c of g.candidates; track c.id) {
                        <li>
                          <button type="button" class="row" [id]="'import-candidate-' + c.id" data-testid="import-candidate"
                                  [attr.data-candidate]="c.name" [attr.aria-current]="c.id === selected()?.id ? 'true' : null"
                                  (click)="select(c)">
                            <span class="row-text">
                              <span class="row-name">{{ payload(c).name }}</span>
                              <span class="muted">{{ typeName(c.entityType) }} · {{ candidateOrigin(c, s.mode ?? 'EXTRACT') }}</span>
                            </span>
                            <app-tag [tone]="stateOf(c).tone" [label]="stateOf(c).label" data-testid="import-candidate-decision" />
                            <i class="pi pi-chevron-right" aria-hidden="true"></i>
                          </button>
                        </li>
                      }
                    </ul>
                  </section>
                } @empty {
                  <app-empty-state icon="pi-filter-slash" title="No candidates to show" testid="import-no-match"
                                   [message]="search().trim() ? 'None of them matches the text and the filter.' : 'None is left in this filter.'"
                                   [showAction]="true" actionLabel="Show all candidates" (action)="showAll()" />
                }
              </section>
              @if (selected(); as c) {
                <app-review-inspector class="detail" [session]="s" [candidate]="c" [editable]="editable()"
                                      (decide)="decide(c, $event)" (edit)="openEdit(c)" (back)="showList(c)" />
              }
            </div>
          </div>
          @if (decidable()) {
            <section class="rq-strip apply-bar" aria-label="Apply changes" data-testid="import-apply-bar">
              <app-submit-error class="bar-error" [message]="saveError()" testid="import-save-error" [retryable]="true"
                                (retry)="retrySave()" />
              <app-submit-error class="bar-error" [message]="applyError()" testid="import-apply-error" />
              <div class="bar-text">
                <p class="rq-subheading" data-testid="import-apply-preview">{{ preview() }}</p>
                <p class="muted" data-testid="import-apply-hint">{{ applyHint() }}</p>
              </div>
              <p class="saved" role="status" data-testid="import-saved">
                @if (saving() > 0) { Saving… }
                @else if (allSaved()) { <i class="pi pi-check-circle" aria-hidden="true"></i> Decisions saved }
              </p>
              @if (finishable()) {
                <p-button label="Finish review" icon="pi pi-check" [disabled]="saving() > 0" [loading]="applying()"
                          data-testid="import-finish" (onClick)="finish()" />
              } @else {
              <p-button [label]="toApply().length ? 'Apply ' + count(toApply().length, 'change') : 'Apply changes'"
                        icon="pi pi-check" [disabled]="toApply().length === 0 || saving() > 0" [loading]="applying()"
                        data-testid="import-apply" (onClick)="apply()" />
              }
            </section>
          }
        }
      }
    }

    @if (editing(); as c) {
      <app-review-edit-dialog [candidate]="c" [saving]="saving() > 0" [error]="editError()"
                              (save)="saveEdit(c, $event)" (closed)="closeEdit()" />
    }
    <p-confirmDialog />
  `,
  styles: [`
    :host { display: block; }
    p, h3, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .muted { color: var(--p-text-secondary-color); }
    .page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
      gap: var(--rq-space-3) var(--rq-space-4); margin-bottom: var(--rq-space-6); }
    .page-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); }
    .page-error:has(*) { margin-bottom: var(--rq-space-4); }
    .state { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-4); }
    .warning { margin-bottom: var(--rq-space-2); }
    .warning + .review { margin-top: var(--rq-space-6); }

    .result { display: flex; flex-direction: column; gap: var(--rq-space-3); padding: var(--rq-space-6);
      overflow-wrap: anywhere; }
    .messages { display: flex; flex-direction: column; gap: var(--rq-space-2); }
    .messages li { padding-left: var(--rq-space-3); border-left: 3px solid var(--rq-tag-warning-fg); }
    .result-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-top: var(--rq-space-2); }

    .list-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between;
      gap: var(--rq-space-3); margin-bottom: var(--rq-space-3); }
    .find input { width: 100%; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: start; gap: var(--rq-space-4); }
    .chips { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); }
    .chip { min-height: var(--rq-target-comfortable); padding: 0 var(--rq-space-3); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-md); background: var(--rq-card-bg); color: var(--p-text-color); font: inherit;
      font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); cursor: pointer; }
    .chip:hover { border-color: var(--p-primary-color); }
    .chip[aria-pressed='true'] { background: var(--rq-tag-primary-bg); border-color: currentColor; color: var(--rq-tag-primary-fg); }
    .group-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--rq-space-3);
      padding: var(--rq-space-1) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); background: var(--rq-canvas-bg); }
    .group-head h3 { margin-right: auto; font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); }
    .group-head .rq-action-link { font-size: var(--rq-font-size-sm); }
    .row { display: flex; align-items: center; gap: var(--rq-space-3); box-sizing: border-box; width: 100%; min-height: 3.25rem;
      padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-2) calc(var(--rq-space-4) - 3px); border: 0;
      border-top: 1px solid var(--rq-card-border); border-left: 3px solid transparent; background: none; color: var(--p-text-color); font: inherit; text-align: start;
      cursor: pointer; scroll-margin-bottom: 9rem; /* clear of the apply bar */ }
    .row:hover, .row[aria-current] { background: var(--rq-tint-bg); }
    .row:focus-visible { outline-offset: -2px; }
    .row[aria-current] { border-left-color: var(--p-primary-color); }
    .row[aria-current] .row-name { color: var(--p-primary-color); }
    .row-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .row-text > span { display: block; }
    .row-name { font-weight: var(--rq-font-weight-bold); }
    .row .pi { flex: none; font-size: 0.75rem; color: var(--p-text-secondary-color); }

    .apply-bar { position: sticky; bottom: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center;
      gap: var(--rq-space-2) var(--rq-space-4); margin-top: var(--rq-space-4); border: 1px solid var(--rq-card-border); }
    .bar-error { flex: 1 1 100%; }
    .bar-error:not(:has(*)) { display: none; }
    .bar-text { flex: 1 1 16rem; min-width: 0; }
    .saved { color: var(--rq-tag-success-fg); }

    @media (max-width: 64rem) {
      .columns { grid-template-columns: minmax(0, 1fr); }
      .detail-open .list, .detail-open .list-head, .review:not(.detail-open) .detail { display: none; }
      .find { flex: 1 1 100%; }
    }
  `],
})
export class DocumentImportReviewComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(DocumentImportService);
  private readonly permissionService = inject(PermissionService);
  private readonly eventStream = inject(EventStreamService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  projectName = '';
  sessionId = 0;
  readonly session = signal<ImportSessionDto | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly applying = signal(false);
  readonly applyError = signal<string | null>(null);
  /** What the last apply did, shown in place of the review until the user goes on. */
  readonly result = signal<ApplyDocumentImportResultDto | null>(null);
  /** The candidate being edited, as it was when the dialog opened: a reload mustn't undo the typing. */
  readonly editing = signal<ImportCandidateDto | null>(null);
  readonly editError = signal<string | null>(null);

  readonly search = signal('');
  readonly filter = signal<FilterKey>('all');
  private readonly selectedId = signal<number | null>(null);
  /** On a narrow window, whether the selected candidate shows in place of the list. */
  readonly detailOpen = signal(false);

  /** How many decisions are on their way to the server. */
  readonly saving = signal(0);
  /** The decisions the server didn't save, by candidate, until one on that candidate is saved. */
  private readonly unsaved = signal<ReadonlyMap<number, { decision: ImportDecision; reason: string }>>(new Map());

  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));
  readonly origin = computed(() => sessionOrigin(this.session()!));
  /** #511: what the candidates came from, for the page's wording. */
  readonly source = computed(() => {
    const mode = this.session()?.mode;
    return mode === 'PROPOSE' ? 'idea' : mode === 'MODEL' ? 'requirements' : 'document';
  });
  private readonly candidates = computed(() => this.session()?.candidates ?? []);
  readonly decidable = computed(() => {
    const status = this.session()?.status;
    return this.canEdit() && (status === 'READY' || status === 'APPLIED');
  });
  /** Decisions wait while an apply runs: one made meanwhile wouldn't be in it. */
  readonly editable = computed(() => this.decidable() && !this.applying());
  readonly selected = computed(() => this.candidates().find(c => c.id === this.selectedId()));
  readonly toReview = computed(() => this.candidates().filter(isToReview).length);
  /** What Apply changes sends: the included ones that change something, and those to try again. */
  readonly toApply = computed(() => this.candidates().filter(c => isReadyToApply(c) || isUnresolved(c)));
  readonly allSaved = computed(() => this.unsaved().size === 0
    && this.candidates().some(c => c.decision === 'ACCEPTED' || c.decision === 'REJECTED'));
  readonly saveError = computed(() => {
    const failed = [...this.unsaved()];
    if (failed.length === 0) return null;
    const one = failed.length === 1 ? this.candidates().find(c => c.id === failed[0][0]) : undefined;
    return `The decision on ${one ? `“${effectivePayload(one).name}”` : count(failed.length, 'candidate')} wasn't saved: `
      + failed[failed.length - 1][1].reason;
  });

  readonly filters = computed<Filter[]>(() => {
    const model = this.session()?.mode === 'MODEL';
    const all: Filter[] = ([['all', 'All'], ['review', 'To review'], ['updates', 'Updates'],
      ['inferred', model ? 'Invented' : 'Inferred'], ['unchanged', 'Unchanged'], ['resolve', 'To resolve'],
      ['applied', 'Applied']] as [FilterKey, string][])
      .map(([key, label]) => ({ key, label, count: this.candidates().filter(c => this.passes(c, key)).length }));
    return all.filter(f => f.key === 'all' || f.count > 0 || f.key === this.filter());
  });
  readonly groups = computed<CandidateGroup[]>(() => {
    const text = this.search().trim().toLowerCase();
    const shown = this.candidates().filter(c => this.passes(c, this.filter())
      && (!text || [c.name, effectivePayload(c).name, effectivePayload(c).text ?? '']
        .some(value => value.toLowerCase().includes(text))));
    return IMPORT_ENTITY_TYPES
      .map(type => ({ type, label: IMPORT_TYPE_LABELS[type] ?? type, candidates: shown.filter(c => c.entityType === type) }))
      .filter(g => g.candidates.length > 0);
  });

  /** What Apply changes would do, before it is done; the result says what it did. */
  readonly preview = computed(() => {
    const ready = this.candidates().filter(isReadyToApply);
    const updates = ready.filter(isUpdate).length;
    const known = ready.filter(c => isModelItem(c) && c.matchedEntityId != null).length;
    const again = this.candidates().filter(isUnresolved).length;
    const added = ready.length - updates - known;
    const parts = [added && count(added, 'new item'), updates && count(updates, 'update'),
      known && `${known} already in the project`].filter(Boolean);
    if (parts.length) return parts.join(' · ') + ' included' + (again ? ` · ${again} to try again` : '');
    if (again) return `${again} to try again`;
    return this.toReview() ? 'Nothing included yet' : 'Nothing left to apply';
  });
  readonly applyHint = computed(() => {
    if (!this.toApply().length && !this.toReview()) {
      return 'Finishing takes this import off the list. What was applied stays in the project.';
    }
    return this.session()?.mode === 'MODEL'
      ? 'Only included changes are applied, each with a note saying why it was proposed. Applying closes this'
        + ' proposal: anything not included is dropped.'
      : 'Only included changes are applied. You can return to review the rest.';
  });

  readonly resultCounts = computed(() => {
    const r = this.result();
    if (!r) return '';
    const parts = [[r.created, 'added'], [r.updated, 'updated'], [r.unchanged, 'unchanged'], [r.conflicts, 'in conflict'],
      [r.ambiguous, 'with more than one match'], [r.refused, 'not allowed'], [r.failed, 'failed']] as [number, string][];
    return parts.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}`).join(', ') || 'No candidate was applied.';
  });
  readonly resultNames = computed(() => ([['CREATED', 'Added'], ['UPDATED', 'Updated']] as const)
    .map(([status, label]) => ({ label, names: (this.result()?.candidates ?? [])
      .filter(c => c.applyStatus === status).map(c => effectivePayload(c).name).join(', ') }))
    .filter(g => g.names));
  /** The ones that didn't go through, and those that did with something to say. */
  readonly resultMessages = computed(() => (this.result()?.candidates ?? [])
    .filter(c => c.applyStatus && (c.applyMessage || !isApplied(c))));

  readonly payload = effectivePayload;
  readonly typeName = typeName;
  readonly outcomeName = outcomeName;
  readonly candidateOrigin = candidateOrigin;
  readonly stateOf = candidateState;
  readonly count = count;

  private readonly inspector = viewChild(ReviewInspectorComponent);
  private readonly resultHeading = viewChild<ElementRef<HTMLElement>>('resultHeading');
  private readonly listHeading = viewChild<ElementRef<HTMLElement>>('listHeading');

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private subscribed = false;
  /** Decisions go one at a time, so an earlier answer can't put back what a later one changed. */
  private lastSave: Promise<unknown> = Promise.resolve();
  /** Counts the sessions a decision brought back, which are newer than a read begun before them. */
  private saves = 0;

  /**
   * #609: Include only marks a candidate; Apply changes adds it. Leaving with included candidates not
   * applied asks first, so they aren't left behind by someone who thought Include was enough.
   */
  confirmLeave(): boolean {
    const n = this.decidable() && !this.result() ? this.candidates().filter(isReadyToApply).length : 0;
    if (n === 0) return true;
    return confirm(`${count(n, 'included change')} ${n === 1 ? "isn't" : "aren't"} applied yet. The project changes when you`
      + ' choose Apply changes. Your decisions are saved, so you can come back to them. Leave without applying?');
  }

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.sessionId = Number(this.route.snapshot.paramMap.get('id'));
    void this.permissionService.loadForProject(this.projectName);
    void this.load();
    this.eventStream.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(envelope => {
      if (envelope.targetType === 'ImportSession' && envelope.targetId === this.sessionId
          && !this.applying() && !this.result()) {
        void this.load(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.stopPolling();
    if (this.subscribed) {
      void this.eventStream.removeSubscription('ImportSession', this.sessionId);
    }
  }

  async load(skeleton = true): Promise<void> {
    if (skeleton) this.loading.set(true);
    this.loadFailed.set(false);
    const saves = this.saves;
    try {
      const session = await this.service.get(this.projectName, this.sessionId);
      this.errorMessage.set(null);
      if (saves === this.saves) this.show(session);
      if (!this.subscribed) {
        this.subscribed = true;
        void this.eventStream.addSubscription('ImportSession', this.sessionId);
      }
      if (session.status === 'EXTRACTING') {
        this.schedulePoll();
      } else {
        this.stopPolling();
      }
    } catch {
      this.loadFailed.set(true);
      this.errorMessage.set('Failed to load the import. It may have been applied or discarded.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Shows the session, keeping the selected candidate; at first the first one left to do is selected. */
  private show(session: ImportSessionDto): void {
    this.session.set(session);
    if (this.selected()) return;
    const listed = IMPORT_ENTITY_TYPES.flatMap(type => session.candidates.filter(c => c.entityType === type));
    this.selectedId.set((listed.find(isToReview) ?? listed.find(isUnresolved) ?? listed[0])?.id ?? null);
  }

  private passes(c: ImportCandidateDto, filter: FilterKey): boolean {
    switch (filter) {
      case 'review': return isToReview(c);
      case 'updates': return isUpdate(c);
      case 'inferred': return isModelItem(c) ? !!c.invented?.length : !!c.inferred && this.session()?.mode === 'PROPOSE';
      case 'unchanged': return !!c.unchanged && !isApplied(c);
      case 'applied': return isApplied(c);
      case 'resolve': return isUnresolved(c);
      default: return true;
    }
  }

  showAll(): void {
    this.search.set('');
    this.filter.set('all');
    this.focusOnceShown(() => this.listHeading()?.nativeElement);
  }

  select(c: ImportCandidateDto): void {
    this.selectedId.set(c.id);
    this.detailOpen.set(true);
    setTimeout(() => this.inspector()?.focusIfAlone());
  }

  /** On a narrow window: back to the list, at the candidate's row or, if a filter hid it, at the top. */
  showList(c: ImportCandidateDto): void {
    this.detailOpen.set(false);
    this.focusOnceShown(() => this.host.nativeElement.querySelector<HTMLElement>('#import-candidate-' + c.id)
      ?? this.listHeading()?.nativeElement);
  }

  private focusOnceShown(target: () => HTMLElement | undefined): void {
    setTimeout(() => target()?.focus());
  }

  canDecide(g: CandidateGroup): boolean {
    return g.candidates.some(c => !isApplied(c));
  }

  async decide(c: ImportCandidateDto, decision: ImportDecision): Promise<void> {
    // while one is on its way the page shows the decision before it, so that can't tell what is new
    if (c.decision !== decision || this.saving() > 0) await this.saveOrKeep({ ids: [c.id], decision });
  }

  /** Decides the group's shown candidates that aren't applied and aren't decided that way already. */
  async decideAll(g: CandidateGroup, decision: ImportDecision): Promise<void> {
    const ids = g.candidates.filter(c => !isApplied(c) && (c.decision !== decision || this.saving() > 0)).map(c => c.id);
    if (ids.length) await this.saveOrKeep({ ids, decision });
  }

  async retrySave(): Promise<void> {
    const failed = [...this.unsaved()];
    const decisions = [...new Set(failed.map(([, { decision }]) => decision))];
    await Promise.all(decisions.map(decision => this.saveOrKeep(
      { ids: failed.filter(([, f]) => f.decision === decision).map(([id]) => id), decision })));
  }

  /** Saves a decision; one the server doesn't take stays on the page, to try again. */
  private async saveOrKeep(change: Change): Promise<void> {
    const reason = await this.save(change);
    if (!reason) return;
    this.unsaved.update(all => {
      const next = new Map(all);
      change.ids.forEach(id => next.set(id, { decision: change.decision, reason }));
      return next;
    });
  }

  /** Sends a decision and shows the session as the server saved it. Returns why it wasn't, or null. */
  private save(change: Change): Promise<string | null> {
    this.saving.update(n => n + 1);
    const saved = this.lastSave.then(() => this.send(change)).finally(() => this.saving.update(n => n - 1));
    this.lastSave = saved;
    return saved;
  }

  private async send({ ids, decision, edited }: Change): Promise<string | null> {
    try {
      const result = await this.service.decide(this.projectName, this.sessionId, ids, decision, edited);
      if (isNetworkError(result)) return 'the server could not be reached.';
      if (!result.success || !result.entity) return result.error ?? 'the server gave no reason.';
      this.saves++;
      this.show(result.entity);
      this.unsaved.update(all => new Map([...all].filter(([id]) => !ids.includes(id))));
      return null;
    } catch {
      return 'the server could not be reached.';
    }
  }

  openEdit(c: ImportCandidateDto): void {
    this.editError.set(null);
    this.editing.set(c);
  }

  async saveEdit(c: ImportCandidateDto, edited: ImportPayload): Promise<void> {
    this.editError.set(null);
    const reason = await this.save({ ids: [c.id], decision: 'ACCEPTED', edited });
    if (reason) {
      this.editError.set(`The edit wasn't saved: ${reason}`);
    } else {
      this.closeEdit();
    }
  }

  closeEdit(): void {
    this.editing.set(null);
    setTimeout(() => this.inspector()?.focusEdit());
  }

  /**
   * #619: an import keeps what is left to review or resolve. A model proposal is applied as it always
   * was: its session goes, unless something is left in conflict.
   */
  async apply(): Promise<void> {
    if (this.applying()) return;
    this.applying.set(true);
    this.applyError.set(null);
    try {
      const result = this.session()?.mode === 'MODEL'
        ? await this.service.apply(this.projectName, this.sessionId)
        : await this.service.apply(this.projectName, this.sessionId, true);
      if (isNetworkError(result)) {
        this.applyError.set(APPLY_UNANSWERED);
        return;
      }
      if (!result.success || !result.entity) {
        this.applyError.set(result.error ?? 'The changes could not be applied.');
        return;
      }
      this.unsaved.set(new Map());
      this.result.set(result.entity);
      this.focusOnceShown(() => this.resultHeading()?.nativeElement);
      if (result.entity.sessionKept) await this.load(false);
    } catch {
      this.applyError.set(APPLY_UNANSWERED);
    } finally {
      this.applying.set(false);
    }
  }

  /** Everything is applied, excluded or unchanged: an apply with nothing to do ends the import. */
  readonly finishable = computed(() => this.toApply().length === 0 && this.toReview() === 0);

  async finish(): Promise<void> {
    await this.apply();
    const r = this.result();
    if (r && !r.sessionKept) void this.router.navigate(['/projects', this.projectName]);
  }

  /** Back from the result to what is left, starting at the first one to do. */
  continueReview(): void {
    this.result.set(null);
    this.search.set('');
    this.filter.set('all');
    this.detailOpen.set(false);
    this.selectedId.set(null);
    this.show(this.session()!);
    this.focusOnceShown(() => this.listHeading()?.nativeElement);
    void this.load(false);
  }

  confirmDiscard(): void {
    this.confirmationService.confirm({
      header: 'Discard this import?',
      message: this.candidates().some(isApplied)
        ? 'Its candidates and your decisions are deleted. What was applied stays in the project.'
        : 'Its candidates and your decisions are deleted. Nothing in the project changes.',
      acceptLabel: 'Discard',
      rejectLabel: 'Cancel',
      accept: () => void this.discard(),
    });
  }

  async discard(): Promise<void> {
    const result = await this.service.discard(this.projectName, this.sessionId);
    if (!result.success) {
      this.errorMessage.set(result.error ?? 'The import could not be discarded.');
      return;
    }
    this.stopPolling();
    this.session.set(null);
    void this.router.navigate(['/projects', this.projectName, 'imports']);
  }

  private schedulePoll(): void {
    this.stopPolling();
    this.pollTimer = setTimeout(() => void this.load(false), IMPORT_POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
