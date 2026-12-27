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
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ReviewStatusComponent } from '../../shared/review-status';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SelectModule } from '@openng/optimus-ui/select';
import { AnnouncerService } from '../../core/announcer.service';
import { isNetworkError, refusalMessage } from '../../core/command.service';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { GlossaryTermDto, TERM_TYPE_LABELS, termTypeOf } from '../../models/term';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import { TermService } from '../../core/term.service';
import { ListReturn, carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { StreamEventEnvelope } from '../../models/stream';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { AppCardComponent } from '../../shared/app-card';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppTagComponent } from '../../shared/app-tag';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { paragraphsOf } from '../../shared/paragraphs';
import { TermUsageComponent, usageCount } from './term-usage';

/**
 * Separator for several command-level messages sharing the one page-level banner.
 * Semicolons, not spaces: two sentence fragments run together ("Email is invalid Phone
 * is required") read as one broken sentence. This is the separator the pre-#132 code
 * used and e2e/account.e2e.ts asserts.
 */
const SEPARATOR = '; ';
const CHANGED_ELSEWHERE = 'This term was changed elsewhere. Your unsaved changes are preserved.';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-term-editor',
  standalone: true,
  imports: [AutoGrowDirective, TermsUsedComponent, AiReviewButtonComponent, AppTagComponent, NgTemplateOutlet, RouterLink,
    EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, ReviewStatusComponent,
    AppCardComponent, TermUsageComponent, ReactiveFormsModule, ButtonModule, InputText, TextareaModule, SelectModule,
    ConfirmDialogModule, AppFieldComponent, AppFieldControlDirective],
  providers: [ConfirmationService],
  template: `
    <div class="term-editor" data-testid="term-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Glossary Term' : termName()" entityLabel="Glossary term" noun="term"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'terms']" listLabel="Back to Glossary"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="term-error"
                         [updateAvailable]="updateAvailable()" updateTestid="term-update-banner"
                         [projectName]="projectName" entityType="GlossaryTerm" [entityId]="termId()" testid="term-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="keepDraft()" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="term-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> {{ listReturn.label }}
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (!isNew() && canDelete()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="term-delete"
                      [outlined]="true" (onClick)="onDelete()" />
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              <app-tag [tone]="preferred() ? 'primary' : 'neutral'" variant="pill" [label]="typeLabel()" data-testid="term-header-type" />
              <app-review-status class="rq-item-review" [projectName]="projectName" entityType="GlossaryTerm"
                                 [entityId]="termId()" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <app-card>
              <form [formGroup]="form" (ngSubmit)="onSave()">
                <ng-container [ngTemplateOutlet]="fields" />
                <div class="new-actions"><ng-container [ngTemplateOutlet]="saveButton" /></div>
              </form>
            </app-card>
          }
        </ng-template>

        <!-- #633: the saved term. Someone who can edit it lands on the form, and anyone else on the definition. -->
        <ng-template rqEditorTab="definition" rqEditorTabFor="read">
          <div class="rq-panel" data-testid="term-reader">
            <div class="rq-prose">
              @for (paragraph of paragraphs(); track $index) {
                <p>{{ paragraph }}</p>
              } @empty {
                @if (preferredTerm(); as other) {
                  <p data-testid="term-reader-alternate">Another name for
                    <a [routerLink]="other.link" [state]="listState" data-testid="term-preferred-link">{{ other.name }}</a>.</p>
                } @else {
                  <p class="rq-prose-empty" data-testid="term-reader-empty">This term has no definition yet.</p>
                }
              }
              <app-terms-used [projectName]="projectName" [text]="term()?.text" [excludeTermId]="termId()" />
            </div>
            <div class="rq-panel-foot">
              <div class="names">
                @if (paragraphs().length) { <ng-container [ngTemplateOutlet]="preferredLink" [ngTemplateOutletContext]="{ label: 'Preferred term' }" /> }
                <ng-container [ngTemplateOutlet]="alternateLinks" />
              </div>
              <a class="rq-action-link" [routerLink]="[]" [queryParams]="{ tab: 'usage' }" queryParamsHandling="merge"
                 [state]="listState" data-testid="term-view-usage">
                View usage <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </ng-template>
        <ng-template rqEditorTab="definition" rqEditorTabFor="edit">
          <form class="rq-panel rq-form-panel" [formGroup]="form" (ngSubmit)="onSave()" aria-labelledby="termFormTitle" data-testid="term-edit-form">
            <div class="rq-form-head">
              <h2 id="termFormTitle" class="rq-subheading">Edit term</h2>
              <div class="form-actions">
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="GlossaryTerm" [entityId]="termId()" findingsPlace="under Notes & issues"
                                      [dirty]="hasUnsavedChanges()" />
                <ng-container [ngTemplateOutlet]="saveButton" />
              </div>
            </div>
            <div class="term-form-body">
              <ng-container [ngTemplateOutlet]="fields" [ngTemplateOutletContext]="{ stacked: true }" />
            </div>
          </form>
        </ng-template>
        <ng-template rqEditorTab="usage">
          @if (term(); as t) {
            <app-term-usage [projectName]="projectName" [term]="t" [reload]="reloadUsage" />
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <ng-template #saveButton>
        <p-button type="submit" label="Save term" icon="pi pi-check" data-testid="term-save"
                  [loading]="saving()" [disabled]="form.invalid || form.pristine || saving()" />
      </ng-template>

      <!--
        One set of fields for a new term, beside their labels, and for the saved one, under them (stacked).
        controlId is "name" / "text" on purpose: those ids are an e2e contract, not an implementation
        detail. TermEditorPage and BaseListPage's default readySelector both locate #name.
      -->
      <ng-template #fields let-stacked="stacked">
        <div [class.term-fields]="stacked">
          <app-field label="Term" controlId="name" [stacked]="!!stacked" [divider]="!stacked"
                     [control]="form.controls.name" [submitted]="submitted()">
            <input id="name" pInputText appFieldControl [formControl]="form.controls.name"
                   [attr.maxlength]="nameMaxLength" placeholder="Term name" />
          </app-field>
          <app-field label="Preferred term" controlId="canonical-term-input" [stacked]="!!stacked" [divider]="!stacked"
                     [control]="form.controls.canonicalTermId" [submitted]="submitted()">
            <!-- A term can be linked to another preferred one, but not unlinked, so once saved there is nothing to clear to. -->
            <p-select appFieldControl inputId="canonical-term-input" data-testid="term-canonical-select"
                      [formControl]="form.controls.canonicalTermId" [options]="canonicalOptions()"
                      optionLabel="label" optionValue="value" placeholder="None (this is a preferred term)"
                      [showClear]="term()?.canonicalTermId == null" [styleClass]="stacked ? 'w-full' : ''" />
          </app-field>
        </div>
        @if (stacked) {
          <div class="names">
            <ng-container [ngTemplateOutlet]="preferredLink" [ngTemplateOutletContext]="{ label: null }" />
            <ng-container [ngTemplateOutlet]="alternateLinks" />
          </div>
        }
        <app-field label="Definition" controlId="text" [stacked]="!!stacked" [divider]="false"
                   [control]="form.controls.text" [submitted]="submitted()">
          <textarea id="text" pTextarea appFieldControl [formControl]="form.controls.text" [class.term-text]="stacked"
                    [rows]="stacked ? 6 : 4" appAutoGrow placeholder="Optional definition for this term"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="form.controls.name.value" [text]="form.controls.text.value" [excludeTermId]="termId()" />
      </ng-template>

      <!-- The saved names, whatever the form holds. -->
      <ng-template #preferredLink let-label="label">
        @if (preferredTerm(); as other) {
          <span class="name-link">
            @if (label) { <strong>{{ label }}</strong> } @else { <i class="pi pi-link" aria-hidden="true"></i> }
            <a class="rq-action-link" [routerLink]="other.link" [state]="listState" data-testid="term-preferred-link">
              {{ label ? '' : 'Open ' }}{{ other.name }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
            </a>
          </span>
        }
      </ng-template>
      <ng-template #alternateLinks>
        @if (alternates().length) {
          <span class="name-link" data-testid="term-alternate-terms-section">
            <strong>{{ alternates().length === 1 ? 'Alternate name' : 'Alternate names' }}</strong>
            @for (other of alternates(); track other.id) {
              <a class="rq-action-link" [routerLink]="other.link" [state]="listState" data-testid="term-alternate-row">
                {{ other.name }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </a>
            }
          </span>
        }
      </ng-template>
    </div>
  `,
  styles: [`
    app-field input, app-field textarea, app-field p-select { width: 100%; }
    .rq-prose p a { color: var(--p-primary-color); }
    .back-link { margin-bottom: var(--rq-space-3); }
    .new-actions { margin-block: var(--rq-space-4) var(--rq-space-2); }
    .form-actions { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .term-form-body { container-type: inline-size; padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .term-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--rq-space-4); }
    @container (max-width: 40rem) { .term-fields { grid-template-columns: 1fr; } }
    .term-text { line-height: 1.6; }
    .names { display: flex; flex-wrap: wrap; gap: 0 var(--rq-space-6); margin-right: auto; }
    .name-link { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0 var(--rq-space-3); min-width: 0; }
    .name-link a { overflow-wrap: anywhere; }
    .name-link > .pi { color: var(--p-primary-color); }
  `]
})
export class TermEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  /** The term as last read or saved; what its page shows, whatever the form holds. */
  readonly term = signal<GlossaryTermDto | null>(null);
  termName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.termName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  readonly isNew = signal(false);
  readonly termId = signal<number | null>(null);
  saving = signal(false);
  submitted = signal(false);
  errorMessage = signal<string | null>(null);
  retryable = signal(false);
  /**
   * #185. The edit form renders only once the detail GET resolves, so there is no window in which
   * a user can type into a form the load is about to reset. Starts true: an edit route is loading
   * from the first frame, and the create path clears it synchronously in ngOnInit.
   */
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** #525: the term read answered 404 (deleted, or never existed). */
  notFound = signal(false);
  /** #501: the review status and approval, from the last read or save. */
  readonly review = signal<ReviewDto | null>(null);
  /** #542: the key the entity is cited by; shown in the header with a copy button. */
  readonly entityKey = signal<string | null>(null);

  /** #501: a review command's result: its version and status, without touching the form. */
  onReviewChanged(entity: ReviewedEntity): void {
    if (entity.id !== this.termId()) return;
    this.version = entity.version;
    this.takeReview(entity);
  }

  /** #501: take the review status from a DTO that carries one. */
  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    // #542: the key never changes, so any DTO that carries it will do.
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
  }
  /** #501: the term's version, for the review commands (a term's own edits don't send one). */
  protected version: number | null = null;
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');

  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'definition', label: 'Definition' },
    { key: 'usage', label: 'Used in', count: usageCount(this.term()) || null },
  ]);
  /** What to go back to: the list as it was (#632). */
  listReturn: Pick<ListReturn, 'label' | 'commands' | 'queryParams'> = { label: 'Glossary', commands: [], queryParams: {} as Params };
  protected readonly listState = carriedListState();

  /** #633: the definition's paragraphs, for the page to read. */
  readonly paragraphs = computed(() => paragraphsOf(this.term()?.text));
  readonly preferred = computed(() => termTypeOf(this.term() ?? {}) === 'preferred');
  readonly typeLabel = computed(() => TERM_TYPE_LABELS[termTypeOf(this.term() ?? {})]);
  /** The term this one is an alternate name for. */
  readonly preferredTerm = computed(() => {
    const t = this.term();
    return t?.canonicalTermId == null ? null
      : { name: t.canonicalTermName ?? '', link: this.linkTo(t.canonicalTermKey ?? t.canonicalTermId) };
  });
  readonly alternates = computed(() => (this.term()?.alternateTerms ?? [])
    .map(a => ({ id: a.id, name: a.name, link: this.linkTo(a.entityKey ?? a.id) })));
  private linkTo(ref: ItemRef | null): unknown[] {
    return ['/projects', this.projectName, 'terms', ref];
  }

  /** The project's other terms, to pick the preferred one from. */
  private readonly allTerms = signal<GlossaryTermDto[]>([]);
  readonly canonicalOptions = computed(() => this.allTerms().filter(t => t.id !== this.termId())
    .map(t => ({ label: t.name, value: t.id })));

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * `text` carries no maxLength: `AbstractTextEntity.getText()` is `@Lob`, so there is still no
   * backend `@Size` on it to mirror, and inventing a client-side cap would reject content the
   * server accepts. `name` is bounded — #171 supplied the real constraint.
   */
  readonly form = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
    canonicalTermId: new FormControl<number | null>(null),
  });

  projectName = '';
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('GlossaryTerm'));
  canDelete = computed(() => this.permissionService.canDelete('GlossaryTerm'));

  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  /** The term the form's unsaved changes were made to. */
  private draftOf: GlossaryTermDto | null = null;
  /** Goes up with each address, so an answer for the term before this one is dropped. */
  private visit = 0;
  /** The reads so far, and the last one taken. A replacement in Used in doesn't change the term's version. */
  private reads = 0;
  private takenRead = 0;
  private readonly destroyRef = inject(DestroyRef);
  /** The term whose live updates are on. */
  private followedId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private termService: TermService,
    private permissionService: PermissionService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private eventStreamService: EventStreamService,
    private announcer: AnnouncerService
  ) {}

  ngOnInit(): void {
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => void this.onEvent(e));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.visit++;
      this.projectName = params.get('name') ?? '';
      this.listReturn = openedFromList(this.router, this.projectName, 'terms')
        ?? { label: 'Glossary', commands: ['/projects', this.projectName, 'terms'], queryParams: {} };
      const idParam = params.get('termId');
      const isNew = !idParam || idParam === 'new';

      // Another term can open in the same page: a preferred one, an alternate, or Back. The guard has
      // asked about the changes to the last one. Nothing of it may end up in this one: not those
      // changes, its errors, or anything typed before this one is here. All of it before the awaits.
      this.form.markAsPristine();
      this.updateAvailable.set(false);
      this.showError(null);
      this.submitted.set(false);
      this.saving.set(false);
      // A question about the last one, such as whether to delete it, would be answered for this one.
      this.confirmationService.close();
      this.notFound.set(false);
      this.loadError.set(null);
      this.isNew.set(isNew);
      this.pageRef = isNew ? null : itemRef(idParam);
      this.termId.set(typeof this.pageRef === 'number' ? this.pageRef : null);
      this.version = null;
      this.draftOf = null;

      // A new term has nothing to load, so its form shows at once (#185), and what is typed while the
      // permissions load is kept.
      this.loading.set(!isNew);
      if (isNew) {
        this.term.set(null);
        this.review.set(null);
        this.form.reset({ name: '', text: '', canonicalTermId: null });
      }
      void this.open();
    });
  }

  /** Loads what the page needs, then the term, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load term.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit) return;
    if (!this.isNew() && this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    // The preferred terms before the term, so the selector can name the one it has. Someone who can't
    // edit needs none now, but can be given the permission while the page is open.
    const options = this.loadPreferredOptions();
    if (this.isNew() || this.canEdit()) await options;
    if (visit === this.visit && !this.isNew()) await this.loadTerm();
  }

  private async loadPreferredOptions(): Promise<void> {
    const visit = this.visit;
    try {
      const all = await this.termService.listTerms(this.projectName);
      if (visit === this.visit) this.allTerms.set(all);
    } catch {
      // non-fatal — the selector just won't be populated
    }
  }

  /** A cross-session update arrived while dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.showError(null);
    this.form.markAsPristine();
    // Typing on before it arrives makes new unsaved changes, and the banner comes back for them.
    if (await this.loadTerm(false) && !this.hasUnsavedChanges()) {
      this.announcer.announce('Term reloaded.');
    }
  }

  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * term (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  async onIssueResolved(): Promise<void> {
    await this.loadTerm(false, 'Resolving the issue changed this term. Your unsaved changes are preserved.');
  }

  /**
   * Whether what the unsaved changes were made to is no longer what is saved. A term's saves send no
   * version, so the banner is all that says a save would overwrite someone else's.
   */
  private draftIsBehind(): boolean {
    const [then, now] = [this.draftOf, this.term()];
    return then?.name !== now?.name || (then?.text ?? '') !== (now?.text ?? '')
      || (this.form.controls.canonicalTermId.dirty && (then?.canonicalTermId ?? null) !== (now?.canonicalTermId ?? null));
  }

  private warnIfDraftIsBehind(message = CHANGED_ELSEWHERE): void {
    if (!this.hasUnsavedChanges() || this.updateAvailable() || !this.draftIsBehind()) return;
    this.updateAvailable.set(true);
    this.announcer.announce(message);
  }

  /** The banner was dismissed: the unsaved changes stay, now made to the term as it is saved. */
  keepDraft(): void {
    this.updateAvailable.set(false);
    this.draftOf = this.term();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /** Sets the inline error and marks it non-retryable. */
  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }

  ngOnDestroy(): void {
    if (this.followedId != null) {
      void this.eventStreamService.removeSubscription('GlossaryTerm', this.followedId);
    }
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /** For the Used in tab, after a replacement. */
  readonly reloadUsage = (): Promise<boolean> => this.loadTerm(false);

  /**
   * Reads the term and takes it ({@link takeTerm}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller, where blanking the page the user is looking at would be worse
   *                 than a stale moment. Mirrors `scenario-editor`.
   * @param warning  what to say when the user has unsaved changes to a term that is now different.
   * @returns whether the term was read
   */
  private async loadTerm(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    const read = ++this.reads;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const t = await this.termService.getTerm(this.projectName, this.termId() ?? this.pageRef!);
      if (visit !== this.visit) return false;
      this.termId.set(t.id);
      // Answers can come out of order: with the term from before a save, or from before the last replacement.
      if (this.version == null || t.version > this.version || (t.version === this.version && read > this.takenRead)) {
        this.takenRead = read;
        this.takeTerm(t, warning);
      }
      this.follow(t.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load term.');
      } else {
        this.showError('Failed to load term.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the term as the server has it now: what the page shows always, and the form only while it has
   * no unsaved changes, otherwise with a warning when what the form edits is now different (#185).
   *
   * `termName` is the *persisted* name - it titles the page and is quoted in the delete confirmation -
   * so it moves only with the form. `submitted` likewise: clearing it would hide validation errors the
   * user is looking at.
   */
  private takeTerm(t: GlossaryTermDto, warning?: string): void {
    this.term.set(t);
    this.version = t.version;
    this.takeReview(t);
    if (!this.hasUnsavedChanges()) {
      this.draftOf = t;
      this.termName.set(t.name);
      this.form.reset({ name: t.name, text: t.text ?? '', canonicalTermId: t.canonicalTermId ?? null });
      this.submitted.set(false);
      return;
    }
    // Typed before the first read answered: there was no term for the changes to be made to.
    this.draftOf ??= t;
    // A preferred term that wasn't picked here is the one that will stay.
    const preferred = this.form.controls.canonicalTermId;
    if (!preferred.dirty) preferred.reset(t.canonicalTermId ?? null);
    this.warnIfDraftIsBehind(warning);
  }

  /** Live updates for the term on the page, and no longer for the one before it. */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('GlossaryTerm', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('GlossaryTerm', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'GlossaryTerm' || this.termId() == null || envelope.targetId !== this.termId()) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This term was deleted in another session.');
      return;
    }
    // Asked after the read, since the user can start typing while it is on its way.
    if (await this.loadTerm(false) && !this.hasUnsavedChanges()) {
      this.announcer.announceThrottled('GlossaryTerm:' + this.termId(), 'This term was updated.');
    }
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    // Before the validity check, not after: a `server` error from the previous attempt
    // makes its control invalid, so leaving the clear until later meant a second save
    // bailed out here and never ran — the form was stuck at that value with Save
    // disabled and no way to retry. Clearing first re-validates against the client
    // rules only, and lets the server have another say.
    clearServerErrors(this.form);

    if (this.form.invalid) {
      // `required` renders under the field.
      this.form.markAllAsTouched();
      return;
    }
    // Enter in a field submits as well as the button.
    if (this.saving()) return;

    const visit = this.visit;
    this.saving.set(true);
    this.showError(null);

    const sent = this.form.getRawValue();
    const result = await this.termService.saveTerm(
      // '' clears; null would leave the definition as it is (#316).
      this.projectName, this.termId(), sent.name.trim(), sent.text, sent.canonicalTermId
    );
    // Another term is on the page by now.
    if (visit !== this.visit) return;
    this.saving.set(false);

    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Term saved', life: 3000 });
      const saved = result.entity as GlossaryTermDto | null;
      // What was typed while the save was on its way isn't saved yet.
      const now = this.form.getRawValue();
      const asSent = sent.name === now.name && sent.text === now.text && sent.canonicalTermId === now.canonicalTermId;
      if (asSent) this.form.markAsPristine();
      if (this.isNew() && saved?.id) {
        // The new term's own page. It opens on what was saved, so there is nothing left to guard.
        this.form.markAsPristine();
        void this.router.navigate(['/projects', this.projectName, 'terms', saved.entityKey ?? saved.id], { replaceUrl: true });
        return;
      }
      this.updateAvailable.set(false);
      if (saved) {
        this.draftOf = saved;
        this.takeTerm(saved);
      }
      // A rename adds the old name to the glossary, and the page lists it.
      await Promise.all([this.loadTerm(false), this.loadPreferredOptions()]);
      return;
    }

    // Field violations land on their controls; only what could not be placed becomes a
    // page-level message, so nothing is dropped and nothing is duplicated.
    const unresolved = applyCommandErrors(this.form, result.violations);
    if (unresolved.length) {
      this.showError(unresolved.join(SEPARATOR));
    } else if (!result.violations?.length) {
      this.showError(result.error ?? 'Save failed.');
    }
    this.retryable.set(isNetworkError(result));
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: `Delete term "${this.termName()}"? This cannot be undone.`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',
      accept: async () => {
        const result = await this.termService.deleteTerm(this.projectName, this.termId()!);
        if (result.success) {
          this.messageService.add({ severity: 'success', summary: 'Term deleted', life: 3000 });
          // Nothing left to guard against - don't let the dirty check block the exit.
          this.form.markAsPristine();
          this.onBack();
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'terms');
  }
}
