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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnDestroy, OnInit, afterNextRender, computed, effect,
  inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Location, NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ActorService } from '../../core/actor.service';
import { AnnouncerService } from '../../core/announcer.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { EventStreamService } from '../../core/event-stream.service';
import { isNotFound } from '../../core/http-errors';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { ScenarioService } from '../../core/scenario.service';
import { CommandResult } from '../../models/command';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import { ScenarioDto } from '../../models/scenario';
import { StreamEventEnvelope } from '../../models/stream';
import { actorRoleChoices, actorRoleFieldsOf, fromActorRoleChoice, readsAs, toActorRoleChoice } from '../../shared/actor-role';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppFormWizardComponent, AppWizardStepComponent, WizardCommitRequest } from '../../shared/app-form-wizard';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { AppTagComponent } from '../../shared/app-tag';
import { AutoGrowDirective } from '../../shared/auto-grow';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from '../../shared/entity-editor';
import { ENTITY_ICONS, ItemRef, entityRoute, entityTypeLabel, itemRef } from '../../shared/entity-routes';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { applyCommandErrors, clearServerErrors, notBlank } from '../../shared/form-errors';
import { carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { paragraphsOf } from '../../shared/paragraphs';
import { rebaseForm } from '../../shared/rebase-form';
import { ReviewStatusComponent } from '../../shared/review-status';
import { SCENARIO_TYPE_OPTIONS, scenarioTypeTone } from '../../shared/scenario-type';
import { TermsUsedComponent } from '../../shared/terms-used';
import {
  SCENARIO_SAVED_STATE, UseCaseReturn, readOpenedStep, readUseCaseReturn, returnUseCase, useCaseReturnLink,
} from '../../shared/use-case-return';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { ScenarioSequenceComponent } from './scenario-sequence';
import { SequenceRow, adoptSaved, editsClash, isEdited, isSaved, rebaseRows, rowsOf, stepInputs } from './step-sequence';

/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This scenario was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This scenario was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This scenario was changed elsewhere. Your unsaved changes are preserved.';

/** The server's code for a copy whose shared step has changed meanwhile (#628). */
const SHARED_STEP_CHANGED = 'SHARED_STEP_CHANGED';

/** #578: a Used in row; `primary` marks a use case this is the primary scenario of. */
type ReferrerRow = EntityReferenceDto & { primary?: boolean };

/** What the form on Details edits. */
function detailsOf(s: ScenarioDto): { who: string; name: string; scenarioType: string; text: string } {
  return { who: toActorRoleChoice(s), name: s.name, scenarioType: s.scenarioType ?? 'Primary', text: s.text ?? '' };
}

/**
 * A scenario's page (#628). It opens on its steps; its name, type and description are on Details, what
 * uses it on Used in, and its annotations on Notes & issues. The steps and the details are one draft,
 * and Save scenario saves both.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scenario-editor',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, InputText, SelectModule, TextareaModule,
    AiReviewButtonComponent, AppFieldComponent, AppFieldControlDirective, AppFormWizardComponent, AppWizardStepComponent, AppTagComponent,
    AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, EntitySelectorDialogComponent,
    RelationshipSectionComponent, ReviewStatusComponent, ScenarioSequenceComponent, TermsUsedComponent],
  providers: [ConfirmationService],
  template: `
    <div class="scenario-editor" data-testid="scenario-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Scenario' : scenarioName()" entityLabel="Scenario"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'scenarios']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="scenario-error"
                         [updateAvailable]="updateAvailable()" updateTestid="scenario-update-banner"
                         [projectName]="projectName" entityType="Scenario" [entityId]="scenarioId" testid="scenario-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <!-- #625: opened from a use case, it goes back there. -->
        <ng-container ngProjectAs="[lead]">
          @if (returnLink(); as link) {
            <a class="rq-action-link back-link" [routerLink]="link.commands" [queryParams]="link.queryParams"
               [state]="listState" data-testid="scenario-back-to-use-case">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to {{ returnTo()!.name }}
            </a>
          } @else if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="scenario-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Scenarios
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (!isNew()) {
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary" data-testid="scenario-copy"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="scenario-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
            @if (canEdit()) {
              <p-button label="Save scenario" [icon]="returnLink() ? undefined : 'pi pi-check'" data-testid="scenario-save"
                        [severity]="returnLink() ? 'secondary' : undefined" [outlined]="!!returnLink()"
                        [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              @if (returnLink()) {
                <p-button label="Save & return" icon="pi pi-check" data-testid="scenario-save-return"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSaveAndReturn()" />
              }
            }
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              @if (scenario()?.scenarioType; as type) {
                <app-tag [tone]="typeTone(type)" [label]="type" data-testid="scenario-header-type" />
              }
              @if (scenarioFor(); as useCases) {
                <span class="rq-item-fact" data-testid="scenario-header-use-case">Scenario for <strong>{{ useCases }}</strong></span>
              }
              <app-review-status class="rq-item-review" [projectName]="projectName" entityType="Scenario"
                                 [entityId]="scenarioId" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard (#173). Steps *are* the scenario - gating them behind a
              first save is what made the old create flow produce an empty scenario the user had
              to navigate back into.

              Unlike goal/story, both steps commit the SAME command: EditScenario carries the
              whole step list, so there is no per-association command to issue. Step 2 therefore
              re-sends name/type/text, always from the form, or a back-navigation edit to the name
              would be silently discarded on Done.
            -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New scenario steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="scenario-wizard"
            >
              <app-wizard-step key="details" label="Details" helper="Name, type and description"
                               [form]="detailsForm">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="steps" label="Steps" helper="Write the scenario">
                <ng-template>
                  <!-- heading: false - the wizard panel's own h2 already reads "Steps". -->
                  <ng-container [ngTemplateOutlet]="sequence" [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          }
        </ng-template>

        <ng-template rqEditorTab="steps">
          <ng-container [ngTemplateOutlet]="sequence" [ngTemplateOutletContext]="{ heading: true }" />
        </ng-template>
        <ng-template rqEditorTab="details" rqEditorTabFor="read">
          <div class="rq-panel rq-prose" data-testid="scenario-reader">
            @if (scenario()?.actorRole) { <p data-testid="scenario-reads-as">{{ scenarioReadsAs() }}</p> }
            @for (paragraph of paragraphs(); track $index) {
              <p>{{ paragraph }}</p>
            } @empty {
              <p class="rq-prose-empty" data-testid="scenario-reader-empty">This scenario has no description yet.</p>
            }
            <app-terms-used [projectName]="projectName" [name]="scenario()?.name" [text]="scenario()?.text" />
          </div>
        </ng-template>
        <ng-template rqEditorTab="details" rqEditorTabFor="edit">
          <section class="rq-panel" aria-labelledby="scenarioDetailsTitle" data-testid="scenario-edit-form">
            <div class="details-head">
              <h2 id="scenarioDetailsTitle" class="rq-subheading">Edit details</h2>
              <!-- #387: disabled while there are unsaved changes. -->
              <app-ai-review-button entityType="Scenario" [entityId]="scenarioId" findingsPlace="under Notes & issues"
                                    [dirty]="hasUnsavedChanges()" />
            </div>
            <div class="details-body">
              <ng-container [ngTemplateOutlet]="detailsFields" [ngTemplateOutletContext]="{ stacked: true }" />
            </div>
          </section>
        </ng-template>
        <ng-template rqEditorTab="used">
          <app-relationship-section #usedInSection
            title="Used in" layout="rows" [items]="referrers()"
            [canAdd]="canEdit() && scenarioId != null" [canRemove]="canEdit()"
            addLabel="Add to use case" addTestid="scenario-add-referrer"
            removeTestid="scenario-remove-referrer" rowTestid="scenario-referrer-row" testid="scenario-referenced-by"
            emptyText="No use case or story uses this scenario yet."
            linkTestid="scenario-referrer-link" [rowIcon]="referrerIcon" [rowText]="referrerName" [rowLink]="referrerLink" [rowMeta]="referrerType"
            [removeAriaLabel]="referrerRemoveAria" [trackBy]="referrerTrackBy" [canRemoveRow]="canRemoveReferrer"
            (add)="showReferrerSelector = true" (remove)="onRemoveReferrer($event)" />
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            [visible]="showReferrerSelector"
            [projectName]="projectName"
            entityType="UseCase"
            title="Add to Use Case"
            [excludeIds]="existingReferrerIds()"
            (selected)="onReferrerSelected($event)"
            (closed)="showReferrerSelector = false" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies, used by both the wizard and the tabs so the two modes cannot drift apart.
        Controls bind with [formControl], not formControlName: these templates are projected into
        the wizard, where formControlName would look for a parent formGroup that is not there.
      -->
      <ng-template #sequence let-heading="heading">
        <app-scenario-sequence [projectName]="projectName" [scenarioName]="scenarioName()" [scenario]="scenario()" [(rows)]="rows"
                               [dirty]="stepsDirty()" [canEdit]="canEdit()" [roleChoices]="roleChoices()"
                               [defaultType]="scenario()?.scenarioType ?? detailsForm.controls.scenarioType.value"
                               [opened]="openedStep()" [from]="returnTo() ? returnFrom() : null" [heading]="heading"
                               (reload)="reloadFromExternalChange()" />
      </ng-template>

      <ng-template #detailsFields let-stacked="stacked">
        <div [class.details-row]="stacked">
          <!-- #468: a scenario's name can have an actor role too. -->
          <app-field label="Who does it" controlId="scenarioWho" [control]="detailsForm.controls.who" [stacked]="!!stacked"
                     [divider]="!stacked" [submitted]="submitted()" [helper]="stacked ? '' : 'With an actor, the name is only the action.'">
            <p-select appFieldControl inputId="scenarioWho" data-testid="scenario-who"
                      [formControl]="detailsForm.controls.who" [options]="roleChoices()"
                      optionLabel="label" optionValue="value" [styleClass]="stacked ? 'w-full' : ''" />
          </app-field>
          <app-field label="Type" controlId="scenarioTypeInput" [stacked]="!!stacked" [divider]="!stacked"
                     [control]="detailsForm.controls.scenarioType" [submitted]="submitted()">
            <p-select appFieldControl inputId="scenarioTypeInput" data-testid="scenario-type"
                      [formControl]="detailsForm.controls.scenarioType"
                      [options]="typeOptions" optionLabel="label" optionValue="value" [styleClass]="stacked ? 'w-full' : ''" />
          </app-field>
        </div>
        <app-field [label]="detailsForm.controls.who.value ? 'Action' : 'Name'" [stacked]="!!stacked" [divider]="!stacked" [helperBelow]="!!stacked"
                   [helper]="detailsForm.controls.who.value ? scenarioReadsAs() : stacked ? '' : 'What happens in this scenario.'"
                   controlId="name" [control]="detailsForm.controls.name" [errorMessages]="nameErrors" [submitted]="submitted()">
          <input appFieldControl pInputText [class.details-name]="stacked" [formControl]="detailsForm.controls.name" id="name"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Scenario name" data-testid="scenario-name" />
        </app-field>

        <app-field label="Description" controlId="text" [stacked]="!!stacked" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" [rows]="stacked ? 7 : 4" appAutoGrow
                    placeholder="Scenario description" data-testid="scenario-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .details-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2) var(--rq-space-4);
      padding: var(--rq-space-3) var(--rq-space-4); border-bottom: 1px solid var(--rq-card-border); }
    .details-body { container-type: inline-size; padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .details-row { display: grid; grid-template-columns: repeat(2, minmax(0, 20rem)); gap: 0 var(--rq-space-4); }
    .details-name { width: 100%; max-width: 44rem; }
    @container (max-width: 30rem) { .details-row { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class ScenarioEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly isNew = signal(true);
  /** The scenario as it was last read or saved. */
  readonly scenario = signal<ScenarioDto | null>(null);
  /** The saved name, also while the form has another one that isn't saved yet. */
  readonly scenarioName = computed(() => this.scenario()?.displayName ?? this.scenario()?.name ?? '');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.scenarioName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  /**
   * #578: the story a new scenario was started from (`?story=<id>`); the scenario realizes it
   * once it is created.
   */
  private forStoryId: number | null = null;

  /** #468: the project's actors, for the "Who does it" choices. */
  private readonly actorService = inject(ActorService);
  readonly actorNames = signal<string[]>([]);
  readonly roleChoices = computed(() => actorRoleChoices(this.actorNames(), this.scenario()?.primaryActorName));
  /** #468: the details form's role and name, as a signal for the "reads as" helper text. */
  private readonly detailsValue = signal({ who: '', name: '' });
  readonly scenarioReadsAs = computed(() => {
    const { who, name } = this.detailsValue();
    const readings = this.scenario()?.readsIn ?? [];
    const fields = actorRoleFieldsOf(who);
    if (!readings.length) return 'Reads "' + readsAs(name, fields, null) + '".';
    return 'Reads ' + readings.map(r => '"' + readsAs(name, fields, r.primaryActorName) + '" in '
      + r.useCaseName).join('; ') + '.';
  });
  readonly paragraphs = computed(() => paragraphsOf(this.scenario()?.text));

  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  /** Sets the inline submit error and, by default, marks it non-retryable. */
  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** #525: the scenario read answered 404 (deleted, or never existed). */
  readonly notFound = signal(false);
  /** #501: the review status and approval, from the last read or save. */
  readonly review = signal<ReviewDto | null>(null);
  /** #542: the key the entity is cited by; shown in the header with a copy button. */
  readonly entityKey = signal<string | null>(null);

  /** #501: a review command's result: its version and status, without touching the form. */
  onReviewChanged(entity: ReviewedEntity): void {
    if (entity.id !== this.scenarioId) return;
    this.version = entity.version;
    this.takeReview(entity);
  }

  /** #501: take the review status from a DTO that carries one. */
  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    // #542: the key never changes, so any DTO that carries it will do.
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
  }

  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'steps', label: 'Steps' }, { key: 'details', label: 'Details' }, { key: 'used', label: 'Used in' },
  ]);
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  readonly saving = signal(false);
  readonly submitted = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  readonly canEdit = computed(() => this.permissionService.canEdit('Scenario'));
  readonly canDelete = computed(() => this.permissionService.canDelete('Scenario'));
  /** A cross-session update arrived while there were unsaved changes (#140): show the reload banner. */
  readonly updateAvailable = signal(false);

  /** #628: the draft of the steps, and the steps as they are saved. */
  readonly rows = signal<readonly SequenceRow[]>([]);
  private readonly savedRows = signal<readonly SequenceRow[]>([]);
  readonly stepsDirty = computed(() => !isSaved(this.rows(), this.savedRows()));
  private readonly sequence = viewChild(ScenarioSequenceComponent);

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly nameErrors = { required: 'A scenario needs a name.' };
  readonly typeOptions = SCENARIO_TYPE_OPTIONS;
  readonly typeTone = scenarioTypeTone;

  readonly detailsForm = new FormGroup({
    /** #468: the scenario name's actor role, as a step's. */
    who: new FormControl('', { nonNullable: true }),
    name: new FormControl('', {
      validators: [notBlank(), Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    scenarioType: new FormControl('Primary', {
      validators: [Validators.required],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
  });

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';
  showReferrerSelector = false;

  projectName = '';
  scenarioId: number | null = null;
  protected version: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  /** The scenario as it was last taken, which the unsaved changes to the details are on top of. */
  private draftOf: ScenarioDto | null = null;
  /** Goes up with each address, so an answer for the scenario before this one is dropped. */
  private visit = 0;
  /** The reads so far, and the last one taken. A use case that adds it doesn't change its version. */
  private reads = 0;
  private takenRead = 0;
  /** While a save is on its way, a read can already have what it saved: it waits for the answer. */
  private saveRunning = false;
  private readAfterSave = false;
  /** The scenario whose live updates are on. */
  private followedId: number | null = null;

  /** The list to go back to, as it was when the scenario was opened from it (#632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };
  protected readonly listState = carriedListState();

  /**
   * #625: the use case the editor was opened from, once the scenario is known to be one of its own.
   * Null from the Scenarios list, and for an address that names a use case it isn't in.
   */
  protected readonly returnFrom = signal<UseCaseReturn | null>(null);
  readonly returnTo = computed(() => this.isNew() ? null : returnUseCase(this.returnFrom(), this.scenario()));
  readonly returnLink = computed(() => {
    const from = this.returnFrom();
    const useCase = this.returnTo();
    const s = this.scenario();
    return from && useCase && s
      ? useCaseReturnLink(this.projectName, from, useCase, s.entityKey ?? s.id) : null;
  });
  /** The step to start on, by key: Edit step on a use case, or the way back from the step's own page. */
  readonly openedStep = signal<string | null>(null);
  private titleFocused = false;
  /** The step it was to start on isn't here any more, so it starts on the title. The steps look for their own. */
  private readonly missingStepFocus = effect(() => {
    const step = this.openedStep();
    if (this.titleFocused || !step || this.editorState() !== 'ready') return;
    this.titleFocused = true;
    if (this.rows().some(row => row.key === step)) return;
    afterNextRender(() => {
      const title = this.host.nativeElement.querySelector<HTMLElement>('h1');
      title?.setAttribute('tabindex', '-1');
      title?.focus();
    }, { injector: this.injector });
  });

  /** What the scenario is for: the use case it was opened from, or the only one, or how many. */
  readonly scenarioFor = computed<string | null>(() => {
    const useCases = this.referrers().filter(r => r.entityType === 'UseCase');
    return this.returnTo()?.name ?? (useCases.length > 1 ? `${useCases.length} use cases` : useCases[0]?.name ?? null);
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private scenarioService: ScenarioService,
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
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.returnFrom.set(readUseCaseReturn(params));
      this.openedStep.set(readOpenedStep(params));
    });
    this.detailsForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const { who, name } = this.detailsForm.getRawValue();
      this.detailsValue.set({ who, name });
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.visit++;
      this.projectName = params.get('name') ?? '';
      this.listReturn = openedFromList(this.router, this.projectName, 'scenarios')
        ?? { commands: ['/projects', this.projectName, 'scenarios'], queryParams: {} };
      const idParam = params.get('scenarioId') ?? '';
      const isNew = idParam === 'new';

      // Another scenario can open in the same page (a copy, a sub-scenario, Back). The guard has asked
      // about the changes to the last one, and nothing of it may end up in this one. All of it before
      // the awaits in open().
      this.detailsForm.markAsPristine();
      this.rows.set([]);
      this.savedRows.set([]);
      this.updateAvailable.set(false);
      this.showError(null);
      this.submitted.set(false);
      this.saving.set(false);
      this.confirmationService.close();
      this.notFound.set(false);
      this.loadError.set(null);
      this.showReferrerSelector = false;
      this.isNew.set(isNew);
      this.pageRef = isNew ? null : itemRef(idParam);
      this.scenarioId = typeof this.pageRef === 'number' ? this.pageRef : null;
      this.scenario.set(null);
      this.review.set(null);
      this.entityKey.set(null);
      this.version = null;
      this.draftOf = null;
      this.saveRunning = false;
      this.readAfterSave = false;
      this.titleFocused = false;

      // The wizard has nothing to load, so it shows at once (#185), and what is typed while the
      // permissions load is kept.
      this.loading.set(!isNew);
      if (isNew) {
        this.wizardStep = 'details';
        // #578: "Create a scenario for this story" passes the story and a name to start from.
        const query = this.route.snapshot?.queryParamMap;
        const story = Number(query?.get('story'));
        this.forStoryId = Number.isInteger(story) && story > 0 ? story : null;
        this.detailsForm.reset({ who: '', name: query?.get('scenarioName') ?? '', scenarioType: 'Primary', text: '' });
      }
      void this.open();
    });
  }

  /** Loads what the page needs, then the scenario, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    void this.loadActors();
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load scenario.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit || this.isNew()) return;
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    await this.loadScenario();
  }

  private async loadActors(): Promise<void> {
    const visit = this.visit;
    let names: string[] = [];
    try {
      names = (await this.actorService.listActors(this.projectName)).map(a => a.name);
    } catch {
      // The other choices still work.
    }
    if (visit === this.visit) this.actorNames.set(names);
  }

  ngOnDestroy(): void {
    if (this.followedId != null) {
      void this.eventStreamService.removeSubscription('Scenario', this.followedId);
    }
  }

  // ---- the draft and the saved scenario ----------------------------------------------------------

  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty || this.stepsDirty();
  }

  /** An invalid name doesn't turn Save off: it can be on the tab that isn't shown, and Save goes there. */
  canSave(): boolean {
    return this.hasUnsavedChanges() && !this.saving();
  }

  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * scenario (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved changes.
   */
  async onIssueResolved(): Promise<void> {
    await this.loadScenario(false, 'Resolving the issue changed this scenario. Your unsaved changes are preserved.');
    void this.sequence()?.refreshUsage();
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /** Discard local changes and take the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    // It can say that the unsaved changes are still here.
    this.showError(null);
    this.detailsForm.markAsPristine();
    this.rows.set(this.savedRows());
    if (await this.loadScenario(false) && !this.hasUnsavedChanges()) {
      this.announcer.announce('Scenario reloaded.');
    }
    void this.sequence()?.refreshUsage();
  }

  /**
   * Reads the scenario and takes it ({@link takeScenario}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller, where blanking the page the user is working in would be worse
   *                 than a stale moment, and a failure belongs in the inline message.
   * @param warning  what to say when the user has unsaved changes to a scenario that is now different.
   * @returns whether the scenario was read
   */
  private async loadScenario(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    const read = ++this.reads;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const s = await this.scenarioService.getScenario(this.projectName, this.scenarioId ?? this.pageRef!);
      if (visit !== this.visit) return false;
      if (this.saveRunning) {
        this.readAfterSave = true;
        return true;
      }
      this.scenarioId = s.id;
      // Answers can come out of order: with the scenario from before a save.
      if (this.version == null || s.version > this.version || (s.version === this.version && read > this.takenRead)) {
        this.takenRead = read;
        this.takeScenario(s, warning);
      }
      this.follow(s.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load scenario.');
      } else {
        this.showError('Failed to load scenario.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the scenario as the server has it now, from a read or a save. The details and the steps are
   * each taken as they are when they have no unsaved changes. Otherwise the changes go on top of them, so
   * the next save undoes nothing, with a warning when someone else changed the same thing (#185).
   */
  private takeScenario(s: ScenarioDto, warning = CHANGED_ELSEWHERE): void {
    const [before, after] = [this.savedRows(), rowsOf(s.steps, this.rows())];
    const [was, now] = [this.draftOf, detailsOf(s)];
    let behind = false;
    if (this.stepsDirty()) {
      behind = !isSaved(after, before) || editsClash(this.rows(), before, after);
      this.rows.set(rebaseRows(this.rows(), before, after));
    } else {
      this.rows.set(after);
    }
    this.savedRows.set(after);
    if (!this.detailsForm.dirty) this.detailsForm.reset(now);
    // Typed before the first read answered, the changes weren't made to anything.
    else if (was) behind = rebaseForm(this.detailsForm, detailsOf(was), now) || behind;
    this.draftOf = s;
    this.scenario.set(s);
    this.version = s.version;
    this.takeReview(s);
    if (behind && !this.updateAvailable()) {
      this.updateAvailable.set(true);
      this.announcer.announce(warning);
    }
  }

  /** Live updates for the scenario on the page, and no longer for the one before it. */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Scenario', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Scenario', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Scenario' || this.scenarioId == null || envelope.targetId !== this.scenarioId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This scenario was deleted in another session.');
      return;
    }
    // The server doesn't send a session its own changes (X-Session-Id), so this is someone else's.
    if (await this.loadScenario(false) && !this.hasUnsavedChanges()) {
      this.announcer.announceThrottled('Scenario:' + this.scenarioId, 'This scenario was updated.');
    }
    void this.sequence()?.refreshUsage();
  }

  // ---- saving --------------------------------------------------------------------------------------

  /**
   * Runs the commit for the wizard's current step.
   *
   * Both steps issue `EditScenario`, because steps are part of the scenario's own save rather
   * than separate association commands. Step 1 creates and yields the id/version; step 2
   * re-sends the same details plus the step list against the refreshed version.
   */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    this.submitted.set(true);
    if (this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      request.fail('Please fix the highlighted fields.');
      return;
    }
    const result = await this.saveScenario();
    if (result.success) {
      request.complete();
      return;
    }
    request.fail(await this.refusal(result));
  }

  /** Done on the last step: the scenario is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.scenarioId != null) {
      this.router.navigate(['/projects', this.projectName, 'scenarios', this.entityKey() ?? this.scenarioId]);
    } else {
      this.onBack();
    }
  }

  /**
   * Issues `EditScenario` for the details and, when they changed, the steps, and on success adopts the
   * id and version from the response.
   *
   * The version is **spent on use**: every accepted save bumps it, so it is re-read from
   * `result.entity` each time. Holding the value captured at create and sending it again, which is
   * what happens when the user steps back to Details and continues a second time, is a guaranteed 409.
   */
  private async saveScenario(): Promise<CommandResult<unknown>> {
    const visit = this.visit;
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const sent = this.detailsForm.getRawValue();
      const sentRows = this.rows();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        name: sent.name,
        // #468: the scenario name's role; NONE clears it.
        ...fromActorRoleChoice(sent.who),
        // '' clears; null would leave the text as it is (#316).
        text: sent.text,
        scenarioTypeName: sent.scenarioType,
      };
      // Left out, the steps stay as they are (#325).
      if (this.stepsDirty()) input['steps'] = stepInputs(sentRows);
      if (this.scenarioId != null) input['scenarioId'] = this.scenarioId;
      if (this.version != null) input['version'] = this.version;

      const wasCreate = this.scenarioId == null;
      this.saveRunning = true;
      const result = await this.commandService.execute('EditScenario', input);
      if (result.success && wasCreate) {
        this.projectService.notifyTreeChanged();
      }
      // Another scenario is on the page by now.
      if (visit !== this.visit) {
        return result;
      }
      this.saveRunning = false;
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      // What was changed while the save was on its way isn't saved yet.
      if (JSON.stringify(sent) === JSON.stringify(this.detailsForm.getRawValue())) {
        this.detailsForm.markAsPristine();
      }
      this.updateAvailable.set(false);
      const saved = result.entity as ScenarioDto | null;
      if (saved) {
        this.scenarioId = saved.id;
        this.draftOf = saved;
        this.rows.set(adoptSaved(this.rows(), sentRows, saved.steps));
        this.savedRows.set(rowsOf(saved.steps, this.rows()));
        this.takeScenario(saved);
        this.follow(saved.id);
      }
      if (wasCreate && this.forStoryId != null && this.scenarioId != null) {
        await this.linkToStory(this.forStoryId);
        await this.loadScenario(false);
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Scenario saved.' });
      void this.sequence()?.refreshUsage();
      return result;
    } catch {
      return {
        success: false,
        entityType: 'Scenario',
        entity: null,
        error: 'An unexpected error occurred.',
        violations: null,
      };
    } finally {
      if (visit === this.visit) {
        this.saving.set(false);
        this.saveRunning = false;
        if (this.readAfterSave) {
          this.readAfterSave = false;
          void this.loadScenario(false);
        }
      }
    }
  }

  /**
   * What to tell the user about a refused save. For a stale version, and for a copy whose shared step
   * changed, the page takes the scenario as it is now, so what is on it is true and the next save can work;
   * the draft stays. The banner offers to reload when the scenario is different from the one it was made to.
   */
  private async refusal(result: CommandResult<unknown>): Promise<string> {
    if (isStaleVersion(result) && this.scenarioId != null) {
      const read = await this.loadScenario(false);
      await this.sequence()?.refreshUsage();
      return read ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE;
    }
    if (result.status === 409 && result.code === SHARED_STEP_CHANGED) {
      await this.loadScenario(false);
      await this.sequence()?.refreshUsage();
      this.showTab(null);
      return result.error ?? 'Save failed.';
    }
    if ((result.status === 409 && result.code === 'CONFLICT') || result.status === 404) {
      // The server's words are for callers of the API: they name ids and fields.
      const reason = await this.sequence()?.whyRefused();
      if (reason) {
        this.showTab(null);
        return reason;
      }
      const name = this.detailsForm.controls.name.value;
      const by = result.code === 'CONFLICT' && name.trim() !== this.scenario()?.name
        ? await this.scenarioService.nameTakenBy(this.projectName, name, this.scenarioId).catch(() => null) : null;
      if (by) {
        this.showTab('details');
        return `${by === 'step' ? 'A step' : 'Another scenario'} in this project is already named '${name.trim()}'. Choose a different name.`;
      }
    }
    return refusalMessage(result, 'Save failed.');
  }

  /** Saves the details and the steps. True when the scenario was saved. */
  async onSave(): Promise<boolean> {
    this.submitted.set(true);
    if (this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      this.showTab('details');
      return false;
    }
    const visit = this.visit;
    const result = await this.saveScenario();
    if (result.success) {
      return true;
    }
    if (visit !== this.visit) {
      return false;
    }
    if (this.detailsForm.invalid) {
      this.showTab('details');
      if (this.errorMessage() || result.violations?.length) return false;
    }
    const message = await this.refusal(result);
    if (visit === this.visit) {
      this.showError(message);
      this.retryable.set(isNetworkError(result));
    }
    return false;
  }

  /** Saves as Save does; only a save that worked goes back, so a refused one keeps the changes. */
  async onSaveAndReturn(): Promise<void> {
    const changed = this.changedStepIndex();
    if (!await this.onSave()) return;
    const link = this.returnLink();
    if (link) {
      // By its place, since a new step, or a copy, has its key only now.
      const step = this.scenario()?.steps?.[changed]?.entityKey ?? null;
      await this.router.navigate(link.commands, {
        queryParams: link.queryParams, state: { ...this.listState, [SCENARIO_SAVED_STATE]: { step } },
      });
    }
  }

  /** The step to show as saved: the opened one if it was changed, else the first that was, else the opened one. */
  private changedStepIndex(): number {
    const rows = this.rows();
    const isChanged = (row: SequenceRow) => row.stepId == null || isEdited(row);
    const opened = this.openedStep() ? rows.findIndex(row => row.key === this.openedStep()) : -1;
    if (opened >= 0 && isChanged(rows[opened])) return opened;
    const changed = rows.findIndex(isChanged);
    return changed >= 0 ? changed : opened;
  }

  /** Goes to a tab; null is the first one, which leaves `tab` off the address. */
  private showTab(tab: string | null): void {
    if (this.isNew()) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, queryParamsHandling: 'merge', state: this.listState });
  }

  onCopy(): void {
    this.confirmationService.confirm({
      message: 'Create a copy of this scenario?',
      accept: async () => {
        const result = await this.commandService.execute('CopyScenario', {
          projectName: this.projectName,
          scenarioId: this.scenarioId
        });
        if (result.success && result.entity) {
          this.projectService.notifyTreeChanged();
          const copy = result.entity as ScenarioDto;
          this.router.navigate(['/projects', this.projectName, 'scenarios', copy.entityKey ?? copy.id]);
        } else {
          this.showError(result.error ?? 'Copy failed.');
        }
      }
    });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this scenario?',
      accept: async () => {
        const result = await this.commandService.execute('DeleteScenario', {
          projectName: this.projectName,
          scenarioId: this.scenarioId,
          version: this.version
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          // Nothing left to guard against - don't let the dirty check block the exit.
          this.detailsForm.markAsPristine();
          this.rows.set(this.savedRows());
          const link = this.returnLink();
          if (link) {
            // #625: back to the use case, which shows its first scenario now.
            void this.router.navigate(link.commands, {
              queryParams: { view: link.queryParams['view'] }, state: this.listState });
          } else {
            returnToList(this.router, this.projectName, 'scenarios');
          }
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  // ---- what uses the scenario ------------------------------------------------------------------------

  private readonly usedInSection = viewChild<RelationshipSectionComponent<ReferrerRow>>('usedInSection');
  readonly referrerRemoveAria = (r: ReferrerRow): string => 'Remove reference from ' + r.name;
  readonly referrerTrackBy = (r: ReferrerRow) => (r.primary ? 'primary-' : r.entityType + '-') + r.id;
  /** #578: a use case's primary scenario is changed on the use case, so its row has no remove. */
  readonly canRemoveReferrer = (r: ReferrerRow): boolean => !r.primary;
  readonly referrerName = (r: ReferrerRow): string => r.name;
  readonly referrerIcon = (r: ReferrerRow): string => ENTITY_ICONS[r.entityType] ?? '';
  readonly referrerType = (r: ReferrerRow): string => entityTypeLabel(r.entityType) + (r.primary ? ' (primary scenario)' : '');
  readonly referrerLink = (r: ReferrerRow): unknown[] | null => entityRoute(this.projectName, r.entityType, r.id, r.entityKey);

  /**
   * #578: everything that uses this scenario: the use cases it is the primary scenario of, then
   * the use cases it is an additional scenario of and the stories it realizes.
   */
  readonly referrers = computed<ReferrerRow[]>(() => [
    ...(this.scenario()?.primaryOf ?? []).map(r => ({ ...r, primary: true })),
    ...(this.scenario()?.referencedBy ?? []),
  ]);

  /** #578: the new scenario realizes the story it was started from. */
  private async linkToStory(storyId: number): Promise<void> {
    const result = await this.commandService.execute('AddScenarioToStory', {
      projectName: this.projectName,
      storyId,
      scenarioId: this.scenarioId,
    });
    if (result.success) {
      this.forStoryId = null;
      const story = result.entity as { name?: string } | null;
      this.messageService.add({ severity: 'success', summary: 'Linked',
        detail: 'This scenario is an acceptance criterion of ' + (story?.name ?? 'the story') + '.' });
    } else {
      this.showError(result.error ?? 'The scenario was saved but could not be linked to the story.');
    }
  }

  /** The use cases already using this scenario, left out of the Add to Use Case picker. */
  existingReferrerIds(): number[] {
    return this.referrers()
      .filter(r => r.id != null && r.entityType === 'UseCase')
      .map(r => r.id!);
  }

  /**
   * Reverse-add: add THIS scenario to the picked use case (as an additional scenario).
   * AddScenarioToUseCase merges the use case, not the scenario, so we reload the scenario
   * to refresh `referencedBy` rather than adopting `result.entity`.
   */
  async onReferrerSelected(ref: EntityReferenceDto): Promise<void> {
    this.showReferrerSelector = false;
    try {
      const result = await this.commandService.execute('AddScenarioToUseCase', {
        projectName: this.projectName,
        useCaseId: ref.id,
        scenarioId: this.scenarioId
      });
      if (result.success) {
        await this.loadScenario(false);
        this.messageService.add({ severity: 'success', summary: 'Reference added', detail: 'Reference added.' });
        this.usedInSection()?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add reference.');
      }
    } catch {
      this.showError('Failed to add reference.');
    }
  }

  async onRemoveReferrer(ref: ReferrerRow): Promise<void> {
    try {
      const result = ref.entityType === 'Story'
        ? await this.commandService.execute('RemoveScenarioFromStory', {
          projectName: this.projectName,
          storyId: ref.id,
          scenarioId: this.scenarioId
        })
        : await this.commandService.execute('RemoveScenarioFromUseCase', {
          projectName: this.projectName,
          useCaseId: ref.id,
          scenarioId: this.scenarioId
        });
      if (result.success) {
        await this.loadScenario(false);
        this.messageService.add({ severity: 'success', summary: 'Reference removed', detail: 'Reference removed.' });
        this.usedInSection()?.announceRemoved(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to remove reference.');
      }
    } catch {
      this.showError('Failed to remove reference.');
    }
  }

  onBack(): void {
    this.location.back();
  }
}
