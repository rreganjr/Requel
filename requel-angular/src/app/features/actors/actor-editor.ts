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
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal, ViewChild,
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
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ACTOR_KIND_LABELS, ActorDto, ActorKind, ActorUseDto, actorUsage } from '../../models/actor';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ActorService } from '../../core/actor.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { ListReturn, carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { StreamEventEnvelope } from '../../models/stream';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent, RelationshipTag } from '../../shared/app-relationship-section';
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
import { ENTITY_ICONS, ItemRef, entityRoute, itemRef } from '../../shared/entity-routes';
import { AppTagComponent } from '../../shared/app-tag';
import { paragraphsOf } from '../../shared/paragraphs';

/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This actor was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This actor was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This actor was changed elsewhere. Your unsaved changes are preserved.';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actor-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, ReviewStatusComponent,
            TermsUsedComponent, AiReviewButtonComponent, AppTagComponent, RouterLink, NgTemplateOutlet, ReactiveFormsModule,
            ButtonModule, InputText, TextareaModule, SelectModule, RelationshipSectionComponent,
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
                         (dismissUpdate)="keepDraft()" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="actor-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> {{ listReturn.label }}
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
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
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              <app-tag tone="neutral" variant="pill" [label]="kindLabel()" data-testid="actor-header-kind" />
              <app-review-status class="rq-item-review" [projectName]="projectName" entityType="Actor"
                                 [entityId]="actorId" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
          }
        </ng-container>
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
          }
        </ng-template>

        <!-- #630: the saved actor. Someone who can edit it lands on the form, and anyone else on the description. -->
        <ng-template rqEditorTab="actor" rqEditorTabFor="read">
          <div class="rq-panel" data-testid="actor-reader">
            <div class="rq-prose">
              @for (paragraph of paragraphs(); track $index) {
                <p>{{ paragraph }}</p>
              } @empty {
                <p class="rq-prose-empty" data-testid="actor-reader-empty">This actor has no description yet.</p>
              }
              <app-terms-used [projectName]="projectName" [name]="actor()?.name" [text]="actor()?.text" />
            </div>
            <div class="rq-panel-foot">
              <span class="usage" data-testid="actor-reader-usage">
                <i class="pi pi-link" aria-hidden="true"></i> {{ usage() || 'No goals, use cases or stories yet' }}
              </span>
              <a class="rq-action-link" [routerLink]="[]" [queryParams]="{ tab: 'traceability' }" queryParamsHandling="merge"
                 [state]="listState" data-testid="actor-view-traceability">
                View traceability <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </ng-template>
        <ng-template rqEditorTab="actor" rqEditorTabFor="edit">
          <section class="rq-panel rq-form-panel" aria-labelledby="actorFormTitle" data-testid="actor-edit-form">
            <div class="rq-form-head">
              <h2 id="actorFormTitle" class="rq-subheading">Edit actor</h2>
              <div class="form-actions">
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="Actor" [entityId]="actorId" findingsPlace="under Notes & issues"
                                      [dirty]="hasUnsavedChanges()" />
                <p-button label="Save actor" icon="pi pi-check" data-testid="actor-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              </div>
            </div>
            <div class="actor-form-body">
              <ng-container [ngTemplateOutlet]="detailsFields" [ngTemplateOutletContext]="{ stacked: true }" />
            </div>
          </section>
        </ng-template>
        <ng-template rqEditorTab="traceability">
          <div class="rq-item-sections">
            <ng-container [ngTemplateOutlet]="goalsSection"
                          [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
            <app-relationship-section #actorUseCasesSection
              title="Use cases" layout="rows" [items]="useCases()"
              [canAdd]="canEdit() && actorId != null" [canRemove]="canEdit()" [canRemoveRow]="isAdditional"
              addLabel="Add to use case" addTestid="actor-add-to-use-case"
              removeTestid="actor-remove-from-use-case" rowTestid="actor-use-case-row" testid="actor-use-cases"
              emptyText="No use case has this actor yet."
              linkTestid="actor-use-case-link" [rowIcon]="icons['UseCase']" [rowText]="nameOf" [rowLink]="linkOf"
              [rowTag]="roleOf" [rowMeta]="otherRoleOf" [removeAriaLabel]="useRemoveAria" [trackBy]="refTrackBy"
              (add)="addingTo.set('UseCase')" (remove)="onRemoveUse($event)" />
            <app-relationship-section #actorStoriesSection
              title="Stories" layout="rows" [items]="stories()"
              [canAdd]="canEdit() && actorId != null" [canRemove]="canEdit()" [canRemoveRow]="isAdditional"
              addLabel="Add to story" addTestid="actor-add-to-story"
              removeTestid="actor-remove-from-story" rowTestid="actor-story-row" testid="actor-stories"
              emptyText="No story has this actor yet."
              linkTestid="actor-story-link" [rowIcon]="icons['Story']" [rowText]="nameOf" [rowLink]="linkOf"
              [rowTag]="roleOf" [rowMeta]="otherRoleOf" [removeAriaLabel]="useRemoveAria" [trackBy]="refTrackBy"
              (add)="addingTo.set('Story')" (remove)="onRemoveUse($event)" />
          </div>
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            entityType="Goal"
            [projectName]="projectName"
            [excludeIds]="goalIds()"
            [visible]="showGoalSelector"
            (selected)="onGoalSelected($event)"
            (closed)="showGoalSelector = false" />

          <!-- One picker for each type: a use case and a story can have the same id. -->
          <app-entity-selector-dialog
            entityType="UseCase"
            title="Add to Use Case"
            [projectName]="projectName"
            [excludeIds]="idsOf(useCases())"
            [visible]="addingTo() === 'UseCase'"
            (selected)="onContainerSelected($event, 'UseCase')"
            (closed)="stopAddingTo('UseCase')" />

          <app-entity-selector-dialog
            entityType="Story"
            title="Add to Story"
            [projectName]="projectName"
            [excludeIds]="idsOf(stories())"
            [visible]="addingTo() === 'Story'"
            (selected)="onContainerSelected($event, 'Story')"
            (closed)="stopAddingTo('Story')" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies, used by both the wizard and the tabs so the two modes cannot drift apart: the
        wizard shows the fields beside their labels and the goals as a table, and the saved actor's page
        the fields under them (stacked) and the goals as rows. Controls bind [formControl], not
        formControlName: these are projected into the wizard, where formControlName would look for a
        parent formGroup that is not there.
      -->
      <ng-template #detailsFields let-stacked="stacked">
        <div [class.actor-fields]="stacked">
          <app-field label="Name" controlId="name" [stacked]="!!stacked" [divider]="!stacked" [control]="detailsForm.controls.name"
                     [errorMessages]="nameErrors" [submitted]="submitted()">
            <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
                   [attr.maxlength]="nameMaxLength"
                   placeholder="Actor name" data-testid="actor-name" />
          </app-field>

          <app-field label="Kind" controlId="actorKindInput" [stacked]="!!stacked" [divider]="!stacked" [helperBelow]="!!stacked"
                     helper="Person, or another system such as a payment provider."
                     [control]="detailsForm.controls.kind" [submitted]="submitted()">
            <p-select appFieldControl inputId="actorKindInput" data-testid="actor-kind"
                      [formControl]="detailsForm.controls.kind" [options]="kindOptions"
                      optionLabel="label" optionValue="value" [styleClass]="stacked ? 'w-full' : ''" />
          </app-field>
        </div>

        <app-field label="Description" controlId="text" [stacked]="!!stacked" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [class.actor-text]="stacked" [formControl]="detailsForm.controls.text" id="text"
                    [rows]="stacked ? 8 : 4" appAutoGrow
                    placeholder="Actor description" data-testid="actor-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #goalsSection let-heading="heading" let-layout="layout">
        <app-relationship-section #actorGoalsSection
          title="Goals" [showHeading]="heading" [layout]="layout ?? 'table'"
          [items]="goals()" [headers]="['Name']"
          [canAdd]="canEdit() && actorId != null" [canRemove]="canEdit()"
          addLabel="Add goal" addTestid="actor-add-goal"
          removeTestid="actor-remove-goal" rowTestid="actor-goal-row" testid="actor-goals"
          emptyText="No goals linked yet."
          [unsavedHint]="actorId == null ? unsavedHint : undefined"
          linkTestid="actor-goal-link" [rowIcon]="icons['Goal']" [rowText]="nameOf" [rowLink]="linkOf"
          [removeAriaLabel]="goalRemoveAria" [trackBy]="refTrackBy"
          (add)="showGoalSelector = true" (remove)="onRemoveGoal($event)">
          <ng-template #row let-g>
            <td><a class="entity-link" data-testid="actor-goal-link" [routerLink]="linkOf(g)">{{ g.name }}</a></td>
          </ng-template>
        </app-relationship-section>
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
    .form-actions { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .usage { display: inline-flex; align-items: center; gap: var(--rq-space-2); margin-right: auto;
      color: var(--p-text-secondary-color); }
    .usage .pi { color: var(--p-primary-color); }
    .actor-form-body { container-type: inline-size; padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .actor-fields { display: grid; grid-template-columns: 2fr 1fr; gap: 0 var(--rq-space-4); }
    .actor-fields input { width: 100%; }
    @container (max-width: 40rem) { .actor-fields { grid-template-columns: 1fr; } }
    .actor-text { line-height: 1.6; }
  `]
})
export class ActorEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  /** The actor as last read or saved; what its page shows, whatever the form holds. */
  readonly actor = signal<ActorDto | null>(null);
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
    if (entity.id !== this.actorId) return;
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

  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'actor', label: 'Actor' },
    { key: 'traceability', label: 'Traceability',
      count: (this.goals().length + this.useCases().length + this.stories().length) || null },
  ]);
  /** What to go back to: the list as it was (#632), or the Model page when it was opened there (#621). */
  listReturn: Pick<ListReturn, 'label' | 'commands' | 'queryParams'> = { label: 'Actors', commands: [], queryParams: {} as Params };
  protected readonly listState = carriedListState();

  /** #630: the description's paragraphs, for the page to read. */
  readonly paragraphs = computed(() => paragraphsOf(this.actor()?.text));
  readonly kindLabel = computed(() => ACTOR_KIND_LABELS[this.actor()?.kind ?? 'PERSON']);
  readonly goals = computed(() => this.actor()?.goals ?? []);
  goalIds = computed(() => this.idsOf(this.goals()));
  /** #630: the use cases and the stories the actor is in, with its role in each. */
  readonly useCases = computed(() => (this.actor()?.uses ?? []).filter(u => u.entityType === 'UseCase'));
  readonly stories = computed(() => (this.actor()?.uses ?? []).filter(u => u.entityType === 'Story'));
  readonly usage = computed(() => actorUsage(this.useCases().length, this.stories().length, this.goals().length));

  readonly icons = ENTITY_ICONS;
  readonly nameOf = (x: EntityReferenceDto) => x.name;
  readonly linkOf = (x: EntityReferenceDto) => entityRoute(this.projectName, x.entityType, x.id, x.entityKey);
  readonly roleOf = (use: ActorUseDto): RelationshipTag => use.primary
    ? { label: 'Primary actor', tone: 'primary' } : { label: 'Additional actor', tone: 'neutral' };
  /** Says what the remove button beside a primary actor is for. */
  readonly otherRoleOf = (use: ActorUseDto) => use.primary && use.additional ? 'Also an additional actor' : null;
  /** The primary actor is changed in the use case or story itself, so only the other link is removed here. */
  readonly isAdditional = (use: ActorUseDto) => use.additional;
  readonly useRemoveAria = (use: ActorUseDto) => 'Remove as an additional actor of ' + use.name;
  /** Only the wizard's first step has nothing saved yet; without that check a reader would see it too. */
  readonly unsavedHint = 'Save the actor\'s details first to add goals.';
  /** Accessible name for each goal's remove button. */
  goalRemoveAria = (g: EntityReferenceDto): string => 'Remove goal ' + g.name;
  refTrackBy = (x: EntityReferenceDto) => x.id;

  idsOf(items: { id: number | null }[]): number[] {
    return items.map(item => item.id).filter((id): id is number => id !== null);
  }

  showGoalSelector = false;
  /** #630: the type of item the actor is being added to; its picker is open. */
  readonly addingTo = signal<ActorUseDto['entityType'] | null>(null);
  stopAddingTo(type: ActorUseDto['entityType']): void {
    this.addingTo.update(open => open === type ? null : open);
  }
  @ViewChild('actorGoalsSection') goalsSection?: RelationshipSectionComponent<EntityReferenceDto>;
  @ViewChild('actorUseCasesSection') useCasesSection?: RelationshipSectionComponent<ActorUseDto>;
  @ViewChild('actorStoriesSection') storiesSection?: RelationshipSectionComponent<ActorUseDto>;

  saving = signal(false);
  /** True once a save/commit has been attempted, so untouched invalid fields explain themselves. */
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
  /** #626: the actor the form's unsaved changes were made to. */
  private draftOf: ActorDto | null = null;
  /** #626: goes up with each address, so an answer for the actor before this one is dropped. */
  private visit = 0;
  /** The reads so far, and the last one taken. A use added or removed doesn't change the actor's version. */
  private reads = 0;
  private takenRead = 0;
  /** The error from adding or removing a link, which the next one clears. A save's stays for its Retry. */
  private linkError: string | null = null;
  private readonly destroyRef = inject(DestroyRef);
  /** The actor whose live updates are on. */
  private followedId: number | null = null;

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
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => void this.onEvent(e));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.visit++;
      this.projectName = params.get('name') ?? '';
      this.listReturn = openedFromList(this.router, this.projectName, 'model')
        ?? openedFromList(this.router, this.projectName, 'actors')
        ?? { label: 'Actors', commands: ['/projects', this.projectName, 'actors'], queryParams: {} };
      const idParam = params.get('actorId') ?? '';
      const isNew = idParam === 'new';

      // Another actor can open in the same page (a copy, Back). The guard has asked about the changes
      // to the last one. Nothing of it may end up in this one: not those changes, its errors, or
      // anything typed before this one is here. All of it before the awaits in open().
      this.detailsForm.markAsPristine();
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
      this.actorId = typeof this.pageRef === 'number' ? this.pageRef : null;
      this.version = null;
      this.draftOf = null;

      // The wizard has nothing to load, so it shows at once (#185), and what is typed while the
      // permissions load is kept.
      this.loading.set(!isNew);
      if (isNew) {
        this.actor.set(null);
        this.review.set(null);
        this.wizardStep = 'details';
        this.detailsForm.reset({ name: '', kind: 'PERSON', text: '' });
      }
      void this.open();
    });
  }

  /** Loads what the page needs, then the actor, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load actor.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit || this.isNew()) return;
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    await this.loadActor();
  }

  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    // It can say that the unsaved changes are still here.
    this.showError(null);
    this.detailsForm.markAsPristine();
    // Typing on before it arrives makes new unsaved changes, and the banner comes back for them.
    if (await this.loadActor(false) && !this.hasUnsavedChanges()) {
      this.announcer.announce('Actor reloaded.');
    }
  }

  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * actor (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  async onIssueResolved(): Promise<void> {
    await this.loadActor(false, 'Resolving the issue changed this actor. Your unsaved changes are preserved.');
  }

  /**
   * #626: whether what the unsaved changes were made to is no longer what is saved. A goal, use case or
   * story linked meanwhile changes the actor as well, but nothing a save of the form would overwrite.
   * Neither would a kind nobody touched here, since it isn't sent (#611).
   */
  private draftIsBehind(): boolean {
    const [then, now] = [this.draftOf, this.actor()];
    return then?.name !== now?.name || (then?.text ?? '') !== (now?.text ?? '')
      || (this.detailsForm.controls.kind.dirty && then?.kind !== now?.kind);
  }

  private warnIfDraftIsBehind(message = CHANGED_ELSEWHERE): void {
    if (!this.hasUnsavedChanges() || this.updateAvailable() || !this.draftIsBehind()) return;
    this.updateAvailable.set(true);
    this.announcer.announce(message);
  }

  /** The banner was dismissed: the unsaved changes stay, now made to the actor as it is saved. */
  keepDraft(): void {
    this.updateAvailable.set(false);
    this.draftOf = this.actor();
  }

  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty;
  }

  /** Edit-mode Save: blocked on invalid, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.detailsForm.dirty && !this.saving();
  }

  ngOnDestroy(): void {
    if (this.followedId != null) {
      void this.eventStreamService.removeSubscription('Actor', this.followedId);
    }
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /**
   * Reads the actor and takes it ({@link takeActor}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch and 409 recovery - where
   *                 blanking the form the user is looking at would be worse than a stale moment,
   *                 and where a failure belongs in the inline message rather than in place of the
   *                 form. Mirrors `scenario-editor`.
   * @param warning  what to say when the user has unsaved changes to an actor that is now different.
   * @returns whether the actor was read
   */
  private async loadActor(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    const read = ++this.reads;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const a = await this.actorService.getActor(this.projectName, this.actorId ?? this.pageRef!);
      if (visit !== this.visit) return false;
      this.actorId = a.id;
      // Answers can come out of order: with the actor from before a save, or from before the last link.
      if (this.version == null || a.version > this.version || (a.version === this.version && read > this.takenRead)) {
        this.takenRead = read;
        this.takeActor(a, warning);
      }
      this.follow(a.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load actor.');
      } else {
        this.showError('Failed to load actor.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the actor as the server has it now, from a read or from a command that linked something to
   * it. Its version and lists always; the form only while it has no unsaved changes, and otherwise
   * with a warning when what the form edits is now different (#185, #626).
   *
   * The version and the form go together. Saving sends the version, so a new one beside a form that
   * still shows the old text would let that save overwrite someone else's change unseen.
   */
  private takeActor(a: ActorDto, warning?: string): void {
    this.actor.set(a);
    this.version = a.version;
    this.takeReview(a);
    if (!this.hasUnsavedChanges()) {
      this.draftOf = a;
      this.actorName.set(a.name);
      this.detailsForm.reset({ name: a.name, kind: a.kind ?? 'PERSON', text: a.text ?? '' });
      return;
    }
    // Typed before the first read answered: there was no actor for the changes to be made to.
    this.draftOf ??= a;
    // A kind that wasn't picked here isn't sent, so the form shows the one that will stay.
    const kind = this.detailsForm.controls.kind;
    if (!kind.dirty) kind.reset(a.kind ?? 'PERSON');
    this.warnIfDraftIsBehind(warning);
  }

  /** Live updates for the actor on the page, and no longer for the one before it. */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Actor', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Actor', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Actor' || this.actorId == null || envelope.targetId !== this.actorId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This actor was deleted in another session.');
      return;
    }
    // Asked after the read, since the user can start typing while it is on its way.
    if (await this.loadActor(false) && !this.hasUnsavedChanges()) {
      this.announcer.announceThrottled('Actor:' + this.actorId, 'This actor was updated.');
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
   * An in-progress edit survives, and an answer for an actor that is no longer on the page is dropped.
   */
  private applyAssociationResult(entity: ActorDto | null): void {
    if (!entity || entity.id !== this.actorId) {
      return;
    }
    if (this.version != null && entity.version <= this.version) {
      return;
    }
    this.takeActor(entity);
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
    request.fail(await this.recoverFromStaleVersion(result) ?? result.error ?? 'Save failed.');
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
    const visit = this.visit;
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const sent = this.detailsForm.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        actorId: this.actorId,
        name: sent.name,
        // '' clears; null would leave the description as it is (#316).
        description: sent.text,
      };
      // #611: sent only when the user picked one, so a kind nobody chose stays open for a domain
      // update to fill in.
      if (this.detailsForm.controls.kind.dirty) input['kind'] = sent.kind;
      if (this.version != null) input['version'] = this.version;

      const wasCreate = this.actorId == null;
      const result = await this.commandService.execute('EditActor', input);
      if (result.success && wasCreate) {
        this.projectService.notifyTreeChanged();
      }
      // Another actor is on the page by now.
      if (visit !== this.visit) {
        return result;
      }
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      // What was typed while the save was on its way isn't saved yet.
      const now = this.detailsForm.getRawValue();
      if (sent.name === now.name && sent.kind === now.kind && sent.text === now.text) {
        this.detailsForm.markAsPristine();
      }
      this.updateAvailable.set(false);
      const saved = result.entity as ActorDto | null;
      if (saved) {
        this.actorId = saved.id;
        this.draftOf = saved;
        // Someone else can have saved after this did, and their actor be here first.
        const latest = this.actor();
        this.takeActor(latest?.id === saved.id && latest.version > saved.version ? latest : saved);
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Actor saved.' });

      // Hydrate the goals and start the SSE subscription the first time the actor exists, so step 2
      // has something to render.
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
      if (visit === this.visit) this.saving.set(false);
    }
  }

  /**
   * If `result` is an optimistic-lock conflict (HTTP 409), refetch so the held version is current and
   * the user can retry. The form keeps what was typed, and the banner offers the other version when a
   * field of the form is what changed. Returns what to tell the user, or null for another result.
   */
  private async recoverFromStaleVersion(result: CommandResult<unknown>): Promise<string | null> {
    if (!isStaleVersion(result) || this.actorId == null) {
      return null;
    }
    return await this.loadActor(false) ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE;
  }

  /** Edit-mode Save. */
  async onSave(): Promise<void> {
    this.submitted.set(true);
    if (this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      return;
    }

    const visit = this.visit;
    const result = await this.saveDetails();
    const stale = visit === this.visit ? await this.recoverFromStaleVersion(result) : null;
    if (result.success || visit !== this.visit) {
      return;
    }
    if (stale) {
      this.showError(stale);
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
    const stories = this.stories().filter(use => use.primary).length;
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this actor?' + (stories
        ? ` ${stories === 1 ? '1 story' : stories + ' stories'} will have no primary actor.` : ''),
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
          this.onBack();
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  async onGoalSelected(goal: EntityReferenceDto): Promise<void> {
    this.showGoalSelector = false;
    const result = await this.link('AddGoalToGoalContainer',
      { goalContainerId: this.actorId, goalId: goal.id, containerType: 'Actor' }, 'Failed to add goal.');
    if (!result) return;
    this.applyAssociationResult(result.entity as ActorDto | null);
    this.messageService.add({ severity: 'success', summary: 'Goal added', detail: `"${goal.name}" added successfully.` });
    this.goalsSection?.announceAdded(goal.name);
  }

  async onRemoveGoal(goal: EntityReferenceDto): Promise<void> {
    const result = await this.link('RemoveGoalFromGoalContainer',
      { goalContainerId: this.actorId, goalId: goal.id, containerType: 'Actor' }, 'Failed to remove goal.');
    if (!result) return;
    this.applyAssociationResult(result.entity as ActorDto | null);
    this.messageService.add({ severity: 'info', summary: 'Goal removed', detail: `"${goal.name}" removed.` });
    this.goalsSection?.announceRemoved(goal.name);
  }

  /** #630: makes this actor an additional actor of the picked use case or story. */
  async onContainerSelected(ref: EntityReferenceDto, type: ActorUseDto['entityType']): Promise<void> {
    this.stopAddingTo(type);
    const into = type === 'UseCase' ? 'use case' : 'story';
    if (await this.changeUse('AddActorToActorContainer', type, ref.id, `Failed to add the actor to the ${into}.`)) {
      this.messageService.add({ severity: 'success', summary: `Added to ${into}`, detail: `Now an additional actor of "${ref.name}".` });
      this.sectionOf(type)?.announceAdded(ref.name);
    }
  }

  /** Takes this actor out of the item's additional actors. Its primary actor stays, also when that is this one. */
  async onRemoveUse(use: ActorUseDto): Promise<void> {
    const from = use.entityType === 'UseCase' ? 'use case' : 'story';
    if (await this.changeUse('RemoveActorFromActorContainer', use.entityType, use.id, `Failed to remove the actor from the ${from}.`)) {
      this.messageService.add({ severity: 'info', summary: `Removed from ${from}`, detail: `No longer an additional actor of "${use.name}".` });
      this.sectionOf(use.entityType)?.announceRemoved(use.name);
    }
  }

  /** Its answer is the use case or story, not this actor, so the actor is read again for its uses. */
  private async changeUse(command: string, containerType: string, actorContainerId: number | null, failure: string): Promise<boolean> {
    const visit = this.visit;
    if (!await this.link(command, { actorContainerId, actorId: this.actorId, containerType }, failure)) return false;
    await this.loadActor(false);
    return visit === this.visit;
  }

  /** Adds or removes a link. Returns null when that failed, or when another actor is on the page by now. */
  private async link(command: string, input: Record<string, unknown>, failure: string): Promise<CommandResult<unknown> | null> {
    const visit = this.visit;
    if (this.linkError && this.errorMessage() === this.linkError) this.showError(null);
    let result: CommandResult<unknown> | null = null;
    let error: string | null = null;
    try {
      result = await this.commandService.execute(command, { projectName: this.projectName, ...input });
      if (!result.success) error = result.error ?? failure;
    } catch {
      error = failure;
    }
    if (visit !== this.visit) return null;
    this.linkError = error;
    if (error) this.showError(error);
    return error ? null : result;
  }

  private sectionOf(type: ActorUseDto['entityType']): RelationshipSectionComponent<ActorUseDto> | undefined {
    return type === 'UseCase' ? this.useCasesSection : this.storiesSection;
  }

  /** The Actors list, or the Model page when the actor was opened from there (#621). */
  onBack(): void {
    returnToList(this.router, this.projectName, openedFromList(this.router, this.projectName, 'model') ? 'model' : 'actors');
  }
}
