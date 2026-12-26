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
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal, viewChild, ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { ReviewStatusComponent } from '../../shared/review-status';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SelectModule } from '@openng/optimus-ui/select';
import { AnnouncerService } from '../../core/announcer.service';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { CommandResult } from '../../models/command';
import { GoalDto, GoalRelationDto, GoalRelationTypeDto } from '../../models/goal';
import { EntityReferenceDto } from '../../models/entity-reference';
import { StreamEventEnvelope } from '../../models/stream';
import { GoalService } from '../../core/goal.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { openedFromList, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { TagSelectorComponent } from '../../shared/tag-selector';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import {
  AppFormWizardComponent,
  AppWizardStepComponent,
  WizardCommitRequest,
} from '../../shared/app-form-wizard';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import { paragraphsOf } from '../../shared/paragraphs';
import { GoalRelatedComponent } from './goal-related';
import { GoalTraceabilityComponent, goalReferences, referenceType } from './goal-traceability';
import { relatedGoals } from './related-goals';
import { ReviewConsistencyLinkComponent } from '../consistency/review-consistency-link';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This goal was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This goal was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This goal was changed elsewhere. Your unsaved changes are preserved.';

/** What the form edits, from a goal or from the form itself. */
interface GoalDetails { name: string; text: string | null }

function sameDetails(a: GoalDetails | null, b: GoalDetails | null): boolean {
  return a?.name === b?.name && (a?.text ?? '') === (b?.text ?? '');
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, ReviewStatusComponent, ReviewConsistencyLinkComponent,
            TermsUsedComponent, AiReviewButtonComponent, RouterLink, FormsModule, ReactiveFormsModule, NgTemplateOutlet,
            ButtonModule, InputText, TextareaModule, SelectModule,
            DialogModule, ConfirmDialogModule, EntitySelectorDialogComponent,
            RelationshipSectionComponent, GoalRelatedComponent, GoalTraceabilityComponent,
            TagSelectorComponent, AppFieldComponent,
            AppFieldControlDirective, AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="goal-editor" data-testid="goal-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Goal' : goalName()" entityLabel="Goal"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'goals']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="goal-editor-error"
                         [updateAvailable]="updateAvailable()" updateTestid="goal-update-banner"
                         [projectName]="projectName" entityType="Goal" [entityId]="goalId" testid="goal-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="keepDraft()" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="goal-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Goals
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (!isNew()) {
            @if (entityKey(); as key) { <app-review-consistency-link [projectName]="projectName" [itemKey]="key" /> }
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary" data-testid="goal-copy"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="goal-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              <app-review-status class="rq-item-review" [projectName]="projectName" entityType="Goal"
                                 [entityId]="goalId" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard so Tags and Relations are reachable before the first
              save. Step 1 commits EditGoal on Continue, which is what gives steps 2 and 3
              the persisted goalId they need.
            -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New goal steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="goal-wizard"
            >
              <app-wizard-step key="details" label="Details" helper="Name and description"
                               [form]="detailsForm">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="tags" label="Tags" helper="Categorise this goal" [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="tagsSection" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="relations" label="Relations" helper="Link to other goals"
                               [optional]="true">
                <ng-template>
                  <!-- heading: false — the wizard panel's own h2 already reads "Relations". -->
                  <ng-container [ngTemplateOutlet]="relationsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          }
        </ng-template>

        <!-- #627: the saved goal. Someone who can edit it lands on the form, and anyone else on its text. -->
        <ng-template rqEditorTab="goal" rqEditorTabFor="read">
          <div class="rq-panel goal-reader" data-testid="goal-reader">
            <div class="rq-prose">
              @for (paragraph of paragraphs(); track $index) {
                <p>{{ paragraph }}</p>
              } @empty {
                <p class="rq-prose-empty" data-testid="goal-reader-empty">This goal has no description yet.</p>
              }
              <app-terms-used [projectName]="projectName" [name]="goal()?.name" [text]="goal()?.text" />
            </div>
            <app-tag-selector [strip]="true" [projectName]="projectName" entityType="Goal" [entityId]="goalId" />
          </div>
        </ng-template>
        <ng-template rqEditorTab="goal" rqEditorTabFor="edit">
          <section class="rq-panel rq-form-panel" aria-labelledby="goalFormTitle" data-testid="goal-edit-form">
            <div class="rq-form-head">
              <h2 id="goalFormTitle" class="rq-subheading">Edit goal</h2>
              <div class="form-actions">
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="Goal" [entityId]="goalId" findingsPlace="under Notes & issues"
                                      [dirty]="hasUnsavedChanges()" />
                <p-button label="Save goal" icon="pi pi-check" data-testid="goal-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              </div>
            </div>
            <div class="goal-form-body">
              <ng-container [ngTemplateOutlet]="detailsFields" [ngTemplateOutletContext]="{ stacked: true }" />
            </div>
            <app-tag-selector [strip]="true" [projectName]="projectName" entityType="Goal" [entityId]="goalId" [canEdit]="true" />
          </section>
        </ng-template>
        <ng-template rqEditorTab="related">
          @if (goal(); as g) {
            <app-goal-related [projectName]="projectName" [goal]="g" [related]="related()" [canEdit]="canEdit()"
                              (add)="showRelationSelector = true" (remove)="onDeleteRelation($event)" />
          }
        </ng-template>
        <ng-template rqEditorTab="traceability">
          @if (goal(); as g) {
            <app-goal-traceability [projectName]="projectName" [goal]="g" [canEdit]="canEdit()"
                                   (add)="showReferrerSelector = true" (remove)="onRemoveReferrer($event)" />
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <!-- Add Relation Dialog -->
          <app-entity-selector-dialog
            [visible]="showRelationSelector"
            [projectName]="projectName"
            entityType="Goal"
            [excludeIds]="excludeGoalIds()"
            (selected)="onRelationGoalSelected($event)"
            (closed)="showRelationSelector = false" />

          <!-- Add Reference (reverse-association) Dialog -->
          <app-entity-selector-dialog
            [visible]="showReferrerSelector"
            [projectName]="projectName"
            [entityTypes]="goalReferrerTypes"
            title="Add Reference"
            [excludeRefs]="existingReferrers()"
            (selected)="onReferrerSelected($event)"
            (closed)="showReferrerSelector = false" />

          <!-- Relation Type Dialog -->
          <p-dialog [visible]="relationDialogVisible()" (visibleChange)="relationDialogVisible.set($event)"
                    (onHide)="onRelationDialogHide()" [modal]="true" [focusOnShow]="true" [dismissableMask]="true"
                    closeAriaLabel="Close" [style]="{ width: '25rem' }" appendTo="body" [header]="relationDialogHeader()"
                    data-testid="goal-relation-type-dialog">
            <div class="dialog-body">
              <p-select [(ngModel)]="newRelationType" data-testid="goal-relation-type-select" [options]="relationTypeOptions()"
                        placeholder="Select relation type" appendTo="body" ariaLabel="Relation type" />
              <p class="relation-type-description" data-testid="goal-relation-type-description">
                {{ relationTypeDescription(newRelationType) }}
              </p>
              <div class="dialog-actions">
                <p-button label="Add" icon="pi pi-check" data-testid="goal-relation-add" (onClick)="onConfirmRelation()" />
                <p-button label="Cancel" severity="secondary" [outlined]="true"
                          (onClick)="relationDialogVisible.set(false)" />
              </div>
            </div>
          </p-dialog>

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies. The wizard shows the fields beside their labels, and the saved goal's page
        shows them under (stacked); the tags and relations are the wizard's other two steps. Controls
        bind with [formControl], not formControlName: these templates are projected into the wizard,
        where formControlName would look for a parent formGroup that is not there.
      -->
      <ng-template #detailsFields let-stacked="stacked">
        <app-field label="Name" [helper]="stacked ? '' : 'Short and outcome-focused.'" [stacked]="!!stacked" [divider]="!stacked"
                   [control]="detailsForm.controls.name"
                   [errorMessages]="nameErrors"
                   [submitted]="submitted()">
          <input appFieldControl pInputText [class.goal-name]="stacked" [formControl]="detailsForm.controls.name"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Goal name" data-testid="goal-name" />
        </app-field>

        <app-field label="Description" [stacked]="!!stacked" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [class.goal-text]="stacked" [formControl]="detailsForm.controls.text"
                    [rows]="stacked ? 7 : 4" appAutoGrow
                    placeholder="Goal description" data-testid="goal-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #tagsSection>
        @if (goalId != null) {
          <app-tag-selector
            [projectName]="projectName"
            entityType="Goal"
            [entityId]="goalId"
            [canEdit]="canEdit()" />
        } @else {
          <p class="empty-text">Save the goal's details first to add tags.</p>
        }
      </ng-template>

      <ng-template #relationsSection let-heading="heading">
        <app-relationship-section #goalRelationSection
          title="This Goal's Relations" [showHeading]="heading" [colWidths]="relColWidths"
          description="How this goal relates to other goals."
          [items]="goal()?.relationsFromThisGoal ?? []" [headers]="['Goal', 'Type']"
          [canAdd]="canEdit() && goalId != null"
          addLabel="Add Relation" addTestid="goal-add-relation"
          removeTestid="goal-remove-relation" rowTestid="goal-relation-row" testid="goal-relations"
          emptyText="No relations defined."
          unsavedHint="Save the goal's details first to add relations."
          [removeAriaLabel]="relationRemoveAria" [trackBy]="relationTrackBy"
          (add)="showRelationSelector = true" (remove)="onDeleteRelation($event)">
          <ng-template #row let-r>
            <td><a class="entity-link" [routerLink]="['/projects', projectName, 'goals', r.goalKey ?? r.goalId]">{{ r.goalName }}</a></td>
            <td data-testid="goal-relation-type">{{ relationLabel(r) }}</td>
          </ng-template>
        </app-relationship-section>

        <app-relationship-section
          title="Related To This Goal" [headingLevel]="3" [colWidths]="relColWidths"
          description="Other goals with a relation to this goal."
          [items]="goal()?.relationsToThisGoal ?? []" [headers]="['Goal', 'Type']"
          [canAdd]="false" [canRemove]="false"
          rowTestid="goal-related-to-row" testid="goal-related-to"
          emptyText="No goals relate to this one."
          [trackBy]="relationTrackBy">
          <ng-template #row let-r>
            <td><a class="entity-link" [routerLink]="['/projects', projectName, 'goals', r.goalKey ?? r.goalId]">{{ r.goalName }}</a></td>
            <td data-testid="goal-related-to-type">{{ relationInverseLabel(r) }}</td>
          </ng-template>
        </app-relationship-section>
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .form-actions { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    /* The tags line up with the text above them. */
    .goal-reader { --rq-tags-strip-pad: var(--rq-space-6); }
    .goal-form-body { padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .goal-name { width: 100%; max-width: 44rem; }
    .goal-text { line-height: 1.6; }
    .empty-text { color: var(--p-text-secondary-color); font-style: italic; }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
    .dialog-body { display: flex; flex-direction: column; }
    .dialog-actions { display: flex; gap: 0.5rem; justify-content: flex-end; margin-top: 1rem; }
    .relation-type-description { margin: 0.5rem 0 0; min-height: 2.5em; color: var(--p-text-secondary-color); }
  `]
})
export class GoalEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  isNew = signal(true);
  goal = signal<GoalDto | null>(null);
  /** The saved name, also while the form has another one that isn't saved yet. */
  readonly goalName = computed(() => this.goal()?.name ?? '');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.goalName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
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
  /** #525: the goal read answered 404 (deleted, or never existed). */
  notFound = signal(false);
  /** #501: the review status and approval, from the last read or save. */
  readonly review = signal<ReviewDto | null>(null);
  /** #542: the key the entity is cited by; shown in the header with a copy button. */
  readonly entityKey = signal<string | null>(null);

  /** #501: a review command's result: its version and status, without touching the form. */
  onReviewChanged(entity: ReviewedEntity): void {
    if (entity.id !== this.goalId) return;
    this.version = entity.version;
    this.takeReview(entity);
  }

  /** #501: take the review status from a DTO that carries one. */
  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    // #542: the key never changes, so any DTO that carries it will do.
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
  }
  /** #627: what relates to the goal, either way. */
  readonly related = computed(() => relatedGoals(this.goal(), this.relationTypes()));
  /** #627: the goal's paragraphs, for the page to read. */
  readonly paragraphs = computed(() => paragraphsOf(this.goal()?.text));
  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'goal', label: 'Goal' },
    { key: 'related', label: 'Related goals', count: this.related().length || null },
    { key: 'traceability', label: 'Traceability', count: goalReferences(this.goal()).length || null },
  ]);
  /** The list to go back to, as it was when the goal was opened from it (#632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };

  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  saving = signal(false);
  // #276: derived, not snapshotted, so a grant or revoke follows without re-running ngOnInit.
  // computed is lazy, so reading this.permissionService here is safe even though field
  // initializers run before the constructor assigns it — the callback first runs on read.
  // Before permissions load, _permissions() is null and hasPermission returns false, so these
  // read false exactly as signal(false) did (#38's button-timing fix is preserved).
  canEdit = computed(() => this.permissionService.canEdit('Goal'));
  canDelete = computed(() => this.permissionService.canDelete('Goal'));
  /** True once a save/commit has been attempted, so untouched invalid fields explain themselves. */
  submitted = signal(false);
  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);
  pendingRelationGoal = signal<EntityReferenceDto | null>(null);
  relationDialogVisible = signal(false);
  relationDialogHeader = computed(() => {
    const ref = this.pendingRelationGoal();
    return ref ? `Relation to "${ref.name}"` : '';
  });

  /** The wizard's Relations step. The saved goal's page has the Related goals tab instead. */
  @ViewChild('goalRelationSection') private relationSection?: RelationshipSectionComponent<GoalRelationDto>;
  private readonly relatedTab = viewChild(GoalRelatedComponent);
  private readonly traceabilityTab = viewChild(GoalTraceabilityComponent);

  /** Reverse-association: types this goal can be added into. Project is a container too, but
   *  belongs to no picker — it is the implicit fallback. */
  readonly goalReferrerTypes = ['Actor', 'Stakeholder', 'Story', 'UseCase'];
  /** The wizard's column widths, so its two relation sections line up (Name auto, Type fixed). */
  readonly relColWidths = ['', '12rem'];

  /** Accessible name for each relation's remove button. */
  relationRemoveAria = (r: GoalRelationDto): string => 'Remove relation to ' + r.goalName;
  /** Row identity for the relations list. */
  relationTrackBy = (r: GoalRelationDto): number => r.id;

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /** Details step / edit form. Replaces the previous `name` + `text` ngModel fields. */
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A goal needs a name.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  showRelationSelector = false;
  showReferrerSelector = false;
  newRelationType = '';
  /** The relation vocabulary from the server (#257); the only copy the editor keeps. */
  relationTypes = signal<GoalRelationTypeDto[]>([]);
  relationTypeOptions = computed(() =>
    this.relationTypes().map(t => ({ label: t.label, value: t.value })));

  projectName = '';
  goalId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  protected version: number | null = null;
  /** #627: the goal the form's unsaved changes were made to. */
  private draftOf: GoalDto | null = null;
  /** #627: goes up with each address, so an answer for the goal before this one is dropped. */
  private visit = 0;
  /** #627: the reads so far, and the last one taken. A reference doesn't change the goal's version. */
  private reads = 0;
  private takenRead = 0;
  /** The error from adding or removing a link, which the next one clears. A save's stays for its Retry. */
  private linkError: string | null = null;
  private readonly destroyRef = inject(DestroyRef);
  /** The goal whose live updates are on. */
  private followedId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private goalService: GoalService,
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
      this.listReturn = openedFromList(this.router, this.projectName, 'goals')
        ?? { commands: ['/projects', this.projectName, 'goals'], queryParams: {} };
      const idParam = params.get('goalId') ?? '';
      const isNew = idParam === 'new';

      // Another goal can open in the same page (a copy, a related goal, Back). The guard has asked
      // about the changes to the last one. Nothing of it may end up in this one: not those changes,
      // its errors, or anything typed before this one is here. All of it before the awaits in open().
      this.detailsForm.markAsPristine();
      this.updateAvailable.set(false);
      this.showError(null);
      this.submitted.set(false);
      this.saving.set(false);
      // A question about the last one, such as whether to delete it, would be answered for this one.
      this.confirmationService.close();
      this.notFound.set(false);
      this.loadError.set(null);
      this.showRelationSelector = false;
      this.showReferrerSelector = false;
      this.relationDialogVisible.set(false);
      this.isNew.set(isNew);
      this.pageRef = isNew ? null : itemRef(idParam);
      this.goalId = typeof this.pageRef === 'number' ? this.pageRef : null;
      this.goal.set(null);
      this.review.set(null);
      this.entityKey.set(null);
      this.version = null;
      this.draftOf = null;

      // The wizard has nothing to load, so it shows at once (#185), and what is typed while the
      // permissions load is kept.
      this.loading.set(!isNew);
      if (isNew) {
        this.wizardStep = 'details';
        this.detailsForm.reset({ name: '', text: '' });
      }
      void this.open();
    });
  }

  /** Loads what the page needs, then the goal, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    if (!this.relationTypes().length) void this.loadRelationTypes();
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load goal.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit || this.isNew()) return;
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    await this.loadGoal();
  }

  /** The relation vocabulary, which the service keeps for the session. */
  private async loadRelationTypes(): Promise<void> {
    const visit = this.visit;
    try {
      this.relationTypes.set(await this.goalService.getRelationTypes());
    } catch {
      if (visit === this.visit) this.showError('Could not load the goal relation types.');
    }
  }

  private relationType(value: string): GoalRelationTypeDto | undefined {
    return this.relationTypes().find(t => t.value === value);
  }

  /** The type as read from this goal's side ("Depends on"); the raw name if it is unknown. */
  relationLabel(r: GoalRelationDto): string {
    return this.relationType(r.relationType)?.label ?? r.relationType;
  }

  /** The type as read from the target goal's side ("Required by"); the raw name if unknown. */
  relationInverseLabel(r: GoalRelationDto): string {
    return this.relationType(r.relationType)?.inverseLabel ?? r.relationType;
  }

  /** What the selected type means, shown under the picker so Refines vs Duplicates is a choice. */
  relationTypeDescription(value: string): string {
    return this.relationType(value)?.description ?? '';
  }


  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * goal (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  async onIssueResolved(): Promise<void> {
    await this.loadGoal(false, 'Resolving the issue changed this goal. Your unsaved changes are preserved.');
  }

  /**
   * #627: says so when the saved goal's own fields are no longer what the unsaved changes were made
   * to. A relation added meanwhile, on another tab or by someone else, changes the goal as well, but
   * nothing that a save of the form would overwrite.
   */
  private warnIfDraftIsBehind(message = CHANGED_ELSEWHERE): void {
    if (!this.hasUnsavedChanges() || this.updateAvailable() || sameDetails(this.draftOf, this.goal())) return;
    this.updateAvailable.set(true);
    this.announcer.announce(message);
  }

  /** The banner was dismissed: the unsaved changes stay, now made to the goal as it is saved. */
  keepDraft(): void {
    this.updateAvailable.set(false);
    this.draftOf = this.goal();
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
      void this.eventStreamService.removeSubscription('Goal', this.followedId);
    }
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    // It can say that the unsaved changes are still here.
    this.showError(null);
    this.detailsForm.markAsPristine();
    // Typing on before it arrives makes new unsaved changes, and the banner comes back for them.
    if (await this.loadGoal(false) && !this.hasUnsavedChanges()) {
      this.announcer.announce('Goal reloaded.');
    }
  }

  /**
   * Reads the goal and takes it ({@link takeGoal}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch, 409 recovery and the
   *                 refresh after a link is added or removed - where blanking the form the user is
   *                 looking at would be worse than a stale moment, and where a failure belongs in
   *                 the inline message rather than in place of the form. Mirrors `scenario-editor`.
   * @param warning  what to say when the user has unsaved changes to a goal that is now different.
   * @returns whether the goal was read
   */
  private async loadGoal(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    const read = ++this.reads;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const g = await this.goalService.getGoal(this.projectName, this.goalId ?? this.pageRef!);
      if (visit !== this.visit) return false;
      this.goalId = g.id;
      // Answers can come out of order: with the goal from before a save, or from before the last link.
      if (this.version == null || g.version > this.version || (g.version === this.version && read > this.takenRead)) {
        this.takenRead = read;
        this.takeGoal(g, warning);
      }
      this.follow(g.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load goal.');
      } else {
        this.showError('Failed to load goal.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the goal as the server has it now, from a read or a save. Its version and lists always; the
   * form only while it has no unsaved changes, and otherwise with a warning when what the form edits
   * is now different (#185, #627).
   *
   * The version and the form go together. Saving sends the version, so a new one beside a form that
   * still shows the old text would let that save overwrite someone else's change unseen.
   */
  private takeGoal(g: GoalDto, warning?: string): void {
    this.goal.set(g);
    this.version = g.version;
    this.takeReview(g);
    if (!this.hasUnsavedChanges()) {
      this.draftOf = g;
      this.detailsForm.reset({ name: g.name, text: g.text });
      return;
    }
    // Typed before the first read answered: there was no goal for the changes to be made to.
    this.draftOf ??= g;
    this.warnIfDraftIsBehind(warning);
  }

  /** Live updates for the goal on the page, and no longer for the one before it. */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Goal', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Goal', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Goal' || this.goalId == null || envelope.targetId !== this.goalId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This goal was deleted in another session.');
      return;
    }
    // The server doesn't send a session its own changes (X-Session-Id), so this is someone else's.
    // Asked after the read, since the user can start typing while it is on its way.
    if (await this.loadGoal(false) && !this.hasUnsavedChanges()) {
      this.announcer.announceThrottled('Goal:' + this.goalId, 'This goal was updated.');
    }
  }

  excludeGoalIds(): number[] {
    const ids: number[] = [];
    if (this.goalId) ids.push(this.goalId);
    const g = this.goal();
    if (g?.relationsFromThisGoal) {
      ids.push(...g.relationsFromThisGoal.map(r => r.goalId));
    }
    return ids;
  }

  /** By type as well: a story and an actor can have the same id. */
  existingReferrers(): { entityType: string; id: number | null }[] {
    return goalReferences(this.goal()).map(r => ({ entityType: referenceType(r), id: r.id }));
  }

  /**
   * Runs the commit for the wizard's current step.
   *
   * Only Details talks to the API — Tags and Relations commit through their own
   * widgets as the user works, so their Continue just advances.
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

  /** Done on the last step: the goal is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.goalId != null) {
      this.router.navigate(['/projects', this.projectName, 'goals', this.entityKey() ?? this.goalId]);
    } else {
      this.onBack();
    }
  }

  /**
   * Issues `EditGoal` for the Details values and, on success, adopts the id and
   * version from the response.
   *
   * The version is **spent on use**: every accepted `EditGoal` bumps it server-side,
   * so it is re-read from `result.entity` each time. Holding the value captured at
   * create and sending it again — which is what happens if the user steps back to
   * Details and presses Continue a second time — is a guaranteed 409.
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    const visit = this.visit;
    this.saving.set(true);
    this.showError(null);
    try {
      const sent = this.detailsForm.getRawValue();
      const input: Record<string, unknown> = { projectName: this.projectName, name: sent.name, text: sent.text };
      if (this.goalId != null) input['goalId'] = this.goalId;
      if (this.version != null) input['version'] = this.version;

      const wasCreate = this.goalId == null;
      const result = await this.commandService.execute('EditGoal', input);
      if (result.success && wasCreate) {
        this.projectService.notifyTreeChanged();
      }
      // Another goal is on the page by now.
      if (!result.success || visit !== this.visit) {
        return result;
      }

      // What was typed while the save was on its way isn't saved yet.
      if (sameDetails(sent, this.detailsForm.getRawValue())) {
        this.detailsForm.markAsPristine();
      }
      this.updateAvailable.set(false);
      const saved = result.entity as GoalDto | null;
      if (saved) {
        this.goalId = saved.id;
        this.draftOf = saved;
        // Someone else can have saved after this did, and their goal be here first.
        const latest = this.goal();
        this.takeGoal(latest?.id === saved.id && latest.version > saved.version ? latest : saved);
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Goal saved.' });

      // Hydrate relations / referencedBy (and start the SSE subscription) the first
      // time the goal exists, so steps 2 and 3 have something to render.
      if (wasCreate && this.goalId != null) {
        await this.loadGoal(false);
      }
      return result;
    } catch {
      return {
        success: false,
        entityType: 'Goal',
        entity: null,
        error: 'An unexpected error occurred.',
        violations: null,
      };
    } finally {
      if (visit === this.visit) this.saving.set(false);
    }
  }

  /**
   * If `result` is an optimistic-lock conflict (HTTP 409 from
   * `EntityLockException.staleEntity`), refetch so the held version is current and
   * the user can retry. The form keeps what was typed, and the banner offers the other version when
   * a field of the form is what changed. Returns what to tell the user, or null for another result.
   */
  private async recoverFromStaleVersion(result: CommandResult<unknown>): Promise<string | null> {
    if (!isStaleVersion(result) || this.goalId == null) {
      return null;
    }
    return await this.loadGoal(false) ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE;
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
      message: 'Create a copy of this goal?',
      accept: async () => {
        const result = await this.commandService.execute('CopyGoal', {
          projectName: this.projectName,
          goalId: this.goalId
        });
        if (result.success && result.entity) {
          this.projectService.notifyTreeChanged();
          const copy = result.entity as GoalDto;
          this.router.navigate(['/projects', this.projectName, 'goals', copy.entityKey ?? copy.id]);
        } else {
          this.showError(result.error ?? 'Copy failed.');
        }
      }
    });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this goal?',
      accept: async () => {
        const result = await this.commandService.execute('DeleteGoal', {
          projectName: this.projectName,
          goalId: this.goalId,
          version: this.version
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          // Nothing left to guard against — don't let the dirty check block the exit.
          this.detailsForm.markAsPristine();
          returnToList(this.router, this.projectName, 'goals');
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  onRelationGoalSelected(ref: EntityReferenceDto): void {
    this.pendingRelationGoal.set(ref);
    this.newRelationType = this.relationTypes()[0]?.value ?? '';
    this.relationDialogVisible.set(true);
  }

  /**
   * Called after the relation-type dialog closes by any path (Add, Cancel, Escape, mask).
   * Clears the pending goal and restores focus to the "Add Relation" opener — the dialog is
   * opened programmatically after the entity selector closes, so Optimus UI's default
   * restore-to-last-focused-element has no stable target here.
   */
  onRelationDialogHide(): void {
    this.pendingRelationGoal.set(null);
    (this.relatedTab() ?? this.relationSection)?.focusAdd();
  }

  async onConfirmRelation(): Promise<void> {
    const ref = this.pendingRelationGoal();
    if (!ref) return;
    this.relationDialogVisible.set(false);
    // The saved name, not the form's: a rename that isn't saved yet wouldn't be found.
    const input = { fromGoalName: this.goalName(), toGoalName: ref.name, relationType: this.newRelationType };
    if (await this.link('EditGoalRelation', input, 'Relation added', 'Failed to add relation.')) {
      (this.relatedTab() ?? this.relationSection)?.announceAdded(ref.name);
    }
  }

  async onDeleteRelation(relation: GoalRelationDto): Promise<void> {
    const input = { goalRelationId: relation.id, version: relation.version };
    if (await this.link('DeleteGoalRelation', input, 'Relation removed', 'Failed to delete relation.')) {
      (this.relatedTab() ?? this.relationSection)?.announceRemoved(relation.goalName);
    }
  }

  /** Reverse-add: add THIS goal into the picked container (actor / stakeholder / story / use case). */
  async onReferrerSelected(ref: EntityReferenceDto): Promise<void> {
    this.showReferrerSelector = false;
    const input = { goalContainerId: ref.id, goalId: this.goalId, containerType: ref.entityType };
    if (await this.link('AddGoalToGoalContainer', input, 'Reference added', 'Failed to add reference.')) {
      this.traceabilityTab()?.announceAdded(ref.name);
    }
  }

  async onRemoveReferrer(ref: EntityReferenceDto): Promise<void> {
    const input = { goalContainerId: ref.id, goalId: this.goalId, containerType: ref.entityType };
    if (await this.link('RemoveGoalFromGoalContainer', input, 'Reference removed', 'Failed to remove reference.')) {
      this.traceabilityTab()?.announceRemoved(ref.name);
    }
  }

  /**
   * Links the goal to something, or takes a link away, and then reads the goal again: these commands
   * answer with the relation or the other item, not with the goal.
   *
   * @returns whether it was done, with the goal still on the page
   */
  private async link(command: string, input: Record<string, unknown>, done: string, failed: string): Promise<boolean> {
    const visit = this.visit;
    if (this.linkError && this.errorMessage() === this.linkError) this.showError(null);
    let error: string | null = null;
    try {
      const result = await this.commandService.execute(command, { projectName: this.projectName, ...input });
      if (!result.success) error = result.error ?? failed;
    } catch {
      error = failed;
    }
    if (visit !== this.visit) return false;
    this.linkError = error;
    if (error) {
      this.showError(error);
      return false;
    }
    this.messageService.add({ severity: 'success', summary: done, detail: `${done}.` });
    await this.loadGoal(false);
    return visit === this.visit;
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'goals');
  }
}
