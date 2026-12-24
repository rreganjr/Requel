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
  ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal, ViewChild,
  effect, afterNextRender, ElementRef, Injector,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReviewStatusComponent } from '../../shared/review-status';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location, NgTemplateOutlet } from '@angular/common';
import { map } from 'rxjs/operators';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { AutoComplete } from '@openng/optimus-ui/autocomplete';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SelectModule } from '@openng/optimus-ui/select';
import { MessageModule } from '@openng/optimus-ui/message';
import { AnnouncerService } from '../../core/announcer.service';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { DragDropModule, CdkDragDrop } from '@angular/cdk/drag-drop';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { CommandResult } from '../../models/command';
import { ScenarioDto, StepDto, EditStepInput, StepSummaryDto } from '../../models/scenario';
import { ScenarioService } from '../../core/scenario.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { carriedListState, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { ScenarioSelectorDialogComponent, ScenarioRef } from '../../shared/scenario-selector-dialog';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { EntityReferenceDto } from '../../models/entity-reference';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { InlineErrorComponent } from '../../shared/app-inline-error';
import {
  AppFormWizardComponent,
  AppWizardStepComponent,
  WizardCommitRequest,
} from '../../shared/app-form-wizard';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { issueSeverityTone } from '../../shared/severity';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { ActorService } from '../../core/actor.service';
import {
  actorRoleChoices, actorRoleFieldsOf, fromActorRoleChoice, readsAs, toActorRoleChoice,
} from '../../shared/actor-role';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import {
  SCENARIO_SAVED_STATE, UseCaseReturn, readUseCaseReturn, returnUseCase, useCaseReturnLink,
} from '../../shared/use-case-return';

const SCENARIO_TYPE_OPTIONS = [
  { label: 'Primary', value: 'Primary' },
  { label: 'PreCondition', value: 'PreCondition' },
  { label: 'Optional', value: 'Optional' },
  { label: 'Alternative', value: 'Alternative' },
  { label: 'Exception', value: 'Exception' },
];


/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This scenario was changed elsewhere. Your copy has been refreshed - review the values and continue.';

/**
 * One scenario step as a reactive group (#143). The editable fields (`name`, `scenarioType`,
 * `text`) carry validators; `stepId` / `isScenario` / `isNew` are metadata controls that ride
 * inside the group so a reorder moves a step's identity with it. `getRawValue()` emits all six —
 * including the disabled `name` on sub-scenario reference rows — so the submit payload is unchanged.
 */
type StepGroup = FormGroup<{
  stepId: FormControl<number | null>;
  /** #468: who does the step: '' (the wording says), PRIMARY_ACTOR, SYSTEM or NAMED:<actor>. */
  who: FormControl<string>;
  name: FormControl<string>;
  text: FormControl<string | null>;
  scenarioType: FormControl<string>;
  isScenario: FormControl<boolean>;
  isNew: FormControl<boolean>;
}>;

/** #483: how many existing steps a new step's name suggests at most. */
const STEP_SUGGESTION_LIMIT = 10;

/** #578: a Referenced By row; `primary` marks a use case this is the primary scenario of. */
type ReferrerRow = EntityReferenceDto & { primary?: boolean };

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scenario-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, ReviewStatusComponent, TermsUsedComponent, AiReviewButtonComponent, AppCardComponent, RouterLink, NgTemplateOutlet,
            ReactiveFormsModule, ButtonModule, InputText, AutoComplete, TextareaModule, SelectModule,
            MessageModule, DialogModule, ConfirmDialogModule, TooltipModule, DragDropModule,
            ScenarioSelectorDialogComponent, AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent, InlineErrorComponent,
            EntitySelectorDialogComponent, RelationshipSectionComponent],
  providers: [ConfirmationService],
  template: `
    <div class="scenario-editor" data-testid="scenario-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Scenario' : scenarioName()" entityLabel="Scenario"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'scenarios']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="scenario-error"
                         [updateAvailable]="updateAvailable()" updateTestid="scenario-update-banner"
                         [projectName]="projectName" entityType="Scenario" [entityId]="scenarioId" testid="scenario-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()">
        <!-- #625: opened from a use case, it goes back there. -->
        <ng-container ngProjectAs="[lead]">
          @if (returnLink(); as link) {
            <a class="rq-action-link back-link" [routerLink]="link.commands" [queryParams]="link.queryParams"
               [state]="listState" data-testid="scenario-back-to-use-case">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to {{ returnTo()!.name }}
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (!returnLink()) {
            <p-button label="Scenarios" icon="pi pi-list" severity="secondary" data-testid="scenario-back"
                      [outlined]="true" (onClick)="onBack()" />
          }
          @if (!isNew()) {
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary" data-testid="scenario-copy"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="scenario-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
            @if (returnLink() && canEdit()) {
              <p-button label="Save" severity="secondary" [outlined]="true" data-testid="scenario-save"
                        [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              <p-button label="Save & return" icon="pi pi-check" data-testid="scenario-save-return"
                        [disabled]="!canSave()" [loading]="saving()" (onClick)="onSaveAndReturn()" />
            }
          }
        </ng-container>
        <app-review-status ngProjectAs="[status]" [projectName]="projectName" entityType="Scenario"
                           [entityId]="scenarioId" [version]="version" [review]="isNew() ? null : review()"
                           (changed)="onReviewChanged($event)" />
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard (#173). Steps *are* the scenario - gating them behind a
              first save is what made the old create flow produce an empty scenario the user had
              to navigate back into.

              Unlike goal/story, both steps commit the SAME command: EditScenario carries the
              whole step list and rebuilds scenario.getSteps() server-side, so there is no
              per-association command to issue. Step 2 therefore re-sends name/type/text, which
              is why saveDetails() always reads them from the form rather than from a snapshot
              taken at step 1 - otherwise a back-navigation edit to the name would be silently
              discarded on Done.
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
                  <ng-container [ngTemplateOutlet]="stepsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          } @else {
            <app-card>
              <ng-container [ngTemplateOutlet]="detailsFields" />

              <div class="form-actions">
                @if (!returnLink()) {
                  <p-button label="Save" icon="pi pi-check" data-testid="scenario-save"
                            [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
                }
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="Scenario" [entityId]="scenarioId"
                                      [dirty]="hasUnsavedChanges()" />
              </div>
            </app-card>

            <ng-container [ngTemplateOutlet]="stepsSection"
                          [ngTemplateOutletContext]="{ heading: true }" />
            <ng-container [ngTemplateOutlet]="referencedBySection"
                          [ngTemplateOutletContext]="{ heading: true }" />
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <!-- Step detail edit dialog -->
          <p-dialog [visible]="editingStep() !== null" (visibleChange)="onStepDialogVisibleChange($event)"
                    [modal]="true" [focusOnShow]="true" [dismissableMask]="true" closeAriaLabel="Close"
                    [style]="{ width: '32rem' }" appendTo="body" header="Step Details"
                    data-testid="scenario-step-edit-dialog">
            <app-field label="Who does it" controlId="stepEditWho" [control]="editForm.controls.who"
                       [submitted]="editSubmitted()">
              <p-select appFieldControl inputId="stepEditWho" data-testid="scenario-step-edit-who"
                        [formControl]="editForm.controls.who" [options]="roleChoices()"
                        optionLabel="label" optionValue="value" appendTo="body" />
            </app-field>
            <app-field label="Name" controlId="stepEditName" [control]="editForm.controls.name"
                       [errorMessages]="stepNameErrors" [submitted]="editSubmitted()">
              <input appFieldControl pInputText [formControl]="editForm.controls.name" id="stepEditName"
                     [attr.maxlength]="nameMaxLength" data-testid="scenario-step-edit-name"
                     placeholder="Step description..." />
            </app-field>

            <app-field label="Type" controlId="stepEditType" [control]="editForm.controls.scenarioType"
                       [submitted]="editSubmitted()">
              <p-select appFieldControl inputId="stepEditType" data-testid="scenario-step-edit-type"
                        [formControl]="editForm.controls.scenarioType"
                        [options]="typeOptions" optionLabel="label" optionValue="value" appendTo="body" />
            </app-field>

            <app-field label="Notes" controlId="stepEditText" [control]="editForm.controls.text" [divider]="false"
                       [submitted]="editSubmitted()">
              <textarea appFieldControl pTextarea [formControl]="editForm.controls.text" id="stepEditText" rows="4" appAutoGrow
                        data-testid="scenario-step-edit-text"
                        placeholder="Additional details or notes..."></textarea>
            </app-field>
            <div class="dialog-actions">
              <p-button label="Apply" icon="pi pi-check" size="small" data-testid="scenario-step-edit-apply"
                        (onClick)="applyStepEdit()" />
              <p-button label="Cancel" severity="secondary" [outlined]="true" size="small"
                        (onClick)="closeStepEdit()" />
            </div>
          </p-dialog>

          <app-scenario-selector-dialog
            [visible]="showScenarioSelector"
            [projectName]="projectName"
            [excludeIds]="excludeScenarioIds()"
            (selected)="onSubScenarioSelected($event)"
            (closed)="showScenarioSelector = false" />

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

      <!-- #476: a warning icon on a sub-scenario row with open issues, colored by the highest
           severity; it opens the page where they can be seen and resolved. (#478: a plain step's
           row shows it as a button in the pencil's place instead.) -->
      <ng-template #stepIssuesIcon let-group>
        @if (issuesOf(group); as issues) {
          <a class="step-issues" data-testid="scenario-step-issues"
             [class]="'step-issues tone-' + issueTone(issues.highestOpenSeverity)"
             [attr.data-severity]="issues.highestOpenSeverity"
             [routerLink]="stepPageLink(group)"
             [attr.aria-label]="issuesLabel(issues)"
             [pTooltip]="issuesLabel(issues)" tooltipPosition="top">
            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          </a>
        }
      </ng-template>

      <ng-template #referencedBySection let-heading="heading">
        <app-relationship-section #scenarioReferencedBySection
          title="Referenced By" [showHeading]="heading"
          [items]="referrers()" [headers]="['Type', 'Name']"
          [canAdd]="canEdit() && scenarioId != null"
          addLabel="Add to Use Case" addTestid="scenario-add-referrer"
          removeTestid="scenario-remove-referrer" rowTestid="scenario-referrer-row" testid="scenario-referenced-by"
          emptyText="Not referenced by any use case or story yet."
          [removeAriaLabel]="referrerRemoveAria" [trackBy]="referrerTrackBy"
          [canRemoveRow]="canRemoveReferrer"
          (add)="showReferrerSelector = true" (remove)="onRemoveReferrer($event)">
          <ng-template #row let-r>
            <td data-testid="scenario-referrer-type">{{ referrerType(r) }}</td>
            <td>
              @if (referrerLink(r); as link) {
                <a class="entity-link" data-testid="scenario-referrer-link" [routerLink]="link">{{ r.name }}</a>
              } @else {
                {{ r.name }}
              }
            </td>
          </ng-template>
        </app-relationship-section>
      </ng-template>

      <!--
        Shared bodies. Each is used by both the wizard step and the edit view, so the two
        modes cannot drift apart. Controls bind with [formControl], not formControlName:
        these templates are projected into the wizard, where formControlName would look for
        a parent formGroup that is not there.
      -->
      <ng-template #detailsFields>
        <!-- #468: a scenario's name can have an actor role too. -->
        <app-field label="Who does it" controlId="scenarioWho" [control]="detailsForm.controls.who"
                   [submitted]="submitted()"
                   helper="With an actor, the name is only the action.">
          <p-select appFieldControl inputId="scenarioWho" data-testid="scenario-who"
                    [formControl]="detailsForm.controls.who" [options]="roleChoices()"
                    optionLabel="label" optionValue="value" />
        </app-field>
        <app-field [label]="detailsForm.controls.who.value ? 'Action' : 'Name'"
                   [helper]="detailsForm.controls.who.value ? scenarioReadsAs() : 'What happens in this scenario.'"
                   controlId="name" [control]="detailsForm.controls.name"
                   [errorMessages]="nameErrors"
                   [submitted]="submitted()">
          <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Scenario name" data-testid="scenario-name" />
        </app-field>

        <app-field label="Type" controlId="scenarioTypeInput"
                   [control]="detailsForm.controls.scenarioType"
                   [submitted]="submitted()">
          <p-select appFieldControl inputId="scenarioTypeInput" data-testid="scenario-type"
                    [formControl]="detailsForm.controls.scenarioType"
                    [options]="typeOptions" optionLabel="label" optionValue="value" />
        </app-field>

        <app-field label="Description" controlId="text" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" rows="4" appAutoGrow
                    placeholder="Scenario description" data-testid="scenario-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #stepsSection let-heading="heading">
        <div class="section">
          <div class="section-header">
            @if (heading) {
              <h2 class="rq-section-title">Steps</h2>
            }
            @if (canEdit()) {
              <div class="section-actions">
                <p-button label="Add Sub-scenario" icon="pi pi-sitemap" size="small"
                          severity="secondary" [outlined]="true"
                          data-testid="scenario-add-sub"
                          (onClick)="showScenarioSelector = true" />
              </div>
            }
          </div>

          <div cdkDropList data-testid="scenario-step-list" [cdkDropListDisabled]="!canEdit()"
               (cdkDropListDropped)="onDrop($event)"
               class="step-list">
            @if (canEdit()) {
              <button type="button" class="add-step-row" data-testid="scenario-add-step-top" (click)="addStepAt(0)">
                <i class="pi pi-plus" aria-hidden="true"></i> Add step
              </button>
            }
            @for (group of stepsForm.controls; track group; let stepIndex = $index) {
              <div cdkDrag class="step-row" data-testid="scenario-step-row"
                   [class.step-opened]="openedStep() !== null && stepKeyOf(group) === openedStep()"
                   [attr.data-step-index]="stepIndex">
                @if (canEdit()) {
                  <span cdkDragHandle class="drag-handle" data-testid="scenario-step-drag-handle"
                        pTooltip="Drag to reorder" tooltipPosition="left">
                    <i class="pi pi-bars"></i>
                  </span>
                }
                @if (stepKeyOf(group); as stepKey) {
                  <code class="step-key" data-testid="scenario-step-key">{{ stepKey }}</code>
                }
                @if (group.controls.isScenario.value) {
                  <i class="pi pi-sitemap step-icon"></i>
                  <a class="entity-link step-name"
                     data-testid="scenario-step-link"
                     [routerLink]="['/projects', projectName, 'scenarios', stepKeyOf(group) ?? group.controls.stepId.value!]">{{ rowReadsAs(group) }}</a>
                  <span class="step-type-badge">{{ group.controls.scenarioType.value }}</span>
                  <ng-container [ngTemplateOutlet]="stepIssuesIcon" [ngTemplateOutletContext]="{ $implicit: group }" />
                  @if (canEdit()) {
                    <p-button icon="pi pi-times" severity="danger" [text]="true"
                              data-testid="scenario-step-remove" [ariaLabel]="'Remove ' + group.controls.name.value + ' from scenario'"
                              size="small" pTooltip="Remove from scenario"
                              (onClick)="removeStep(group)" />
                  }
                } @else {
                  <!-- #468: who does the step; with an actor the name is only the action. -->
                  <p-select [formControl]="group.controls.who" [options]="roleChoices()"
                            optionLabel="label" optionValue="value" appendTo="body"
                            class="step-who" data-testid="scenario-step-who"
                            [ariaLabel]="'Step ' + (stepIndex + 1) + ': who does it'"
                            [readonly]="!canEdit()"
                            (onChange)="onStepNameChange()" />
                  @if (group.controls.isNew.value && canEdit()) {
                    <!-- #483: a new step's name suggests the project's existing steps; picking one
                         links that step instead of adding a new one. -->
                    <p-autoComplete [formControl]="group.controls.name"
                                    class="step-name-input step-name-suggest"
                                    data-testid="scenario-step-name-suggest"
                                    [suggestions]="stepSuggestions()"
                                    optionLabel="name"
                                    [minQueryLength]="2"
                                    [showEmptyMessage]="false"
                                    [delay]="150"
                                    appendTo="body"
                                    placeholder="Step description..."
                                    [pt]="stepNameInputPt(stepIndex, stepNameErr.message())"
                                    (completeMethod)="filterStepSuggestions($event.query)"
                                    (onFocus)="loadStepList()"
                                    (onSelect)="onStepSuggestionSelected(group, $event.value)"
                                    (keydown)="$event.stopPropagation()"
                                    (onBlur)="onStepNameChange()">
                      <ng-template #item let-step>
                        <div class="step-suggestion" data-testid="scenario-step-suggestion">
                          <span class="step-suggestion-name">{{ step.displayName ?? step.name }}</span>
                          <span class="step-suggestion-meta">{{ step.scenarioType }} &middot;
                            used in {{ step.usedIn }} {{ step.usedIn === 1 ? 'scenario' : 'scenarios' }}</span>
                        </div>
                      </ng-template>
                    </p-autoComplete>
                  } @else {
                    <input pInputText [formControl]="group.controls.name"
                           class="step-name-input"
                           data-testid="scenario-step-name"
                           placeholder="Step description..."
                           [attr.aria-label]="'Step ' + (stepIndex + 1) + ' description'"
                           [attr.maxlength]="nameMaxLength"
                           [readonly]="!canEdit()"
                           [attr.aria-invalid]="stepNameErr.message() ? 'true' : null"
                           [attr.aria-describedby]="stepNameErr.message() ? 'scenario-step-name-error-' + stepIndex : null"
                           (keydown)="$event.stopPropagation()"
                           (blur)="onStepNameChange()" />
                  }
                  <!-- #476: a saved step opens its own page (annotations, used in); a new one,
                       not saved yet, keeps the popup. Disabled while the scenario has unsaved
                       changes, because the step page saves on its own. #478: one button - the
                       pencil, or, when the step has open issues, the triangle in its place,
                       colored by the highest severity (shown read-only too). -->
                  @if (issuesOf(group); as issues) {
                    <p-button icon="pi pi-exclamation-triangle" [text]="true" size="small"
                              data-testid="scenario-step-issues"
                              [attr.data-severity]="issues.highestOpenSeverity"
                              [severity]="issueButtonSeverity(issues.highestOpenSeverity)"
                              [ariaLabel]="issuesLabel(issues)"
                              [disabled]="stepPencilDisabled(group)"
                              [pTooltip]="stepPencilDisabled(group) ? 'Save the scenario first' : issuesLabel(issues)"
                              tooltipPosition="top"
                              (onClick)="onStepPencil(group)" />
                  } @else if (canEdit()) {
                    <p-button icon="pi pi-pencil" [text]="true" size="small"
                              data-testid="scenario-step-edit" ariaLabel="Edit step details"
                              [disabled]="stepPencilDisabled(group)"
                              [pTooltip]="stepPencilDisabled(group) ? 'Save the scenario first' : 'Edit details'"
                              tooltipPosition="top"
                              (onClick)="onStepPencil(group)" />
                  }
                  @if (canEdit()) {
                    <p-button icon="pi pi-plus" severity="secondary" [text]="true"
                              data-testid="scenario-step-add-below" ariaLabel="Add step below"
                              size="small" pTooltip="Add step below" tooltipPosition="top"
                              (onClick)="addStepBelow(group)" />
                    <p-button icon="pi pi-times" severity="danger" [text]="true"
                              data-testid="scenario-step-remove" ariaLabel="Remove step"
                              size="small" pTooltip="Remove step" tooltipPosition="top"
                              (onClick)="removeStep(group)" />
                  }
                  <!-- Shared #134 inline contract: shows once the control is touched or a submit was
                       attempted. app-inline-error reads touched inside its OWN change detection, so
                       the touched read stays out of this template's checkNoChanges pass. -->
                  <app-inline-error #stepNameErr [control]="group.controls.name"
                                    [id]="'scenario-step-name-error-' + stepIndex"
                                    [submitted]="submitted()"
                                    [overrides]="{ required: 'A step needs a name.' }"
                                    testid="scenario-step-name-error" />
                }
                <!-- CDK drag placeholder styling -->
                <div *cdkDragPlaceholder class="step-row-placeholder"></div>
              </div>
            }
            @if (canEdit()) {
              <button type="button" class="add-step-row" data-testid="scenario-add-step-bottom" (click)="addStep()">
                <i class="pi pi-plus" aria-hidden="true"></i> Add step
              </button>
            }
          </div>

          @if (stepsDirty()) {
            <div class="steps-save-note">
              <p-message severity="info"
                         [text]="isNew()
                           ? 'Steps have unsaved changes. Press Done to apply.'
                           : 'Steps have unsaved changes. Click Save to apply.'" />
            </div>
          }
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .form-actions { margin-top: 1rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .section { margin-top: 1.5rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .section-actions { display: flex; gap: 0.5rem; }
    .steps-save-note { margin-top: 0.5rem; }
    .empty-text { color: var(--p-text-secondary-color); font-style: italic; }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }

    /* Step list */
    .step-list { border: 1px solid var(--p-surface-200); border-radius: 6px; }
    .step-row {
      display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;
      padding: 0.4rem 0.5rem;
      border-bottom: 1px solid var(--p-surface-100);
      background: var(--p-surface-0);
    }
    /* Inline per-step required message drops to its own line under the input. */
    app-inline-error { display: block; }
    .step-row app-inline-error:has(p) { flex-basis: 100%; margin-left: 1.75rem; }
    /* #468: the step's actor role, compact before its name. */
    .step-who { flex: 0 1 12rem; width: 12rem; min-width: 8rem; }
    .step-row:last-child { border-bottom: none; }
    /* #625: the step a use case's page opened the editor at. */
    .step-row.step-opened { background: var(--rq-tint-bg); box-shadow: inset 3px 0 0 var(--p-primary-color); }
    .back-link { margin-bottom: var(--rq-space-3); }
    /* #542 */
    .step-key {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--rq-font-size-xs); color: var(--rq-text-muted-color);
    }
    .step-row.cdk-drag-animating { transition: transform 250ms cubic-bezier(0,0,0.2,1); }
    .step-list.cdk-drop-list-dragging .step-row:not(.cdk-drag-placeholder) { transition: transform 250ms cubic-bezier(0,0,0.2,1); }
    .step-row-placeholder {
      height: 41px; background: var(--rq-drop-target-bg);
      border: 2px dashed var(--rq-drop-target-border);
      border-radius: 4px; flex: 1;
    }

    /* Standalone action row: 36px comfortable target (issue #141, WCAG 2.5.8). */
    .add-step-row {
      display: flex; align-items: center; justify-content: center; gap: 0.35rem;
      width: 100%; min-height: var(--rq-target-comfortable);
      border: none; background: transparent; font-family: inherit;
      padding: 0.3rem; cursor: pointer;
      font-size: 0.8rem; color: var(--p-text-secondary-color);
      border-bottom: 1px dashed var(--p-surface-200);
      transition: background 0.15s, color 0.15s;
    }
    .add-step-row:last-child { border-bottom: none; border-top: 1px dashed var(--p-surface-200); }
    .add-step-row:hover { background: var(--p-surface-50); color: var(--p-primary-color); }

    .drag-handle {
      cursor: grab; color: var(--p-text-secondary-color);
      padding: 0.25rem; flex-shrink: 0; line-height: 1;
    }
    .drag-handle:active { cursor: grabbing; }

    /* #468: room for the action beside the role; on a narrow window it wraps under it. */
    .step-name-input { flex: 1 1 12rem; min-width: 0; font-size: 0.9rem; }
    /* #483: the autocomplete fills the row like the plain input, and its suggestions show each
       step's type and use under its name. */
    .step-name-suggest { display: flex; }
    .step-name-suggest ::ng-deep .p-autocomplete-input { width: 100%; font-size: 0.9rem; }
    .step-suggestion { display: flex; flex-direction: column; }
    .step-suggestion-meta { font-size: 0.8rem; color: var(--rq-text-muted-color); }
    .step-name { flex: 1; font-size: 0.9rem; }
    .step-icon { color: var(--p-text-secondary-color); font-size: 0.85rem; flex-shrink: 0; }
    /* #476: the open-issues icon, colored by the highest open severity. */
    .step-issues { display: inline-flex; align-items: center; padding: 0 var(--rq-space-1); text-decoration: none; }
    .step-issues.tone-danger { color: var(--rq-tag-danger-fg); }
    .step-issues.tone-warning { color: var(--rq-tag-warning-fg); }
    .step-issues.tone-info, .step-issues.tone-neutral { color: var(--rq-tag-info-fg); }
    .step-type-badge {
      font-size: 0.75rem; padding: 0.1rem 0.4rem;
      background: var(--p-surface-200); border-radius: 4px;
      white-space: nowrap; flex-shrink: 0;
    }

    /* Step edit dialog */
    .dialog-actions { display: flex; gap: 0.5rem; justify-content: flex-end; margin-top: 1rem; }
  `]
})
export class ScenarioEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  isNew = signal(true);
  /**
   * #578: the story a new scenario was started from (`?story=<id>`); the scenario realizes it
   * once it is created.
   */
  private forStoryId: number | null = null;
  scenarioName = signal('');
  /** #468: the project's actors, for the "Who does it" choices. */
  private readonly actorService = inject(ActorService);
  readonly actorNames = signal<string[]>([]);
  readonly roleChoices = computed(() => actorRoleChoices(this.actorNames(),
    this.scenario()?.primaryActorName));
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

  /**
   * #468: how a row reads in this scenario: its role filled in with the primary actor the
   * scenario's use cases share, or the role itself when they don't.
   */
  rowReadsAs(group: StepGroup): string {
    return readsAs(group.controls.name.value, actorRoleFieldsOf(group.controls.who.value),
      this.scenario()?.primaryActorName);
  }
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.scenarioName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  scenario = signal<ScenarioDto | null>(null);
  errorMessage = signal<string | null>(null);
  retryable = signal(false);
  /** Sets the inline submit error and, by default, marks it non-retryable. */
  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }
  loading = signal(true);
  // Load failures tracked separately from save/SSE errors so the retryable
  // error state replaces the form only when the initial load fails.
  loadError = signal<string | null>(null);
  /** #525: the scenario read answered 404 (deleted, or never existed). */
  notFound = signal(false);
  /** #501: the review status and approval, from the last read or save. */
  readonly review = signal<ReviewDto | null>(null);
  /** #542: the key the entity is cited by; shown in the header with a copy button. */
  readonly entityKey = signal<string | null>(null);
  /** #542: each saved step's key, by step id (a shared step has one key wherever it is used). */
  readonly stepKeys = signal<Map<number, string>>(new Map());

  /** #501: a review command's result: its version and status, without touching the form. */
  onReviewChanged(entity: ReviewedEntity): void {
    this.version = entity.version;
    this.takeReview(entity);
  }

  /** #501: take the review status from a DTO that carries one. */
  private takeReview(dto: { review?: ReviewDto | null; entityKey?: string | null;
                               steps?: { id: number; entityKey?: string | null }[] | null } | null | undefined): void {
    if (dto && dto.review !== undefined) this.review.set(dto.review ?? null);
    // #542: the key never changes, so any DTO that carries it will do.
    if (dto?.entityKey) this.entityKey.set(dto.entityKey);
    if (dto?.steps) {
      const keys = new Map(this.stepKeys());
      for (const step of dto.steps) {
        if (step.entityKey) keys.set(step.id, step.entityKey);
      }
      this.stepKeys.set(keys);
    }
  }

  /** #542: a step row's key, once the step is saved. */
  stepKeyOf(group: StepGroup): string | null {
    const id = group.controls.stepId.value;
    return id == null ? null : this.stepKeys().get(id) ?? null;
  }
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  saving = signal(false);
  submitted = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Scenario'));
  canDelete = computed(() => this.permissionService.canDelete('Scenario'));
  /**
   * The scenario's step list as a reactive array (#143). Replaces the `stepNodes` signal and the
   * manual `stepsSaveNeeded` flag: dirty/valid now come from the form itself. Kept a sibling of
   * `detailsForm` (not nested) so the create wizard's Details step gates on `detailsForm` alone.
   */
  readonly stepsForm = new FormArray<StepGroup>([]);

  /**
   * `stepsForm.dirty` projected as a signal, for the template's unsaved-steps note only. Reading
   * the raw getter in an `@if` tripped NG0100 in the create wizard — the value settles a tick
   * after a step is added — and a signal is glitch-free across change detection. All logic
   * (hasUnsavedChanges / canSave) still reads `stepsForm` directly.
   */
  protected readonly stepsDirty = toSignal(
    this.stepsForm.events.pipe(map(() => this.stepsForm.dirty)),
    { initialValue: false },
  );
  editingStep = signal<StepGroup | null>(null);

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here - the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form. Replaces the `name` + `scenarioType` + `text` ngModel fields and
   * the hand-rolled `trackChanges()` + `original*` comparison, which the form's own dirty state
   * now covers.
   *
   * `text` carries no maxLength: `AbstractTextEntity.getText()` is `@Lob` server-side, so there
   * is no bound to mirror and inventing one would reject content the server accepts.
   */
  readonly detailsForm = new FormGroup({
    /** #468: the scenario name's actor role, as a step's. */
    who: new FormControl('', { nonNullable: true }),
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    scenarioType: new FormControl('Primary', {
      validators: [Validators.required],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A scenario needs a name.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  typeOptions = SCENARIO_TYPE_OPTIONS;
  showScenarioSelector = false;
  showReferrerSelector = false;
  /**
   * Reactive form backing the step-detail edit dialog (#202). Replaces the `editingName` /
   * `editingType` / `editingText` ngModel scratch fields: reset from the target group on open,
   * applied back to it on Apply. Kept separate from `stepsForm` — it's a scratch buffer, so only
   * Apply (via markStepsDirty) touches the persisted list.
   */
  readonly editForm = new FormGroup({
    who: new FormControl('', { nonNullable: true }),
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    scenarioType: new FormControl('Primary', { nonNullable: true }),
    text: new FormControl<string | null>(null),
  });
  /** Set true on an Apply attempt so the dialog's required message shows on an untouched field. */
  readonly editSubmitted = signal(false);
  readonly stepNameErrors = { required: 'A step needs a name.' };

  projectName = '';
  scenarioId: number | null = null;
  /**
   * #625: the use case the editor was opened from, once the scenario is known to be one of its own.
   * Null from the Scenarios list, and for an address that names a use case it isn't in.
   */
  private readonly returnFrom = signal<UseCaseReturn | null>(null);
  readonly returnTo = computed(() => this.isNew() ? null : returnUseCase(this.returnFrom(), this.scenario()));
  readonly returnLink = computed(() => {
    const from = this.returnFrom();
    const useCase = this.returnTo();
    const s = this.scenario();
    return from && useCase && s
      ? useCaseReturnLink(this.projectName, from, useCase, s.entityKey ?? s.id) : null;
  });
  protected readonly listState = carriedListState();
  /** The step it was opened at, by key. */
  readonly openedStep = computed(() => this.returnTo() ? this.returnFrom()?.step ?? null : null);
  private openedStepFocused = false;
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly openedStepFocus = effect(() => {
    if (this.openedStepFocused || !this.openedStep() || this.editorState() !== 'ready') return;
    this.openedStepFocused = true;
    afterNextRender(() => this.focusOpenedStep(), { injector: this.injector });
  });

  /** The step's text, or the scenario's title when the step isn't in it any more. */
  private focusOpenedStep(): void {
    const root = this.host.nativeElement;
    const field = root.querySelector<HTMLElement>('.step-opened input.step-name-input');
    if (field) {
      field.focus();
      field.scrollIntoView?.({ block: 'center' });
      return;
    }
    const title = root.querySelector<HTMLElement>('h1');
    title?.setAttribute('tabindex', '-1');
    title?.focus();
  }

  /** Saves as Save does; only a save that worked goes back, so a refused one keeps what was typed. */
  async onSaveAndReturn(): Promise<void> {
    const changed = this.changedStepIndex();
    if (!await this.onSave()) return;
    const link = this.returnLink();
    if (link) {
      // By its place, since a new step has its key only now.
      const step = this.scenario()?.steps?.[changed]?.entityKey ?? null;
      await this.router.navigate(link.commands, {
        queryParams: link.queryParams, state: { ...this.listState, [SCENARIO_SAVED_STATE]: { step } },
      });
    }
  }

  /** The step to show as saved: the opened one if it was changed, else the first that was, else the opened one. */
  private changedStepIndex(): number {
    const steps = this.stepsForm.controls;
    const opened = this.openedStep() ? steps.findIndex(s => this.stepKeyOf(s) === this.openedStep()) : -1;
    if (steps[opened]?.dirty) return opened;
    const changed = steps.findIndex(s => s.dirty);
    return changed >= 0 ? changed : opened;
  }

  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  protected version: number | null = null;
  private readonly destroyRef = inject(DestroyRef);
  private sseBound = false;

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
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.returnFrom.set(readUseCaseReturn(params)));
    this.detailsForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const { who, name } = this.detailsForm.getRawValue();
      this.detailsValue.set({ who, name });
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      void this.actorService.listActors(this.projectName)
        .then(actors => this.actorNames.set(actors.map(a => a.name)))
        .catch(() => this.actorNames.set([]));
      const idParam = params.get('scenarioId') ?? '';
      const newIsNew = idParam === 'new';

      // Reset the form synchronously for the new-scenario path BEFORE the
      // loadForProject await. Otherwise typing during the yield would later
      // be clobbered by the reset and Angular change-detection would clear
      // the input. See term-editor.ts for the same pattern.
      if (newIsNew) {
        this.isNew.set(true);
        this.scenario.set(null);
        this.scenarioId = null;
        this.version = null;
        this.review.set(null);
        this.wizardStep = 'details';
        this.submitted.set(false);
        // #578: "Create a scenario for this story" passes the story and a name to start from.
        const query = this.route.snapshot?.queryParamMap;
        const story = Number(query?.get('story'));
        this.forStoryId = Number.isInteger(story) && story > 0 ? story : null;
        this.detailsForm.reset({ who: '', name: query?.get('scenarioName') ?? '',
          scenarioType: 'Primary', text: '' });
        this.stepsForm.clear();
        this.stepsForm.markAsPristine();
        // New scenarios don't load — resolve the loading/error state so the
        // form renders immediately instead of the skeleton.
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
        this.scenarioId = typeof this.pageRef === 'number' ? this.pageRef : null;
        this.loadScenario();
      }
    });
  }

  /**
   * Dirty check across both reactive forms (#143). The step list is a sibling `FormArray`, so an
   * add / edit / remove / reorder shows up as `stepsForm.dirty` — no separate flag to keep in sync.
   */
  /** A cross-session update arrived while dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.detailsForm.markAsPristine();
    this.stepsForm.markAsPristine();
    await this.loadScenario(false);
    this.announcer.announce('Scenario reloaded.');
  }


  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * scenario (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  onIssueResolved(): void {
    const dirty = this.hasUnsavedChanges();
    void this.loadScenario(false);
    if (dirty) {
      this.updateAvailable.set(true);
      this.announcer.announce('Resolving the issue changed this scenario. Your unsaved changes are preserved.');
    }
  }
  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty || this.stepsForm.dirty;
  }

  /** Edit-mode Save: blocked on invalid details OR an invalid step, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.stepsForm.valid
      && this.hasUnsavedChanges() && !this.saving();
  }

  ngOnDestroy(): void {
    if (this.scenarioId) {
      void this.eventStreamService.removeSubscription('Scenario', this.scenarioId);
    }
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadScenario();
  }

  /**
   * Reads the scenario and applies it in two parts: server state always, form and step state only
   * when the user has nothing in progress.
   *
   * The guard used to be `fromSSE && (...)`, so only a background refresh protected the user's
   * work. Unlike the other editors in #185 the initial load was never the problem here - this
   * editor is render-gated (`loading = signal(true)` with the form behind `@if (loading())`), so
   * there is no window to type into before the fetch returns. The unprotected callers were the
   * *other* two: the post-save refetch and the 409 recovery, both of which passed `fromSSE = false`
   * and so reset unconditionally. The 409 one is the live bug - it threw away the edit the user
   * was retrying, which is the opposite of what #184 established for goal/story/actor.
   *
   * `fromSSE` is gone; the guard no longer varies by caller. `skeleton` keeps its own default.
   *
   * The three conditions are unchanged. `saving()` matters more than it looks: the post-save
   * refetch runs while `saving()` is still true, so it now deterministically takes the merge path
   * below - which is exactly the path it wants, since the form was marked pristine and the step
   * list settled before it was issued. `editingStep() !== null` means the step-detail popup is
   * open, and replacing `stepNodes` would orphan the object it points at.
   *
   * @param skeleton show the loading skeleton. Suppressed for background refreshes, where blanking
   *                 the wizard panel the user is standing in would be worse than a stale moment.
   */
  private async loadScenario(skeleton = true): Promise<void> {
    // Only the user-initiated load drives the skeleton / retryable error state; a background
    // refresh must not blank the form the user is looking at.
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const s = await this.scenarioService.getScenario(this.projectName, this.scenarioId ?? this.pageRef!);
      this.scenarioId = s.id;
      // Always take the version. The entity moved on, and holding the stale one guarantees a
      // 409 on the user's next save.
      this.version = s.version;
      this.takeReview(s);
      this.scenario.set(s);
      // Checked after the fetch so it catches edits made while the request was in flight.
      if (this.hasUnsavedChanges() || this.saving() || this.editingStep() !== null) {
        this.mergeStepIds(s.steps ?? []);
        return;
      }
      this.scenarioName.set(s.displayName ?? s.name);
      this.detailsForm.reset({
        who: toActorRoleChoice(s),
        name: s.name,
        scenarioType: s.scenarioType ?? 'Primary',
        text: s.text ?? '',
      });
      this.setStepsFromServer(s.steps ?? []);
    } catch (e) {
      // A background refresh failure shows a non-blocking message; an initial
      // load failure shows the retryable error state in place of the form, or the
      // not-found state when the scenario doesn't exist (#525).
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load scenario.');
      } else {
        this.showError('Failed to load scenario.');
      }
    } finally {
      if (skeleton) {
        this.loading.set(false);
      }
    }
    if (this.scenarioId && !this.sseBound) {
      void this.eventStreamService.addSubscription('Scenario', this.scenarioId);
      this.sseBound = true;
      this.eventStreamService.events$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(envelope => {
        if (envelope.targetType !== 'Scenario' || envelope.targetId !== this.scenarioId) return;
        if (envelope.eventType === 'TargetDeleted') {
          this.announcer.announce('This scenario was deleted in another session.');
          return;
        }
        const dirty = this.hasUnsavedChanges();
        void this.loadScenario(false);
        if (dirty) {
          this.updateAvailable.set(true);
          this.announcer.announce('This scenario was changed elsewhere. Your unsaved changes are preserved.');
        } else {
          this.announcer.announceThrottled('Scenario:' + this.scenarioId, 'This scenario was updated.');
        }
      });
    }
  }

  /**
   * Copy server-assigned ids onto the nodes the user is already holding, instead of replacing the
   * array wholesale.
   *
   * `stepsForm` is not display state like `actor-editor`'s tables - it is editable state submitted
   * with `EditScenario`, so it can go neither inside the guard nor outside it. The post-save
   * refetch exists precisely so newly created steps pick up their ids; if the user types during it
   * the guard skips `setStepsFromServer(...)` and those groups keep `stepId: null` / `isNew: true`, and
   * the next `EditScenario` sends them as new again - duplicating them server-side.
   *
   * Only id-less nodes are filled in, and matching is by position, which is how `EditScenario`
   * submits the list: sent and rebuilt wholesale, in order. Known gap: if the user reorders steps
   * between the save and this refetch, an id-less node can sit at a position now held by a
   * different server step and take the wrong id. Pinned by a test rather than fixed - the ids are
   * only unknown for the brief window just after a create, and an identity match would need a key
   * the client does not have for a step the server has never seen.
   */
  private mergeStepIds(steps: StepDto[]): void {
    this.stepsForm.controls.forEach((group, i) => {
      const step = steps[i];
      if (!step || group.controls.stepId.value != null) {
        return;
      }
      // Reconciliation, not a user edit: patch quietly and do NOT touch pristine/dirty, so a
      // mid-refetch edit is neither lost nor made to look already-saved.
      group.patchValue({ stepId: step.id, isNew: false }, { emitEvent: false });
    });
  }

  /** Rebuild the step array from server state and settle it to pristine. */
  private setStepsFromServer(steps: StepDto[]): void {
    this.stepsForm.clear();
    for (const step of steps) {
      this.stepsForm.push(this.makeStepGroup({
        stepId: step.id,
        who: toActorRoleChoice(step),
        name: step.name,
        text: step.text ?? null,
        scenarioType: step.scenarioType ?? this.detailsForm.controls.scenarioType.value,
        isScenario: step.isScenario,
        isNew: false,
      }));
    }
    this.stepsForm.markAsPristine();
  }

  onStepNameChange(): void {
    this.markStepsDirty();
  }
  /** #483: the project's plain steps, loaded on the first focus of a new step's name. */
  private readonly stepList = signal<StepSummaryDto[] | null>(null);
  private stepListLoad: Promise<StepSummaryDto[]> | null = null;
  readonly stepSuggestions = signal<StepSummaryDto[]>([]);

  /** #483: loads the project's steps once per editor visit; a failure just means no suggestions. */
  loadStepList(): Promise<StepSummaryDto[]> {
    if (!this.stepListLoad) {
      this.stepListLoad = this.scenarioService.listSteps(this.projectName)
        .then(steps => {
          this.stepList.set(steps);
          return steps;
        })
        .catch(() => {
          this.stepListLoad = null;
          return [] as StepSummaryDto[];
        });
    }
    return this.stepListLoad;
  }

  /**
   * #483: the existing steps whose names contain `query`, case aside, without the steps already
   * in this scenario. Up to 10.
   */
  async filterStepSuggestions(query: string): Promise<void> {
    const steps = await this.loadStepList();
    const needle = (query ?? '').trim().toLowerCase();
    const inScenario = new Set(this.stepsForm.getRawValue()
      .filter(step => !step.isScenario && step.stepId != null)
      .map(step => step.stepId));
    this.stepSuggestions.set(needle.length === 0 ? [] : steps
      .filter(step => !inScenario.has(step.id) && step.name.toLowerCase().includes(needle))
      .slice(0, STEP_SUGGESTION_LIMIT));
  }

  /**
   * #483: links an existing step in place of the new one: the row takes its id, name, notes and
   * type, and is no longer new, so Save sends it by `stepId` and keeps its notes.
   */
  onStepSuggestionSelected(group: StepGroup, step: StepSummaryDto): void {
    group.patchValue({
      stepId: step.id,
      who: toActorRoleChoice(step),
      name: step.name,
      text: step.text ?? null,
      scenarioType: step.scenarioType ?? group.controls.scenarioType.value,
      isNew: false,
    });
    this.stepSuggestions.set([]);
    this.markStepsDirty();
    this.announcer.announce(`Linked the existing step ${step.name}.`);
  }

  /** #483: puts the step name's test id, label and error wiring on the autocomplete's input. */
  stepNameInputPt(stepIndex: number, error: string | null | undefined): object {
    return {
      pcInputText: {
        root: {
          'data-testid': 'scenario-step-name',
          'aria-label': 'Step ' + (stepIndex + 1) + ' description',
          maxlength: this.nameMaxLength,
          'aria-invalid': error ? 'true' : null,
          'aria-describedby': error ? 'scenario-step-name-error-' + stepIndex : null,
        },
      },
    };
  }

  /** #483: the name of a new step that is also a scenario's name, if any. */
  private async newStepNamedLikeAScenario(): Promise<string | undefined> {
    let scenarios: ScenarioDto[];
    try {
      scenarios = await this.scenarioService.listScenarios(this.projectName);
    } catch {
      return undefined;
    }
    return this.stepsForm.getRawValue()
      .filter(step => !step.isScenario && step.stepId == null)
      .map(step => step.name.trim())
      .find(name => scenarios.some(scenario => scenario.name.toLowerCase() === name.toLowerCase()));
  }

  /**
   * #483: the message for a refused save. A 409 `CONFLICT` (#482) where a new step is named like
   * an existing step, or like a scenario, gets the editor's own words, since the server's are for
   * API callers; any other refusal shows the server's message.
   */
  private async refusalMessage(result: CommandResult<unknown>, fallback: string): Promise<string> {
    if (result.status === 409 && result.code === 'CONFLICT') {
      const steps = await this.loadStepList();
      const taken = this.stepsForm.getRawValue()
        .filter(step => !step.isScenario && step.stepId == null)
        .map(step => step.name.trim())
        .find(name => steps.some(existing => existing.name.toLowerCase() === name.toLowerCase()));
      if (taken) {
        return `Another step in this project is already named '${taken}'. Pick it from the `
          + 'suggestions to reuse it, or choose a different name.';
      }
      const scenarioName = await this.newStepNamedLikeAScenario();
      if (scenarioName) {
        return `A scenario in this project is already named '${scenarioName}'. Use Add `
          + 'Sub-scenario to include it as a step, or choose a different name.';
      }
    }
    return result.error ?? fallback;
  }


  excludeScenarioIds(): number[] {
    const ids: number[] = [];
    if (this.scenarioId) ids.push(this.scenarioId);
    for (const step of this.stepsForm.getRawValue()) {
      if (step.isScenario && step.stepId != null) ids.push(step.stepId);
    }
    return ids;
  }

  /**
   * Build a step group. Sub-scenario reference rows render as a link, not an input, and their name
   * is server-provided — disable the `name` control so a reference can never make `stepsForm`
   * invalid; `getRawValue()` still emits it, so the submit payload is unchanged.
   */
  private makeStepGroup(data: {
    stepId: number | null; who?: string; name: string; text: string | null;
    scenarioType: string; isScenario: boolean; isNew: boolean;
  }): StepGroup {
    const name = new FormControl(data.name, {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    });
    if (data.isScenario) name.disable();
    const who = new FormControl(data.who ?? '', { nonNullable: true });
    // A nested scenario's role is edited on its own page.
    if (data.isScenario) who.disable();
    return new FormGroup({
      stepId: new FormControl<number | null>(data.stepId),
      who,
      name,
      text: new FormControl<string | null>(data.text),
      scenarioType: new FormControl(data.scenarioType, { nonNullable: true }),
      isScenario: new FormControl(data.isScenario, { nonNullable: true }),
      isNew: new FormControl(data.isNew, { nonNullable: true }),
    });
  }

  private newStepGroup(): StepGroup {
    return this.makeStepGroup({
      stepId: null, name: '', text: null,
      scenarioType: this.detailsForm.controls.scenarioType.value,
      isScenario: false, isNew: true,
    });
  }

  /**
   * Structural changes to a `FormArray` (push / insert / removeAt / reorder) do not mark it dirty
   * on their own, so add / remove / reorder call this. Inline field edits dirty their control.
   */
  private markStepsDirty(): void {
    this.stepsForm.markAsDirty();
  }

  addStep(): void {
    this.stepsForm.push(this.newStepGroup());
    this.markStepsDirty();
  }

  addStepAt(index: number): void {
    this.stepsForm.insert(index, this.newStepGroup());
    this.markStepsDirty();
  }

  addStepBelow(group: StepGroup): void {
    const idx = this.stepsForm.controls.indexOf(group);
    this.stepsForm.insert(idx + 1, this.newStepGroup());
    this.markStepsDirty();
  }

  removeStep(group: StepGroup): void {
    const idx = this.stepsForm.controls.indexOf(group);
    if (idx >= 0) this.stepsForm.removeAt(idx);
    this.markStepsDirty();
  }

  onDrop(event: CdkDragDrop<StepGroup[]>): void {
    const group = this.stepsForm.at(event.previousIndex);
    this.stepsForm.removeAt(event.previousIndex);
    this.stepsForm.insert(event.currentIndex, group);
    this.markStepsDirty();
  }

  /**
   * #476: the open-issue summary of a row's step or sub-scenario, from the last scenario read, or
   * null when it has none (or is new and not saved yet).
   */
  issuesOf(group: StepGroup): StepDto | null {
    const id = group.controls.stepId.value;
    if (id == null) return null;
    const step = (this.scenario()?.steps ?? []).find(s => s.id === id);
    return step && (step.openIssues ?? 0) > 0 ? step : null;
  }

  issuesLabel(step: StepDto): string {
    const n = step.openIssues ?? 0;
    const severity = step.highestOpenSeverity ? `, highest ${step.highestOpenSeverity}` : '';
    return `${n} open issue${n === 1 ? '' : 's'}${severity}`;
  }

  issueTone(severity: string | null | undefined): string {
    return issueSeverityTone(severity);
  }

  /**
   * #478: the step row's triangle is a p-button, whose inner button a component style can't
   * reach, so its color is the button's own severity, mapped from the issue tone.
   */
  issueButtonSeverity(severity: string | null | undefined): 'danger' | 'warn' | 'info' {
    const tone = issueSeverityTone(severity);
    return tone === 'danger' ? 'danger' : tone === 'warning' ? 'warn' : 'info';
  }

  /** #476: the page of a row's step, or of the scenario used as that step. */
  stepPageLink(group: StepGroup): (string | number)[] {
    return ['/projects', this.projectName,
      group.controls.isScenario.value ? 'scenarios' : 'steps',
      this.stepKeyOf(group) ?? group.controls.stepId.value!];
  }

  /** #476: the step page saves on its own, so it can't open over unsaved scenario changes. */
  stepPencilDisabled(group: StepGroup): boolean {
    return group.controls.stepId.value != null && this.hasUnsavedChanges();
  }

  onStepPencil(group: StepGroup): void {
    if (group.controls.stepId.value != null) {
      void this.router.navigate(this.stepPageLink(group));
    } else {
      this.openStepEdit(group);
    }
  }

  openStepEdit(group: StepGroup): void {
    this.editSubmitted.set(false);
    this.editForm.reset({
      who: group.controls.who.value,
      name: group.controls.name.value,
      scenarioType: group.controls.scenarioType.value,
      text: group.controls.text.value,
    });
    this.editingStep.set(group);
  }

  applyStepEdit(): void {
    const group = this.editingStep();
    if (!group) return;
    // Validate on click: a blank / too-long name keeps the dialog open with the message shown,
    // rather than silently applying (mirrors onSave marking the details form touched).
    this.editSubmitted.set(true);
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    const { who, name, scenarioType, text } = this.editForm.getRawValue();
    group.patchValue({ who, name, scenarioType, text: text || null });
    group.markAsDirty();
    this.editingStep.set(null);
  }

  closeStepEdit(): void {
    this.editingStep.set(null);
  }

  /**
   * Bridges Optimus UI's user-initiated closes (Escape, mask click, close icon) back to our
   * single source of truth. Optimus UI emits visibleChange(false) on those paths; clearing
   * editingStep drives [visible] false and lets the dialog restore focus to the opener.
   * (Apply/Cancel already clear editingStep directly.)
   */
  onStepDialogVisibleChange(visible: boolean): void {
    if (!visible && this.editingStep() !== null) {
      this.closeStepEdit();
    }
  }

  onSubScenarioSelected(ref: ScenarioRef): void {
    this.showScenarioSelector = false;
    this.stepsForm.push(this.makeStepGroup({
      stepId: ref.id, name: ref.name, text: null,
      scenarioType: ref.scenarioType ?? this.detailsForm.controls.scenarioType.value,
      isScenario: true, isNew: false,
    }));
    this.markStepsDirty();
  }

  private buildStepInputs(): EditStepInput[] {
    return this.stepsForm.getRawValue().map(step => ({
      stepId: step.stepId,
      name: step.name,
      // '' clears; null would leave the step's text as it is (#316).
      text: step.text ?? '',
      scenarioTypeName: step.scenarioType,
      isScenario: step.isScenario,
      // #468: a plain step's role (NONE clears it); a nested scenario's is left as it is.
      ...(step.isScenario ? {} : fromActorRoleChoice(step.who)),
    }));
  }

  /**
   * Runs the commit for the wizard's current step.
   *
   * Both steps issue `EditScenario`, because steps are part of the scenario's own save rather
   * than separate association commands. Step 1 creates and yields the id/version; step 2
   * re-sends the same details plus the step list against the refreshed version.
   */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    this.submitted.set(true);
    if (this.detailsForm.invalid || this.stepsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      this.stepsForm.markAllAsTouched();
      request.fail('Please fix the highlighted fields.');
      return;
    }
    const result = await this.saveDetails();

    if (result.success) {
      request.complete();
      return;
    }
    if (await this.recoverFromStaleVersion(result)) {
      request.fail(STALE_VERSION_MESSAGE);
      return;
    }
    request.fail(await this.refusalMessage(result, 'Save failed.'));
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
   * Issues `EditScenario` for the Details values plus the current step list and, on success,
   * adopts the id and version from the response.
   *
   * The version is **spent on use**: `EditScenarioCommandImpl` calls `checkExpectedVersion` and
   * then merges the scenario twice, so every accepted save bumps it. It is re-read from
   * `result.entity` each time - holding the value captured at create and sending it again,
   * which is exactly what happens when the user steps back to Details and continues a second
   * time, is a guaranteed 409.
   *
   * Name/type/text come from the form on every call, never from a snapshot: step 2 re-sends
   * them, so a back-navigation edit has to be picked up here or it is silently dropped.
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const { who, name, scenarioType, text } = this.detailsForm.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        name,
        // #468: the scenario name's role; NONE clears it.
        ...fromActorRoleChoice(who),
        // '' clears; null would leave the text as it is (#316).
        text,
        scenarioTypeName: scenarioType,
        steps: this.buildStepInputs(),
      };
      if (this.scenarioId != null) input['scenarioId'] = this.scenarioId;
      if (this.version != null) input['version'] = this.version;

      const result = await this.commandService.execute('EditScenario', input);
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      const wasCreate = this.scenarioId == null;
      if (wasCreate) {
        this.projectService.notifyTreeChanged();
      }

      const saved = result.entity as ScenarioDto | null;
      if (saved) {
        this.scenarioId = saved.id;
        this.version = saved.version;
        this.takeReview(saved);
        this.scenarioName.set(saved.displayName ?? saved.name);
      }
      if (wasCreate && this.forStoryId != null && this.scenarioId != null) {
        await this.linkToStory(this.forStoryId);
      }
      this.detailsForm.markAsPristine();
      this.stepsForm.markAsPristine();
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Scenario saved.' });

      // Refetch so new steps pick up their server-assigned ids, and so the SSE subscription
      // starts the first time the scenario exists. No skeleton: in the wizard that would
      // blank the panel the user is standing in.
      if (this.scenarioId != null) {
        await this.loadScenario(false);
      }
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
      this.saving.set(false);
    }
  }

  /**
   * If `result` is an optimistic-lock conflict (HTTP 409 from
   * `EntityLockException.staleEntity`), refetch so the held version is current and the user
   * can retry. Returns whether it handled the result.
   */
  private async recoverFromStaleVersion(result: CommandResult<unknown>): Promise<boolean> {
    if (!isStaleVersion(result) || this.scenarioId == null) {
      return false;
    }
    await this.loadScenario(false);
    return true;
  }

  /** Edit-mode Save. True when the scenario was saved. */
  async onSave(): Promise<boolean> {
    this.submitted.set(true);
    if (this.detailsForm.invalid || this.stepsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      this.stepsForm.markAllAsTouched();
      return false;
    }

    const result = await this.saveDetails();
    if (result.success) {
      return true;
    }
    if (await this.recoverFromStaleVersion(result)) {
      this.showError(STALE_VERSION_MESSAGE);
      return false;
    }
    this.showError(await this.refusalMessage(result, 'Save failed.'));
    this.retryable.set(isNetworkError(result));
    return false;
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
          this.stepsForm.markAsPristine();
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

  @ViewChild('scenarioReferencedBySection') scenarioReferencedBySection?: RelationshipSectionComponent<ReferrerRow>;
  referrerRemoveAria = (r: EntityReferenceDto): string => 'Remove reference from ' + r.name;
  refTrackBy = (x: EntityReferenceDto) => x.id;
  referrerTrackBy = (x: ReferrerRow) => (x.primary ? 'primary-' : x.entityType + '-') + x.id;
  /** #578: a use case's primary scenario is changed on the use case, so its row has no remove. */
  canRemoveReferrer = (r: ReferrerRow): boolean => !r.primary;

  /**
   * #578: everything that uses this scenario: the use cases it is the primary scenario of, then
   * the use cases it is an additional scenario of and the stories it realizes.
   */
  referrers(): ReferrerRow[] {
    const scenario = this.scenario();
    return [
      ...(scenario?.primaryOf ?? []).map(r => ({ ...r, primary: true })),
      ...(scenario?.referencedBy ?? []),
    ];
  }

  referrerType(r: ReferrerRow): string {
    const label: Record<string, string> = { UseCase: 'Use Case', Story: 'Story' };
    const type = label[r.entityType] ?? r.entityType;
    return r.primary ? type + ' (primary scenario)' : type;
  }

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

  /** Route for a referring container row, or null when its type has no editor route. */
  referrerLink(r: EntityReferenceDto): unknown[] | null {
    const seg: Record<string, string> = {
      UseCase: 'use-cases', Story: 'stories', Actor: 'actors', Goal: 'goals',
      Stakeholder: 'stakeholders', UserStakeholder: 'stakeholders', NonUserStakeholder: 'stakeholders',
    };
    const path = r.entityType ? seg[r.entityType] : undefined;
    return path && r.id != null ? ['/projects', this.projectName, path, r.entityKey ?? r.id] : null;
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
        this.scenarioReferencedBySection?.announceAdded(ref.name);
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
        this.scenarioReferencedBySection?.announceRemoved(ref.name);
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
