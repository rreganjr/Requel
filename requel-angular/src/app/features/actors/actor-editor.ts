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
import { Component, computed, OnDestroy, OnInit, signal, ViewChild, ChangeDetectionStrategy, inject, DestroyRef, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReviewStatusComponent } from '../../shared/review-status';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { TableModule } from '@openng/optimus-ui/table';
import { SelectModule } from '@openng/optimus-ui/select';
import { AnnouncerService } from '../../core/announcer.service';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ACTOR_KIND_LABELS, ActorDto, ActorKind } from '../../models/actor';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ActorService } from '../../core/actor.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { openedFromList, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import {
  AppFormWizardComponent,
  AppWizardStepComponent,
  WizardCommitRequest,
} from '../../shared/app-form-wizard';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { TermsUsedComponent } from '../../shared/terms-used';
import { CommandResult } from '../../models/command';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';


/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This actor was changed elsewhere. Your copy has been refreshed - review the values and continue.';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actor-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, ReviewStatusComponent, TermsUsedComponent, AiReviewButtonComponent, AppCardComponent, RouterLink, NgTemplateOutlet, ReactiveFormsModule,
            ButtonModule, InputText, TextareaModule, TableModule, SelectModule, RelationshipSectionComponent,
            ConfirmDialogModule, EntitySelectorDialogComponent,
            AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="actor-editor" data-testid="actor-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Actor' : actorName()" entityLabel="Actor"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'actors']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="actor-error"
                         [updateAvailable]="updateAvailable()" updateTestid="actor-update-banner"
                         [projectName]="projectName" entityType="Actor" [entityId]="actorId" testid="actor-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()">
        <ng-container ngProjectAs="[actions]">
          <p-button label="Actors" icon="pi pi-list" severity="secondary" data-testid="actor-back"
                    [outlined]="true" (onClick)="onBack()" />
          @if (!isNew()) {
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary" data-testid="actor-copy"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="actor-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
          }
        </ng-container>
        <app-review-status ngProjectAs="[status]" [projectName]="projectName" entityType="Actor"
                           [entityId]="actorId" [version]="version" [review]="isNew() ? null : review()"
                           (changed)="onReviewChanged($event)" />
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard (#173) so Goals is reachable before the first save. Step 1
              commits EditActor on Continue, which is what gives step 2 the persisted actorId the
              goal selector needs.
            -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New actor steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="actor-wizard"
            >
              <app-wizard-step key="details" label="Details" helper="Name and description"
                               [form]="detailsForm">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="goals" label="Goals" helper="Link goals to this actor"
                               [optional]="true">
                <ng-template>
                  <!-- heading: false - the wizard panel's own h2 already reads "Goals". -->
                  <ng-container [ngTemplateOutlet]="goalsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          } @else {
            <app-card>
              <ng-container [ngTemplateOutlet]="detailsFields" />

              <!-- #387: the row shows for anyone, as Review with AI needs only project access. -->
              <div class="form-actions">
                @if (canEdit()) {
                  <p-button label="Save" icon="pi pi-check" data-testid="actor-save"
                            [disabled]="!canSave()" (onClick)="onSave()" />
                }
                <app-ai-review-button entityType="Actor" [entityId]="actorId"
                                      [dirty]="hasUnsavedChanges()" />
              </div>
            </app-card>

            <ng-container [ngTemplateOutlet]="goalsSection"
                          [ngTemplateOutletContext]="{ heading: true }" />

            <!-- Referenced By (reverse-association) -->
            <app-relationship-section #actorReferencedBySection
              title="Referenced By" [showHeading]="true"
              [items]="referencedByAll()" [headers]="['Type', 'Name']"
              [canAdd]="canEdit() && actorId != null"
              addLabel="Add Reference" addTestid="actor-add-referrer"
              removeTestid="actor-remove-referrer" rowTestid="actor-referrer-row" testid="actor-referenced-by"
              emptyText="Not referenced by any use case or story."
              unsavedHint="Save the actor's details first to add references."
              [removeAriaLabel]="referrerRemoveAria" [trackBy]="goalTrackBy"
              (add)="showReferrerSelector = true" (remove)="onRemoveReferrer($event)">
              <ng-template #row let-r>
                <td>{{ r.entityType }}</td>
                <td>
                  @if (referrerLink(r); as link) {
                    <a class="entity-link" data-testid="actor-referrer-link" [routerLink]="link">{{ r.name }}</a>
                  } @else {
                    {{ r.name }}
                  }
                </td>
              </ng-template>
            </app-relationship-section>
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            entityType="Goal"
            [projectName]="projectName"
            [excludeIds]="goalIds()"
            [visible]="showGoalSelector"
            (selected)="onGoalSelected($event)"
            (closed)="showGoalSelector = false" />

          <app-entity-selector-dialog
            [entityTypes]="actorReferrerTypes"
            title="Add Reference"
            [projectName]="projectName"
            [excludeIds]="existingReferrerIds()"
            [visible]="showReferrerSelector"
            (selected)="onReferrerSelected($event)"
            (closed)="showReferrerSelector = false" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>
    </div>

    <!--
      Shared bodies, used by both the wizard step and the edit view so the two cannot drift.
      Controls bind [formControl], not formControlName: these are projected into the wizard,
      where formControlName would look for a parent formGroup that is not there.
    -->
    <ng-template #detailsFields>
      <app-field label="Name" controlId="name" [control]="detailsForm.controls.name"
                 [errorMessages]="nameErrors" [submitted]="submitted()">
        <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
               [attr.maxlength]="nameMaxLength"
               placeholder="Actor name" data-testid="actor-name" />
      </app-field>

      <app-field label="Kind" controlId="actorKindInput"
                 helper="Person, or another system such as a payment provider."
                 [control]="detailsForm.controls.kind" [submitted]="submitted()">
        <p-select appFieldControl inputId="actorKindInput" data-testid="actor-kind"
                  [formControl]="detailsForm.controls.kind" [options]="kindOptions"
                  optionLabel="label" optionValue="value" />
      </app-field>

      <app-field label="Description" controlId="text" [control]="detailsForm.controls.text" [divider]="false"
                 [submitted]="submitted()">
        <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" rows="4" appAutoGrow
                  placeholder="Actor description" data-testid="actor-text"></textarea>
      </app-field>
      <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
    </ng-template>

    <ng-template #goalsSection let-heading="heading">
      <app-relationship-section #actorGoalsSection
        title="Goals" [showHeading]="heading"
        [items]="goals()" [headers]="['Name']"
        [canAdd]="canEdit() && actorId != null"
        addLabel="Add Goal" addTestid="actor-add-goal"
        removeTestid="actor-remove-goal" rowTestid="actor-goal-row" testid="actor-goals"
        emptyText="No goals associated."
        unsavedHint="Save the actor's details first to add goals."
        [removeAriaLabel]="goalRemoveAria" [trackBy]="goalTrackBy"
        (add)="showGoalSelector = true" (remove)="onRemoveGoal($event)">
        <ng-template #row let-g>
          <td>
            <a class="entity-link" data-testid="actor-goal-link"
               [routerLink]="['/projects', projectName, 'goals', g.entityKey ?? g.id]">{{ g.name }}</a>
          </td>
        </ng-template>
      </app-relationship-section>
    </ng-template>
  `,
  styles: [`
    .form-actions { margin-top: 1rem; max-width: 700px; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .goals-section { margin-top: 2rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .section-header h3 { margin: 0; }
    .entity-link { color: var(--p-primary-color); cursor: pointer; text-decoration: underline; }
    .empty-text { color: var(--p-text-muted-color); font-style: italic; }
    .ref-label { font-weight: 600; font-size: 0.85rem; margin: 0.5rem 0 0.25rem; color: var(--p-text-secondary-color); }
  `]
})
export class ActorEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  actor = signal<ActorDto | null>(null);
  actorName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.actorName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  isNew = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Actor'));
  canDelete = computed(() => this.permissionService.canDelete('Actor'));
  errorMessage = signal<string | null>(null);
  retryable = signal(false);
  /** Sets the inline submit error and, by default, marks it non-retryable. */
  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }
  /**
   * #185. The edit form renders only once the detail GET resolves, so there is no window in which
   * a user can type into a form the load is about to reset. Starts true: an edit route is loading
   * from the first frame, and the create path clears it synchronously in ngOnInit.
   */
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** #525: the actor read answered 404 (deleted, or never existed). */
  notFound = signal(false);
  /** #501: the review status and approval, from the last read or save. */
  readonly review = signal<ReviewDto | null>(null);
  /** #542: the key the entity is cited by; shown in the header with a copy button. */
  readonly entityKey = signal<string | null>(null);

  /** #501: a review command's result: its version and status, without touching the form. */
  onReviewChanged(entity: ReviewedEntity): void {
    this.version = entity.version;
    this.takeReview(entity);
  }

  /** #501: take the review status from a DTO that carries one. */
  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    // #542: the key never changes, so any DTO that carries it will do.
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
  }
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  goals = signal<EntityReferenceDto[]>([]);
  goalIds = computed(() => this.goals().map(g => g.id).filter((id): id is number => id !== null));
  referencedByUseCases = signal<EntityReferenceDto[]>([]);
  referencedByStories = signal<EntityReferenceDto[]>([]);
  showGoalSelector = false;
  showReferrerSelector = false;
  /** Reverse-association: container types an actor can be added into (Project is the implicit fallback). */
  readonly actorReferrerTypes = ['Story', 'UseCase'];
  @ViewChild('actorGoalsSection') goalsSection?: RelationshipSectionComponent<EntityReferenceDto>;
  @ViewChild('actorReferencedBySection') actorReferencedBySection?: RelationshipSectionComponent<EntityReferenceDto>;

  /** Use cases and stories that reference this actor, as one list for the editable section. */
  referencedByAll(): EntityReferenceDto[] {
    return [...this.referencedByUseCases(), ...this.referencedByStories()];
  }
  existingReferrerIds(): number[] {
    return this.referencedByAll().filter(r => r.id != null).map(r => r.id!);
  }
  referrerRemoveAria = (r: EntityReferenceDto): string => 'Remove reference from ' + r.name;

  /** Route for a referring container row, or null when its type has no editor route. */
  referrerLink(r: EntityReferenceDto): unknown[] | null {
    const seg: Record<string, string> = {
      UseCase: 'use-cases', Story: 'stories', Actor: 'actors', Goal: 'goals',
      Stakeholder: 'stakeholders', UserStakeholder: 'stakeholders', NonUserStakeholder: 'stakeholders',
    };
    const path = r.entityType ? seg[r.entityType] : undefined;
    return path && r.id != null ? ['/projects', this.projectName, path, r.entityKey ?? r.id] : null;
  }
  /** Accessible name for each goal's remove button. */
  goalRemoveAria = (g: EntityReferenceDto): string => 'Remove goal ' + g.name;
  /** Row identity for the goals list. */
  goalTrackBy = (g: EntityReferenceDto) => g.id;

  saving = signal(false);
  submitted = signal(false);
  version: number | null = null;
  projectName = '';

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength`: the latter matches Angular's MaxLengthValidator
   * directive selector and would register a second validator on top of the form's own.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form. Replaces the `name` + `text` ngModel fields and the hand-rolled
   * `trackChanges()` + `original*` comparison, which the form's own dirty state now covers.
   */
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    kind: new FormControl<ActorKind>('PERSON', { nonNullable: true }), // #611
    text: new FormControl('', { nonNullable: true }),
  });

  readonly kindOptions = (Object.keys(ACTOR_KIND_LABELS) as ActorKind[])
    .map(value => ({ value, label: ACTOR_KIND_LABELS[value] }));

  readonly nameErrors = { required: 'An actor needs a name.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  actorId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  private readonly destroyRef = inject(DestroyRef);
  private sseBound = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private actorService: ActorService,
    private commandService: CommandService,
    private projectService: ProjectService,
    private permissionService: PermissionService,
    private confirmationService: ConfirmationService,
    private messageService: MessageService,
    private eventStreamService: EventStreamService,
    private announcer: AnnouncerService
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      const idParam = params.get('actorId') ?? '';
      const newIsNew = idParam === 'new';

      // Reset the form synchronously for the new-actor path BEFORE the
      // loadForProject await. Otherwise typing during the yield would later
      // be clobbered by the reset and Angular change-detection would clear
      // the input. See term-editor.ts for the same pattern.
      if (newIsNew) {
        this.isNew.set(true);
        this.actor.set(null);
        this.actorId = null;
        this.version = null;
        this.review.set(null);
        this.wizardStep = 'details';
        this.submitted.set(false);
        this.detailsForm.reset({ name: '', kind: 'PERSON', text: '' });
        this.goals.set([]);
        // Nothing to load, so resolve the gate synchronously (#185) - otherwise the create wizard
        // would sit behind the skeleton forever. Same reason the reset above is synchronous.
        this.loading.set(false);
        this.loadError.set(null);
      }

      await this.permissionService.loadForProject(this.projectName);

      if (!newIsNew) {
        this.isNew.set(false);
        this.pageRef = itemRef(idParam);
        if (this.pageRef == null) {
          this.loading.set(false);
          this.notFound.set(true);
          return;
        }
        this.actorId = typeof this.pageRef === 'number' ? this.pageRef : null;
        this.loadActor();
      }
    });
  }

  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.detailsForm.markAsPristine();
    await this.loadActor(false);
    this.announcer.announce('Actor reloaded.');
  }


  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * actor (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  onIssueResolved(): void {
    const dirty = this.hasUnsavedChanges();
    void this.loadActor(false);
    if (dirty) {
      this.updateAvailable.set(true);
      this.announcer.announce('Resolving the issue changed this actor. Your unsaved changes are preserved.');
    }
  }
  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty;
  }

  ngOnDestroy(): void {
    if (this.actorId) {
      void this.eventStreamService.removeSubscription('Actor', this.actorId);
    }
  }

  /**
   * Reads the actor and applies it in two parts: server state always, form state only when the
   * user has nothing unsaved.
   *
   * The guard used to be `fromSSE && hasUnsavedChanges()`, which left the *initial* load free to
   * reset the form. `page.goto()` on the edit route returns long before this fetch does, so
   * anything typed in that gap was silently discarded and the form went back to pristine —
   * Save then stayed disabled with no explanation. `ngOnInit`'s create path already resets
   * synchronously to dodge exactly this; the edit path had no equivalent. It applies to every
   * caller now, which also means a 409 recovery keeps the edit the user is retrying instead of
   * throwing it away.
   *
   * The three collections stay unconditional. Previously the early return skipped them, so a
   * refresh arriving while the form was dirty left the goals and referenced-by tables stale.
   */
  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadActor();
  }

  /**
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch and 409 recovery - where
   *                 blanking the form the user is looking at would be worse than a stale moment,
   *                 and where a failure belongs in the inline message rather than in place of the
   *                 form. Mirrors `scenario-editor`.
   */
  private async loadActor(skeleton = true): Promise<void> {
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const a = await this.actorService.getActor(this.projectName, this.actorId ?? this.pageRef!);
      this.actorId = a.id;
      // Always take the version. The entity moved on, and holding the stale one guarantees a
      // 409 on the user's next save.
      this.actor.set(a);
      this.version = a.version;
      this.takeReview(a);
      this.goals.set(a.goals ?? []);
      this.referencedByUseCases.set(a.referencedByUseCases ?? []);
      this.referencedByStories.set(a.referencedByStories ?? []);
      if (!this.hasUnsavedChanges()) {
        this.actorName.set(a.name);
        this.detailsForm.reset({ name: a.name, kind: a.kind ?? 'PERSON', text: a.text ?? '' });
      }
    } catch (e) {
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load actor.');
      } else {
        this.showError('Failed to load actor.');
      }
    } finally {
      if (skeleton) {
        this.loading.set(false);
      }
    }
    if (this.actorId && !this.sseBound) {
      void this.eventStreamService.addSubscription('Actor', this.actorId);
      this.sseBound = true;
      this.eventStreamService.events$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(envelope => {
        if (envelope.targetType !== 'Actor' || envelope.targetId !== this.actorId) return;
        if (envelope.eventType === 'TargetDeleted') {
          this.announcer.announce('This actor was deleted in another session.');
          return;
        }
        const dirty = this.hasUnsavedChanges();
        void this.loadActor(false);
        if (dirty) {
          this.updateAvailable.set(true);
          this.announcer.announce('This actor was changed elsewhere. Your unsaved changes are preserved.');
        } else {
          this.announcer.announceThrottled('Actor:' + this.actorId, 'This actor was updated.');
        }
      });
    }
  }

  /**
   * Apply the merged container an association command returns (#180). Add/RemoveGoalFromGoalContainer
   * end by merging the container — which IS this actor — so each returns the actor with its bumped
   * `@Version` and refreshed goals as `result.entity`. Taking both from the response removes the
   * follow-up GET this used to do.
   *
   * Guarded on `version`: two associations can be in flight at once (e.g. two quick removes) and
   * their responses can arrive out of order. Since every successful merge increments `@Version`, a
   * response older than what we already hold would restore a stale goals list, so we ignore it.
   * A skipped version is self-correcting — the next save 409s into the existing recovery path.
   *
   * Never touches `detailsForm`, so an in-progress Name/Description edit survives.
   */
  private applyAssociationResult(entity: ActorDto | null): void {
    if (!entity) {
      return;
    }
    if (this.version != null && entity.version <= this.version) {
      return;
    }
    this.version = entity.version;
    this.takeReview(entity);
    this.goals.set(entity.goals ?? []);
  }


  /** Edit-mode Save: blocked on invalid, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.detailsForm.dirty && !this.saving();
  }

  /**
   * Runs the commit for the wizard's current step.
   *
   * Only Details talks to the API. The Goals step's associations commit through the selector
   * as the user works, so its Continue just advances.
   */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    if (request.step.key !== 'details') {
      request.complete();
      return;
    }

    this.submitted.set(true);
    const result = await this.saveDetails();

    if (result.success) {
      request.complete();
      return;
    }
    if (await this.recoverFromStaleVersion(result)) {
      request.fail(STALE_VERSION_MESSAGE);
      return;
    }
    request.fail(result.error ?? 'Save failed.');
  }

  /** Done on the last step: the actor is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.actorId != null) {
      this.router.navigate(['/projects', this.projectName, 'actors', this.entityKey() ?? this.actorId]);
    } else {
      this.onBack();
    }
  }

  /**
   * Issues `EditActor` and, on success, adopts the id and version from the response.
   *
   * The version is spent on use: every accepted `EditActor` bumps it server-side, so it is
   * re-read from `result.entity` each time. The form control and entity property are both `text`
   * while the DTO field is `description`; no server constraint targets that field today, so nothing
   * needs routing (#176 removed the old ACTOR_FIELD_MAP).
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const { name, text } = this.detailsForm.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        actorId: this.actorId,
        name,
        // '' clears; null would leave the description as it is (#316).
        description: text,
      };
      // #611: sent only when the user picked one, so a kind nobody chose stays open for a domain
      // update to fill in.
      if (this.detailsForm.controls.kind.dirty) input['kind'] = this.detailsForm.controls.kind.value;
      if (this.version != null) input['version'] = this.version;

      const result = await this.commandService.execute('EditActor', input);
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      const wasCreate = this.actorId == null;
      if (wasCreate) {
        this.projectService.notifyTreeChanged();
      }

      const saved = result.entity as ActorDto | null;
      if (saved) {
        this.actorId = saved.id;
        this.version = saved.version;
        this.takeReview(saved);
        this.actorName.set(saved.name);
      }
      this.detailsForm.markAsPristine();
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Actor saved.' });

      // Hydrate goals / referencedBy and start the SSE subscription the first time the actor
      // exists, so step 2 has something to render.
      if (wasCreate && this.actorId != null) {
        await this.loadActor(false);
      }
      return result;
    } catch {
      return {
        success: false,
        entityType: 'Actor',
        entity: null,
        error: 'Save failed.',
        violations: null,
      };
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * If `result` is an optimistic-lock conflict (HTTP 409), refetch so the held version is
   * current and the user can retry. Returns whether it handled the result.
   */
  private async recoverFromStaleVersion(result: CommandResult<unknown>): Promise<boolean> {
    if (!isStaleVersion(result) || this.actorId == null) {
      return false;
    }
    await this.loadActor(false);
    return true;
  }

  /** Edit-mode Save. */
  async onSave(): Promise<void> {
    this.submitted.set(true);
    if (this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      return;
    }

    const result = await this.saveDetails();
    if (result.success) {
      return;
    }
    if (await this.recoverFromStaleVersion(result)) {
      this.showError(STALE_VERSION_MESSAGE);
      return;
    }
    this.showError(result.error ?? 'Save failed.');
    this.retryable.set(isNetworkError(result));
  }

  onCopy(): void {
    this.confirmationService.confirm({
      message: 'Create a copy of this actor?',
      accept: async () => {
        const result = await this.commandService.execute('CopyActor', {
          projectName: this.projectName,
          actorId: this.actorId
        });
        if (result.success && result.entity) {
          this.projectService.notifyTreeChanged();
          const copy = result.entity as ActorDto;
          this.router.navigate(['/projects', this.projectName, 'actors', copy.entityKey ?? copy.id]);
        } else {
          this.showError(result.error ?? 'Copy failed.');
        }
      }
    });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this actor?',
      accept: async () => {
        const result = await this.commandService.execute('DeleteActor', {
          projectName: this.projectName,
          actorId: this.actorId,
          version: this.version
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          // Nothing left to guard against - don't let the dirty check block the exit.
          this.detailsForm.markAsPristine();
          this.returnToWhereItWasOpened();
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  async onGoalSelected(goal: EntityReferenceDto): Promise<void> {
    this.showGoalSelector = false;
    try {
      const result = await this.commandService.execute('AddGoalToGoalContainer', {
        projectName: this.projectName,
        goalContainerId: this.actorId,
        goalId: goal.id,
        containerType: 'Actor'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as ActorDto | null);
        this.messageService.add({ severity: 'success', summary: 'Goal added', detail: `"${goal.name}" added successfully.` });
        this.goalsSection?.announceAdded(goal.name);
      } else {
        this.showError(result.error ?? 'Failed to add goal.');
      }
    } catch {
      this.showError('Failed to add goal.');
    }
  }

  async onRemoveGoal(goal: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveGoalFromGoalContainer', {
        projectName: this.projectName,
        goalContainerId: this.actorId,
        goalId: goal.id,
        containerType: 'Actor'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as ActorDto | null);
        this.messageService.add({ severity: 'info', summary: 'Goal removed', detail: `"${goal.name}" removed.` });
        this.goalsSection?.announceRemoved(goal.name);
      } else {
        this.showError(result.error ?? 'Failed to remove goal.');
      }
    } catch {
      this.showError('Failed to remove goal.');
    }
  }

  /**
   * Reverse-add: add THIS actor into the picked container (story / use case). AddActorToActorContainer
   * merges the CONTAINER, not the actor, so its response is the container DTO — we reload the actor to
   * refresh its referenced-by lists rather than adopting `result.entity`.
   */
  async onReferrerSelected(ref: EntityReferenceDto): Promise<void> {
    this.showReferrerSelector = false;
    try {
      const result = await this.commandService.execute('AddActorToActorContainer', {
        projectName: this.projectName,
        actorContainerId: ref.id,
        actorId: this.actorId,
        containerType: ref.entityType
      });
      if (result.success) {
        await this.loadActor(false);
        this.messageService.add({ severity: 'success', summary: 'Reference added', detail: 'Reference added.' });
        this.actorReferencedBySection?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add reference.');
      }
    } catch {
      this.showError('Failed to add reference.');
    }
  }

  async onRemoveReferrer(ref: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveActorFromActorContainer', {
        projectName: this.projectName,
        actorContainerId: ref.id,
        actorId: this.actorId,
        containerType: ref.entityType
      });
      if (result.success) {
        await this.loadActor(false);
        this.messageService.add({ severity: 'info', summary: 'Reference removed', detail: 'Reference removed.' });
        this.actorReferencedBySection?.announceRemoved(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to remove reference.');
      }
    } catch {
      this.showError('Failed to remove reference.');
    }
  }

  onBack(): void {
    this.returnToWhereItWasOpened();
  }

  /** The Actors list, or the Model page when the actor was opened from there (#621). */
  private returnToWhereItWasOpened(): void {
    returnToList(this.router, this.projectName, openedFromList(this.router, this.projectName, 'model') ? 'model' : 'actors');
  }
}
