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
  ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { RqTone } from '../../shared/severity';
import { DocumentImportService } from '../../core/document-import.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import {
  ApplyDocumentImportResultDto, IMPORT_ENTITY_TYPES, IMPORT_STATUS_LABELS, IMPORT_TYPE_LABELS,
  ImportCandidateDto, ImportDecision, ImportPayload, ImportSessionDto, MODEL_ENTITY_TYPES, effectivePayload,
} from '../../models/document-import';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { importStatusTone } from './document-import';

/** One group of the review: the candidates of one entity type. */
interface CandidateGroup {
  type: string;
  label: string;
  candidates: ImportCandidateDto[];
}

/** The fields the edit dialog changes. */
interface EditDraft {
  candidate: ImportCandidateDto;
  name: string;
  text: string;
  primaryActor: string;
  /** A use case's steps, one per line. */
  steps: string;
  /** #587: a container's system. */
  parent: string;
  technology: string;
  external: boolean;
  /** #587: a relationship's use cases, comma separated. */
  useCases: string;
}

/** How often the page reads an extracting session, besides the stream's nudge. */
export const IMPORT_POLL_MS = 3000;

/**
 * #503: review a document import. Candidates are grouped by type; each can be accepted, edited
 * then accepted, or rejected, and a group all at once. One that matches an existing entity shows
 * that entity's text beside the imported one, since applying it updates the entity. Apply creates
 * or updates the accepted ones; Discard drops the import. #511: a session drafted from an idea
 * marks the candidates the model inferred and shows the assumption each rests on. #587: a model
 * proposed from the requirements shows each element's kind, system and technology, each
 * relationship's ends and use cases, and for both the reason, the requirement keys it comes from
 * (flagged when one isn't in the requirements) and what the model invented.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-document-import-review',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, LoadingStateComponent, AppTagComponent, ButtonModule,
    DialogModule, ConfirmDialogModule, InputTextModule, TextareaModule, FormsModule, RouterLink, CheckboxModule],
  providers: [ConfirmationService],
  template: `
    <app-list-page [title]="session()?.sourceTitle ?? 'Import'" [eyebrow]="projectName" [showSearch]="false">
      <div actions class="actions">
        <a class="p-button p-button-text" [routerLink]="['/projects', projectName, 'imports']"
           data-testid="import-back">All imports</a>
        @if (canEdit() && session() && !result()) {
          <p-button label="Discard" icon="pi pi-trash" severity="secondary" [outlined]="true"
                    data-testid="import-discard" (onClick)="confirmDiscard()" />
          @if (reviewable()) {
            <p-button [label]="'Apply ' + acceptedCount() + ' accepted'" icon="pi pi-check"
                      [disabled]="acceptedCount() === 0" [loading]="applying()"
                      data-testid="import-apply" (onClick)="apply()" />
          }
        }
      </div>

      <app-submit-error [message]="errorMessage()" testid="import-review-error" [retryable]="loadFailed()" (retry)="load()" />

      @if (result(); as r) {
        <section class="result" data-testid="import-result" role="status">
          <h2>Applied</h2>
          <p>
            {{ r.created }} created, {{ r.updated }} updated, {{ r.unchanged }} unchanged
            @if (r.conflicts) { , {{ r.conflicts }} in conflict }
            @if (r.ambiguous) { , {{ r.ambiguous }} ambiguous }
            @if (r.refused) { , {{ r.refused }} refused }
            @if (r.failed) { , {{ r.failed }} failed }.
          </p>
          @for (c of r.candidates; track c.id) {
            @if (c.applyMessage) {
              <p class="outcome" data-testid="import-result-message">
                {{ typeLabel(c.entityType) }} "{{ c.name }}": {{ c.applyStatus }}. {{ c.applyMessage }}
              </p>
            }
          }
          @if (!r.sessionKept) {
            <a class="p-button" [routerLink]="['/projects', projectName]" data-testid="import-done">Back to the project</a>
          }
        </section>
      }

      @if (loading()) {
        <app-loading-state testid="import-review-loading" />
      } @else if (session(); as s) {
        @if (s.mode === 'PROPOSE') {
          <p class="hint" data-testid="import-origin">Drafted from an idea. Each candidate quotes the
            idea or is marked inferred, with the assumption it rests on: check those before you
            accept them.</p>
        } @else if (s.mode === 'MODEL') {
          <p class="hint" data-testid="import-origin">Proposed from the requirements. Each element and
            relationship says why it is needed and which requirements it comes from; what the AI
            invented is marked: check those before you accept them. Accepting adds a note with the
            reason to what it creates.</p>
        }
        @if (s.status === 'EXTRACTING') {
          <p class="extracting" role="status" data-testid="import-extracting">
            <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
            {{ s.mode === 'MODEL' ? 'Proposing a model from the requirements.'
              : s.mode === 'PROPOSE' ? 'Drafting requirements from the idea.' : 'Reading the document.' }}
            The candidates appear here when the AI assistant is done.
          </p>
        } @else if (s.status === 'FAILED') {
          <p class="failed" role="alert" data-testid="import-failed">
            The {{ s.mode === 'MODEL' ? 'proposal' : s.mode === 'PROPOSE' ? 'draft' : 'extraction' }} failed: {{ s.errorSummary ?? 'no reason given' }}.
            Discard this import and try again.
          </p>
        } @else {
          <p class="summary" data-testid="import-summary">
            <app-tag [tone]="tone()" [label]="statusLabel()" />
            {{ s.candidateCount }} candidates: {{ s.accepted }} accepted, {{ s.rejected }} rejected,
            {{ s.pending }} to review.
          </p>
          @for (w of s.warnings; track $index) {
            <p class="warning" data-testid="import-warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ w }}</p>
          }
          @if (s.candidateCount === 0) {
            <p class="hint" data-testid="import-empty">The assistant found no requirements in this {{ source() }}.</p>
          }
          @for (g of groups(); track g.type) {
            <section class="group" [attr.data-testid]="'import-group-' + g.type">
              <header class="group-head">
                <h2>{{ g.label }} ({{ g.candidates.length }})</h2>
                @if (canEdit() && reviewable()) {
                  <p-button label="Accept all" [text]="true" size="small" [attr.data-testid]="'import-accept-all-' + g.type"
                            (onClick)="decideAll(g, 'ACCEPTED')" />
                  <p-button label="Reject all" [text]="true" size="small" severity="secondary"
                            [attr.data-testid]="'import-reject-all-' + g.type" (onClick)="decideAll(g, 'REJECTED')" />
                }
              </header>
              @for (c of g.candidates; track c.id) {
                <article class="candidate" [class.rejected]="c.decision === 'REJECTED'"
                         data-testid="import-candidate" [attr.data-candidate]="c.name">
                  <div class="candidate-head">
                    <h3>{{ payload(c).name }}</h3>
                    <app-tag [tone]="decisionTone(c.decision)" [label]="decisionLabel(c.decision)"
                             data-testid="import-candidate-decision" />
                    @if (c.matchedEntityId && c.unchanged) {
                      <app-tag tone="neutral" label="Unchanged" data-testid="import-candidate-unchanged" />
                    } @else if (c.matchedEntityId) {
                      <app-tag tone="info" [label]="isModel(c) ? 'Already in the project' : 'Updates existing'"
                               data-testid="import-candidate-update" />
                    }
                    @if (c.inferred && s.mode === 'PROPOSE') {
                      <app-tag tone="warning" label="Inferred" data-testid="import-candidate-inferred" />
                    }
                    @if (isModel(c) && c.invented?.length) {
                      <app-tag tone="warning" [label]="'Invented: ' + c.invented!.join(', ')"
                               data-testid="import-candidate-invented" />
                    }
                    @if (c.editedPayload) {
                      <app-tag tone="neutral" label="Edited" />
                    }
                    @if (c.applyStatus) {
                      <app-tag [tone]="applyTone(c.applyStatus)" [label]="c.applyStatus" data-testid="import-candidate-outcome" />
                    }
                  </div>
                  @if (c.matchedEntityId && !isModel(c) && !c.unchanged) {
                    <div class="compare" data-testid="import-candidate-compare">
                      <div><span class="label">Now</span><p>{{ c.matchedEntityText || '(no text)' }}</p></div>
                      <div><span class="label">Imported</span><p>{{ payload(c).text || '(no text)' }}</p></div>
                    </div>
                  } @else if (payload(c).text) {
                    <p class="text">{{ payload(c).text }}</p>
                  }
                  @if (payload(c).primaryActor) {
                    <p class="detail">Primary actor: {{ payload(c).primaryActor }}</p>
                  }
                  @if (payload(c).storyType) {
                    <p class="detail">{{ payload(c).storyType }} story</p>
                  }
                  @if (payload(c).steps?.length) {
                    <ol class="steps" data-testid="import-candidate-steps">
                      @for (step of payload(c).steps; track $index) {
                        <li>{{ stepText(c, step.name, step.actorRole) }}</li>
                      }
                    </ol>
                  }
                  @if (payload(c).goals?.length) {
                    <p class="detail">Serves: {{ payload(c).goals!.join(', ') }}</p>
                  }
                  @if (payload(c).actors?.length) {
                    <p class="detail">Also involves: {{ payload(c).actors!.join(', ') }}</p>
                  }
                  @if (c.entityType === 'SolutionElement') {
                    <p class="detail" data-testid="import-candidate-element">
                      {{ payload(c).kind === 'CONTAINER' ? 'Container in ' + (payload(c).parent ?? '?')
                        : payload(c).external ? 'External system' : 'System' }}@if (payload(c).technology) {, {{ payload(c).technology }}}
                    </p>
                  }
                  @if (c.entityType === 'ModelRelationship') {
                    <p class="detail" data-testid="import-candidate-relationship">
                      {{ payload(c).from?.name }} → {{ payload(c).to?.name }}@if (payload(c).technology) {, over {{ payload(c).technology }}}
                    </p>
                    @if (payload(c).useCases?.length) {
                      <p class="detail">Realizes: {{ payload(c).useCases!.join(', ') }}</p>
                    }
                  }
                  @if (c.reason) {
                    <p class="assumption reason" data-testid="import-candidate-reason">
                      <span class="label">Why</span> {{ c.reason }}
                    </p>
                  }
                  @if (isModel(c)) {
                    <p class="sources" data-testid="import-candidate-sources">
                      <span class="label">From</span>
                      @for (k of c.sources ?? []; track k) {
                        <code class="key">{{ k }}</code>
                      } @empty {
                        <span class="muted">no requirement</span>
                      }
                      @if (c.sources?.length && c.sourcesFound === false) {
                        <span class="unfound-note inline" data-testid="import-candidate-unfound">A key isn't
                          in the requirements: check what this really comes from.</span>
                      }
                    </p>
                  }
                  @if (c.assumption) {
                    <p class="assumption" data-testid="import-candidate-assumption">
                      <span class="label">Assumes</span> {{ c.assumption }}
                    </p>
                  }
                  @if (c.sourceExcerpt) {
                    <blockquote [class.unfound]="!c.excerptFound">
                      {{ c.sourceExcerpt }}
                      @if (!c.excerptFound) {
                        <span class="unfound-note" data-testid="import-candidate-unfound">Not found in the
                          {{ source() }}: check that this requirement is really there.</span>
                      }
                    </blockquote>
                  }
                  @if (canEdit() && reviewable() && !done(c)) {
                    <div class="candidate-actions">
                      <p-button label="Accept" size="small" [outlined]="c.decision !== 'ACCEPTED'"
                                data-testid="import-candidate-accept" (onClick)="decide(c, 'ACCEPTED')" />
                      <p-button label="Edit" size="small" severity="secondary" [outlined]="true"
                                data-testid="import-candidate-edit" (onClick)="openEdit(c)" />
                      <p-button label="Reject" size="small" severity="secondary" [outlined]="c.decision !== 'REJECTED'"
                                data-testid="import-candidate-reject" (onClick)="decide(c, 'REJECTED')" />
                    </div>
                  }
                </article>
              }
            </section>
          }
          @if (canEdit() && reviewable() && s.candidateCount > 0) {
            <div class="apply-bar" data-testid="import-apply-bar">
              <span>
                {{ acceptedCount() }} accepted to apply@if (unchangedAccepted()) {, {{ unchangedAccepted() }} unchanged}.
                @if (acceptedCount() > 0) {
                  <span class="hint" data-testid="import-apply-hint">Accepted candidates are created when you click Apply.</span>
                }
              </span>
              <p-button [label]="'Apply ' + acceptedCount() + ' accepted'" icon="pi pi-check"
                        [disabled]="acceptedCount() === 0" [loading]="applying()"
                        data-testid="import-apply-sticky" (onClick)="apply()" />
            </div>
          }
        }
      }
    </app-list-page>

    @if (edit(); as d) {
      <p-dialog [visible]="true" (visibleChange)="!$event && edit.set(null)" [modal]="true" [focusOnShow]="true"
                header="Edit, then accept" closeAriaLabel="Close" [style]="{ width: '36rem' }">
        <form (ngSubmit)="saveEdit(d)" data-testid="import-edit-dialog">
          <app-submit-error [message]="editError()" testid="import-edit-error" />
          @if (d.candidate.entityType !== 'ModelRelationship') {
            <div class="field">
              <label for="import-edit-name">Name</label>
              <input id="import-edit-name" name="name" pInputText [(ngModel)]="d.name" maxlength="255"
                     data-testid="import-edit-name" />
            </div>
          }
          <div class="field">
            <label for="import-edit-text">{{ d.candidate.entityType === 'Actor' || isModel(d.candidate) ? 'Description' : 'Text' }}</label>
            <textarea id="import-edit-text" name="text" pTextarea rows="4" [(ngModel)]="d.text"
                      data-testid="import-edit-text"></textarea>
          </div>
          @if (d.candidate.entityType === 'UseCase' || d.candidate.entityType === 'Story') {
            <div class="field">
              <label for="import-edit-actor">Primary actor</label>
              <input id="import-edit-actor" name="primaryActor" pInputText [(ngModel)]="d.primaryActor"
                     data-testid="import-edit-actor" />
            </div>
          }
          @if (d.candidate.entityType === 'SolutionElement' && payload(d.candidate).kind === 'CONTAINER') {
            <div class="field">
              <label for="import-edit-parent">System</label>
              <input id="import-edit-parent" name="parent" pInputText [(ngModel)]="d.parent"
                     data-testid="import-edit-parent" />
            </div>
          }
          @if (isModel(d.candidate)) {
            <div class="field">
              <label for="import-edit-technology">Technology</label>
              <input id="import-edit-technology" name="technology" pInputText [(ngModel)]="d.technology"
                     maxlength="255" data-testid="import-edit-technology" />
            </div>
          }
          @if (d.candidate.entityType === 'SolutionElement' && payload(d.candidate).kind !== 'CONTAINER') {
            <div class="field checkbox">
              <p-checkbox inputId="import-edit-external" name="external" [binary]="true" [(ngModel)]="d.external"
                          data-testid="import-edit-external" />
              <label for="import-edit-external">External: a system the solution uses but doesn't build</label>
            </div>
          }
          @if (d.candidate.entityType === 'ModelRelationship') {
            <div class="field">
              <label for="import-edit-use-cases">Use cases it realizes, comma separated</label>
              <input id="import-edit-use-cases" name="useCases" pInputText [(ngModel)]="d.useCases"
                     data-testid="import-edit-use-cases" />
            </div>
          }
          @if (d.candidate.entityType === 'UseCase') {
            <div class="field">
              <label for="import-edit-steps">Steps, one per line</label>
              <textarea id="import-edit-steps" name="steps" pTextarea rows="6" [(ngModel)]="d.steps"
                        data-testid="import-edit-steps"></textarea>
            </div>
          }
          <div class="dialog-actions">
            <p-button label="Cancel" [text]="true" type="button" (onClick)="edit.set(null)" />
            <p-button label="Save and accept" type="submit" data-testid="import-edit-save" />
          </div>
        </form>
      </p-dialog>
    }
    <p-confirmDialog />
  `,
  styles: [`
    :host { display: block; }
    .actions { display: flex; gap: var(--rq-space-2); flex-wrap: wrap; align-items: center; }
    .hint, .detail, .meta { color: var(--p-text-secondary-color); }
    .extracting, .failed, .summary { display: flex; align-items: center; gap: var(--rq-space-2); }
    .warning { margin: 0 0 var(--rq-space-2); }
    .result { border: 1px solid var(--p-content-border-color); border-radius: var(--p-border-radius-md);
      padding: var(--rq-space-3); margin-bottom: var(--rq-space-4); }
    .group { margin-top: var(--rq-space-4); }
    .group-head { display: flex; align-items: center; gap: var(--rq-space-2); }
    .group-head h2 { font-size: 1.1rem; margin: 0 auto 0 0; }
    .candidate { border: 1px solid var(--p-content-border-color); border-radius: var(--p-border-radius-md);
      padding: var(--rq-space-3); margin-top: var(--rq-space-2); }
    .candidate.rejected { opacity: 0.6; }
    .candidate-head { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .candidate-head h3 { font-size: 1rem; margin: 0; }
    .compare { display: grid; grid-template-columns: 1fr 1fr; gap: var(--rq-space-3); }
    .compare .label { font-weight: 600; font-size: 0.85rem; }
    .steps { margin: var(--rq-space-2) 0; }
    blockquote { margin: var(--rq-space-2) 0; padding-left: var(--rq-space-3);
      border-left: 3px solid var(--p-content-border-color); color: var(--p-text-secondary-color); }
    blockquote.unfound { border-left-color: var(--rq-tag-warning-fg); }
    .unfound-note { display: block; font-weight: 600; margin-top: var(--rq-space-1); }
    .assumption { margin: var(--rq-space-2) 0; padding-left: var(--rq-space-3);
      border-left: 3px solid var(--rq-tag-warning-fg); }
    .assumption .label, .sources .label { font-weight: 600; margin-right: var(--rq-space-1); }
    .assumption.reason { border-left-color: var(--p-content-border-color); }
    .sources { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1); margin: var(--rq-space-2) 0; }
    .key { font-size: 0.85rem; padding: 0 var(--rq-space-1); border-radius: var(--p-border-radius-sm);
      background: var(--p-content-hover-background); }
    .muted { color: var(--p-text-secondary-color); }
    .unfound-note.inline { display: inline; margin: 0 0 0 var(--rq-space-1); }
    .field.checkbox { flex-direction: row; align-items: center; gap: var(--rq-space-2); }
    .field.checkbox label { font-weight: normal; }
    .candidate-actions { display: flex; gap: var(--rq-space-2); margin-top: var(--rq-space-2); }
    .field { display: flex; flex-direction: column; gap: var(--rq-space-1); margin-bottom: var(--rq-space-3); }
    .field label { font-weight: 600; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: var(--rq-space-2); }
    .apply-bar { position: sticky; bottom: 0; z-index: 1; display: flex; align-items: center;
      justify-content: space-between; gap: var(--rq-space-3); margin-top: var(--rq-space-4);
      padding: var(--rq-space-2) var(--rq-space-3); background: var(--p-content-background);
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-border-radius-md); }
    .apply-bar .hint { display: block; font-size: 0.85rem; }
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

  projectName = '';
  sessionId = 0;
  readonly session = signal<ImportSessionDto | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly applying = signal(false);
  readonly result = signal<ApplyDocumentImportResultDto | null>(null);
  readonly edit = signal<EditDraft | null>(null);
  readonly editError = signal<string | null>(null);
  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));
  /** #511: what the candidates came from, for the page's wording. */
  readonly source = computed(() => {
    const mode = this.session()?.mode;
    return mode === 'PROPOSE' ? 'idea' : mode === 'MODEL' ? 'requirements' : 'document';
  });
  readonly reviewable = computed(() => {
    const s = this.session();
    return !!s && (s.status === 'READY' || s.status === 'APPLIED');
  });
  /** #609: accepted and not applied yet; an unchanged one changes nothing, so it isn't counted. */
  readonly acceptedCount = computed(() => (this.session()?.candidates ?? [])
    .filter(c => c.decision === 'ACCEPTED' && !this.done(c) && !c.unchanged).length);
  readonly unchangedAccepted = computed(() => (this.session()?.candidates ?? [])
    .filter(c => c.decision === 'ACCEPTED' && !this.done(c) && c.unchanged).length);

  /**
   * #609: Accept only marks a candidate; Apply creates it. Leaving with accepted candidates not
   * applied asks first, so they aren't left behind by someone who thought Accept was enough.
   */
  confirmLeave(): boolean {
    const n = this.reviewable() && this.canEdit() ? this.acceptedCount() : 0;
    if (n === 0) return true;
    return confirm(`${n} accepted candidate${n === 1 ? ' isn\'t' : 's aren\'t'} applied yet: they are`
      + ' created when you click Apply. Leave without applying them?');
  }
  readonly groups = computed<CandidateGroup[]>(() => {
    const candidates = this.session()?.candidates ?? [];
    return IMPORT_ENTITY_TYPES
      .map(type => ({ type, label: IMPORT_TYPE_LABELS[type] ?? type,
        candidates: candidates.filter(c => c.entityType === type) }))
      .filter(g => g.candidates.length > 0);
  });

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private subscribed = false;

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
    try {
      const session = await this.service.get(this.projectName, this.sessionId);
      this.session.set(session);
      this.errorMessage.set(null);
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

  payload(c: ImportCandidateDto): ImportPayload {
    return effectivePayload(c);
  }

  /** #587: a proposed solution element or relationship. */
  isModel(c: ImportCandidateDto): boolean {
    return MODEL_ENTITY_TYPES.includes(c.entityType);
  }

  /** Whether the candidate was already applied (it isn't applied again). */
  done(c: ImportCandidateDto): boolean {
    return c.applyStatus === 'CREATED' || c.applyStatus === 'UPDATED' || c.applyStatus === 'UNCHANGED';
  }

  typeLabel(type: string): string {
    return (IMPORT_TYPE_LABELS[type] ?? type).replace(/s$/, '').replace(/ie$/, 'y');
  }

  tone(): RqTone {
    const s = this.session();
    return s ? importStatusTone(s.status) : 'neutral';
  }

  statusLabel(): string {
    const s = this.session();
    return s ? IMPORT_STATUS_LABELS[s.status] ?? s.status : '';
  }

  decisionTone(d: ImportDecision): RqTone {
    return d === 'ACCEPTED' ? 'success' : d === 'REJECTED' ? 'neutral' : 'warning';
  }

  decisionLabel(d: ImportDecision): string {
    return d === 'ACCEPTED' ? 'Accepted' : d === 'REJECTED' ? 'Rejected' : 'To review';
  }

  applyTone(status: string): RqTone {
    switch (status) {
      case 'CREATED': case 'UPDATED': case 'UNCHANGED': return 'success';
      case 'CONFLICT': case 'AMBIGUOUS': return 'warning';
      default: return 'danger';
    }
  }

  /** A step as it reads: its actor role filled in. */
  stepText(c: ImportCandidateDto, name: string, role?: string | null): string {
    if (role === 'SYSTEM') return `The system ${name}`;
    if (role === 'PRIMARY_ACTOR') return `${this.payload(c).primaryActor ?? 'The actor'} ${name}`;
    return name;
  }

  async decide(c: ImportCandidateDto, decision: ImportDecision): Promise<void> {
    await this.send([c.id], decision);
  }

  async decideAll(g: CandidateGroup, decision: ImportDecision): Promise<void> {
    const ids = g.candidates.filter(c => !this.done(c)).map(c => c.id);
    if (ids.length) await this.send(ids, decision);
  }

  private async send(ids: number[], decision: ImportDecision, edited?: ImportPayload): Promise<boolean> {
    const result = await this.service.decide(this.projectName, this.sessionId, ids, decision, edited);
    if (!result.success || !result.entity) {
      this.errorMessage.set(result.error ?? 'The decision was not saved.');
      return false;
    }
    this.errorMessage.set(null);
    this.session.set(result.entity);
    return true;
  }

  openEdit(c: ImportCandidateDto): void {
    const p = this.payload(c);
    this.editError.set(null);
    this.edit.set({ candidate: c, name: p.name ?? '', text: p.text ?? '', primaryActor: p.primaryActor ?? '',
      steps: (p.steps ?? []).map(s => s.name).join('\n'), parent: p.parent ?? '',
      technology: p.technology ?? '', external: !!p.external, useCases: (p.useCases ?? []).join(', ') });
  }

  async saveEdit(d: EditDraft): Promise<void> {
    if (!d.name.trim()) {
      this.editError.set('A name is required.');
      return;
    }
    const base = this.payload(d.candidate);
    const edited: ImportPayload = { ...base, name: d.name.trim(), text: d.text.trim() };
    if (d.candidate.entityType === 'UseCase' || d.candidate.entityType === 'Story') {
      edited.primaryActor = d.primaryActor.trim() || undefined;
    }
    if (this.isModel(d.candidate)) {
      edited.technology = d.technology.trim() || null;
    }
    if (d.candidate.entityType === 'SolutionElement') {
      if (base.kind === 'CONTAINER') {
        edited.parent = d.parent.trim() || null;
      } else {
        edited.external = d.external;
      }
    }
    if (d.candidate.entityType === 'ModelRelationship') {
      edited.name = base.name; // named by its ends, which don't change
      edited.useCases = d.useCases.split(',').map(u => u.trim()).filter(Boolean);
    }
    if (d.candidate.entityType === 'UseCase') {
      const byName = new Map((base.steps ?? []).map(s => [s.name, s.actorRole ?? null]));
      edited.steps = d.steps.split('\n').map(line => line.trim()).filter(Boolean)
        .map(name => ({ name, actorRole: byName.get(name) ?? null }));
    }
    if (await this.send([d.candidate.id], 'ACCEPTED', edited)) {
      this.edit.set(null);
    } else {
      this.editError.set(this.errorMessage());
    }
  }

  async apply(): Promise<void> {
    this.applying.set(true);
    try {
      const result = await this.service.apply(this.projectName, this.sessionId);
      if (!result.success || !result.entity) {
        this.errorMessage.set(result.error ?? 'The import could not be applied.');
        return;
      }
      this.result.set(result.entity);
      if (result.entity.sessionKept) {
        await this.load(false);
      } else {
        this.session.set(null);
      }
    } finally {
      this.applying.set(false);
    }
  }

  confirmDiscard(): void {
    this.confirmationService.confirm({
      header: 'Discard this import?',
      message: 'Its candidates and decisions are deleted. Nothing in the project changes.',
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
