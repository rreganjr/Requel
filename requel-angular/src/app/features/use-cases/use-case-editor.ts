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
  Component, computed, OnDestroy, OnInit, signal, ViewChild, ChangeDetectionStrategy, inject, DestroyRef, effect,
  afterNextRender, ElementRef, Injector, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReviewStatusComponent } from '../../shared/review-status';
import { ReviewDto, ReviewedEntity } from '../../models/review';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { Location, NgTemplateOutlet } from '@angular/common';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { AnnouncerService } from '../../core/announcer.service';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { TableModule } from '@openng/optimus-ui/table';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { SelectModule } from '@openng/optimus-ui/select';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { UseCaseDto } from '../../models/use-case';
import { GoalDto } from '../../models/goal';
import { ActorDto } from '../../models/actor';
import { StoryDto } from '../../models/story';
import { ScenarioDto, StepDto } from '../../models/scenario';
import { EntityReferenceDto } from '../../models/entity-reference';
import { UseCaseService } from '../../core/use-case.service';
import { ActorService } from '../../core/actor.service';
import { ScenarioService } from '../../core/scenario.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { takeScenarioSaved, useCaseReturnParams } from '../../shared/use-case-return';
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
import { CommandResult } from '../../models/command';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { readsAs } from '../../shared/actor-role';
import { TermsUsedComponent } from '../../shared/terms-used';
import { UseCaseScenariosComponent } from './use-case-scenarios';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, entityRoute, itemRef } from '../../shared/entity-routes';
import { RelationshipSummaryDto } from '../../models/model-relationship';


/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This use case was changed elsewhere. Your copy has been refreshed - review the values and continue.';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-editor',
  standalone: true,
  imports: [AutoGrowDirective, UseCaseScenariosComponent, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, ReviewStatusComponent, TermsUsedComponent, AiReviewButtonComponent, AppCardComponent, RouterLink, NgTemplateOutlet, ReactiveFormsModule,
            ButtonModule, InputText, TextareaModule, ConfirmDialogModule, TableModule, TooltipModule, SelectModule, RelationshipSectionComponent,
            EntitySelectorDialogComponent, AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="use-case-editor" data-testid="use-case-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Use Case' : useCaseName()" entityLabel="Use case"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'use-cases']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="use-case-error"
                         [updateAvailable]="updateAvailable()" updateTestid="use-case-update-banner"
                         [projectName]="projectName" entityType="UseCase" [entityId]="useCaseId" testid="use-case-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [showAnnotations]="!editing()" [showSources]="!editing()">
        <a ngProjectAs="[lead]" class="rq-action-link back-link" [routerLink]="listReturn.commands"
           [queryParams]="listReturn.queryParams" [state]="{ returning: true }" data-testid="use-case-back">
          <i class="pi pi-arrow-left" aria-hidden="true"></i> Use cases
        </a>
        <ng-container ngProjectAs="[actions]">
          @if (!isNew()) {
            @if (canEdit() && !editing()) {
              <a class="p-button p-component p-button-outlined p-button-secondary" [routerLink]="[]"
                 [queryParams]="{ edit: 'details' }" queryParamsHandling="merge" [state]="listState" data-testid="use-case-edit">
                <i class="pi pi-pencil" aria-hidden="true"></i> Edit use case
              </a>
            }
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="use-case-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="uc-summary" [class.uc-summary-form]="editing()">
              @if (useCase()?.primaryActorName; as actor) {
                <span class="uc-actor" data-testid="use-case-header-actor">Primary actor <strong>{{ actor }}</strong></span>
              }
              <app-review-status class="uc-review" [projectName]="projectName" entityType="UseCase"
                                 [entityId]="useCaseId" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
            @if (useCase()?.text && !editing()) {
              <p class="rq-display-text uc-text" data-testid="use-case-description">{{ useCase()!.text }}</p>
            }
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard (#173). Four steps because this editor gates five separate
              sections; grouping Goals with Stories keeps the count at four without putting six
              tables on one panel. Step 1 commits EditUseCase, which is what gives every later step
              the persisted useCaseId its selector needs.
            -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New use case steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="use-case-wizard"
            >
              <app-wizard-step key="details" label="Details" helper="Name, actor and description"
                               [form]="detailsForm">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="scenarios" label="Scenarios" helper="Primary and additional"
                               [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="scenariosSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="goals-stories" label="Goals & Stories" helper="What it satisfies"
                               [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="goalsSection"
                                [ngTemplateOutletContext]="{ heading: true }" />
                  <ng-container [ngTemplateOutlet]="storiesSection"
                                [ngTemplateOutletContext]="{ heading: true }" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="actors" label="Actors" helper="Additional actors"
                               [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="actorsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          } @else {
            <app-card data-testid="use-case-edit-form">
              <ng-container [ngTemplateOutlet]="detailsFields" />

              <div class="form-actions">
                <p-button label="Save" icon="pi pi-check" data-testid="use-case-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
                <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="use-case-edit-cancel"
                          (onClick)="stopEditing()" />
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="UseCase" [entityId]="useCaseId"
                                      [dirty]="hasUnsavedChanges()" />
              </div>
            </app-card>
          }
        </ng-template>

        <!-- #625: the saved use case, to read. Each tab is built when it is first opened. -->
        <ng-template rqEditorTab="scenarios">
          @if (useCase(); as uc) {
            <app-use-case-scenarios [projectName]="projectName" [useCase]="uc" [canEdit]="canEdit()" [saving]="saving()"
                                    [saved]="saved()" (savedShown)="saved.set(null)" (add)="showScenarioSelector = true" (removed)="removeScenario($event)"
                                    (createPrimary)="createPrimaryScenario()" (selectPrimary)="showPrimaryScenarioSelector = true" />
          }
        </ng-template>
        <ng-template rqEditorTab="traceability">
          <div class="tab-sections">
            <ng-container [ngTemplateOutlet]="goalsSection" [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
            <ng-container [ngTemplateOutlet]="storiesSection" [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
            <!-- #583: the relationships in the solution model that realize this use case; edited in the Model (#584). -->
            <app-relationship-section title="Realized by" layout="rows" [items]="relationships()" [canRemove]="false"
              emptyText="Nothing in the model realizes this use case yet."
              testid="use-case-realized-by" rowTestid="use-case-realized-by-row" linkTestid="use-case-realized-by-link"
              rowIcon="pi pi-share-alt" [rowText]="relationshipText" [rowLink]="relationshipLink" [rowMeta]="relationshipMeta"
              [trackBy]="refTrackBy" />
          </div>
        </ng-template>
        <ng-template rqEditorTab="actors">
          <div class="tab-sections">
            <app-relationship-section title="Primary actor" layout="rows" [items]="primaryActor()" [canRemove]="false"
              emptyText="No primary actor." testid="use-case-primary-actor-section" rowTestid="use-case-primary-actor-row"
              linkTestid="use-case-primary-actor-link" rowIcon="pi pi-user" [rowText]="nameOf" [rowLink]="actorLink"
              [trackBy]="refTrackBy">
              @if (canEdit()) {
                <a headerAction class="p-button p-component p-button-outlined p-button-secondary p-button-sm" [routerLink]="[]"
                   [queryParams]="{ edit: 'primary-actor' }" queryParamsHandling="merge" [state]="listState"
                   data-testid="use-case-change-primary-actor">
                  <i class="pi pi-pencil" aria-hidden="true"></i> Change primary actor
                </a>
              }
            </app-relationship-section>
            <ng-container [ngTemplateOutlet]="actorsSection" [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
          </div>
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <!-- Primary scenario selector (shows only Primary-type scenarios) -->
          <app-entity-selector-dialog
            [visible]="showPrimaryScenarioSelector"
            [projectName]="projectName"
            entityType="Scenario"
            [excludeIds]="primaryScenarioExcludeIds()"
            [includeTypes]="['Primary']"
            (selected)="selectPrimaryScenario($event)"
            (closed)="showPrimaryScenarioSelector = false" />

          <!-- Additional scenario selector (excludes Primary-type and already-added scenarios) -->
          <app-entity-selector-dialog
            [visible]="showScenarioSelector"
            [projectName]="projectName"
            entityType="Scenario"
            [excludeIds]="additionalScenarioIds()"
            [excludeTypes]="['Primary']"
            (selected)="addScenario($event)"
            (closed)="showScenarioSelector = false" />

          <!-- Entity selector dialogs -->
          <app-entity-selector-dialog
            [visible]="showGoalSelector"
            [projectName]="projectName"
            entityType="Goal"
            [excludeIds]="goalIds()"
            (selected)="addGoal($event)"
            (closed)="showGoalSelector = false" />

          <app-entity-selector-dialog
            [visible]="showStorySelector"
            [projectName]="projectName"
            entityType="Story"
            [excludeIds]="storyIds()"
            (selected)="addStory($event)"
            (closed)="showStorySelector = false" />

          <app-entity-selector-dialog
            [visible]="showActorSelector"
            [projectName]="projectName"
            entityType="Actor"
            [excludeIds]="actorIds()"
            (selected)="addActorToList($event)"
            (closed)="showActorSelector = false" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies, used by both the wizard steps and the edit view so the two cannot drift.
        Controls bind [formControl], not formControlName: these are projected into the wizard,
        where formControlName would look for a parent formGroup that is not there.

        Every association section guards on useCaseId: during create, step 1 has not committed
        yet on first render, and the selectors all key off the persisted use case.
      -->
      <ng-template #detailsFields>
        <app-field label="Name" controlId="name" [control]="detailsForm.controls.name"
                   [errorMessages]="nameErrors" [submitted]="submitted()">
          <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Use case name" data-testid="use-case-name" />
        </app-field>

        <!-- #325: required, with no clear button. usecases.primary_actor_id is NOT NULL, so the
             old clear (x) silently did nothing on save. -->
        <app-field label="Primary Actor" controlId="useCasePrimaryActorInput"
                   [control]="detailsForm.controls.primaryActorName"
                   [errorMessages]="primaryActorErrors" [submitted]="submitted()">
          <p-select appFieldControl inputId="useCasePrimaryActorInput"
                    data-testid="use-case-primary-actor"
                    [formControl]="detailsForm.controls.primaryActorName"
                    [options]="actorOptions()" optionLabel="label" optionValue="value"
                    placeholder="Select primary actor" styleClass="w-full" />
        </app-field>

        <app-field label="Description" controlId="text" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" rows="4" appAutoGrow
                    placeholder="Use case description" data-testid="use-case-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #scenariosSection let-heading="heading">
        <div class="section">
          <div class="section-header">
            @if (heading) {
              <h2 class="rq-section-title">Primary Scenario</h2>
            }
          </div>
          @if (useCaseId == null) {
            <p class="no-scenario-hint">Save the use case's details first to add scenarios.</p>
          } @else if (!useCase()?.scenarioId) {
            <p class="no-scenario-hint">No primary scenario yet.</p>
            @if (canEdit()) {
              <div class="primary-scenario-actions">
                <p-button label="Create New" icon="pi pi-plus" size="small"
                          data-testid="use-case-create-primary-scenario"
                          pTooltip="Create a primary scenario using the use case name"
                          (onClick)="createPrimaryScenario()" [loading]="saving()" />
                <p-button label="Select Existing" icon="pi pi-search" size="small"
                          severity="secondary" [outlined]="true"
                          pTooltip="Pick an existing Primary-type scenario"
                          (onClick)="showPrimaryScenarioSelector = true" />
              </div>
            }
          } @else {
            <div class="primary-scenario-card" data-testid="use-case-primary-scenario-card">
              <div class="primary-scenario-name" data-testid="use-case-primary-scenario-name">
                <a class="entity-link" data-testid="use-case-primary-scenario-link"
                   [routerLink]="['/projects', projectName, 'scenarios', useCase()!.scenarioKey ?? useCase()!.scenarioId!]">
                  {{ useCase()!.scenarioName ?? 'Primary Scenario' }}
                </a>
                <span class="step-count">({{ useCase()!.scenarioStepCount ?? 0 }} steps)</span>
                <p-button label="Open in Editor" icon="pi pi-arrow-right" size="small"
                          data-testid="use-case-open-primary-scenario"
                          severity="secondary" [outlined]="true"
                          (onClick)="navigateTo('scenarios', useCase()!.scenarioKey ?? useCase()!.scenarioId!)" />
              </div>
              @if (primaryScenario()?.steps?.length) {
                <p-table [value]="primaryScenario()!.steps!" styleClass="p-datatable-sm" [rowHover]="false">
                  <ng-template pTemplate="header">
                    <tr><th class="col-num">#</th><th>Step</th><th class="col-kind">Type</th></tr>
                  </ng-template>
                  <ng-template pTemplate="body" let-step let-i="rowIndex">
                    <tr>
                      <td>{{ i + 1 }}</td>
                      <td data-testid="use-case-step-name">{{ stepReadsAs(step) }}</td>
                      <td>{{ step.scenarioType }}</td>
                    </tr>
                  </ng-template>
                </p-table>
              } @else {
                <p class="no-scenario-hint">No steps yet — open in editor to add them.</p>
              }
            </div>
          }
        </div>

        @if (useCaseId != null) {
          <app-relationship-section #ucScenariosSection
            title="Additional Scenarios" [showHeading]="true" [headingLevel]="3"
            [items]="additionalScenarios()" [headers]="['Name', 'Type']"
            [canAdd]="canEdit()"
            addLabel="Add Scenario" addTestid="use-case-add-scenario"
            removeTestid="use-case-remove-scenario" rowTestid="use-case-scenario-row" testid="use-case-scenarios"
            emptyText="No additional scenarios."
            [removeAriaLabel]="scenarioRemoveAria" [trackBy]="refTrackBy"
            (add)="showScenarioSelector = true" (remove)="removeScenario($event)">
            <ng-template #row let-s>
              <td><a class="entity-link" data-testid="use-case-scenario-link"
                     [routerLink]="['/projects', projectName, 'scenarios', s.entityKey ?? s.id]">{{ s.displayName ?? s.name }}</a></td>
              <td>{{ s.scenarioType }}</td>
            </ng-template>
          </app-relationship-section>
        }
      </ng-template>

      <ng-template #goalsSection let-heading="heading" let-layout="layout">
        <app-relationship-section #ucGoalsSection
          title="Goals" [showHeading]="heading" [headingLevel]="layout ? 2 : 3" [layout]="layout ?? 'table'"
          rowIcon="pi pi-flag" [rowText]="nameOf" [rowLink]="goalLink" linkTestid="use-case-goal-link" [canRemove]="canEdit()"
          [items]="goals()" [headers]="['Name']"
          [canAdd]="canEdit() && useCaseId != null"
          [addLabel]="layout ? 'Add goal' : 'Add Goal'" addTestid="use-case-add-goal"
          removeTestid="use-case-remove-goal" rowTestid="use-case-goal-row" testid="use-case-goals"
          emptyText="No goals."
          [unsavedHint]="unsavedHint('goals')"
          [removeAriaLabel]="ucGoalRemoveAria" [trackBy]="refTrackBy"
          (add)="showGoalSelector = true" (remove)="removeGoal($event)">
          <ng-template #row let-goal>
            <td>
              <a class="entity-link" data-testid="use-case-goal-link"
                 [routerLink]="['/projects', projectName, 'goals', goal.entityKey ?? goal.id]">{{ goal.name }}</a>
            </td>
          </ng-template>
        </app-relationship-section>
      </ng-template>

      <ng-template #storiesSection let-heading="heading" let-layout="layout">
        <app-relationship-section #ucStoriesSection
          title="Stories" [showHeading]="heading" [headingLevel]="layout ? 2 : 3" [layout]="layout ?? 'table'"
          rowIcon="pi pi-book" [rowText]="nameOf" [rowLink]="storyLink" linkTestid="use-case-story-link" [canRemove]="canEdit()"
          [items]="stories()" [headers]="['Name', 'Type']"
          [canAdd]="canEdit() && useCaseId != null"
          [addLabel]="layout ? 'Add story' : 'Add Story'" addTestid="use-case-add-story"
          removeTestid="use-case-remove-story" rowTestid="use-case-story-row" testid="use-case-stories"
          emptyText="No stories."
          [unsavedHint]="unsavedHint('stories')"
          [removeAriaLabel]="ucStoryRemoveAria" [trackBy]="refTrackBy"
          (add)="showStorySelector = true" (remove)="removeStory($event)">
          <ng-template #row let-story>
            <td>
              <a class="entity-link" data-testid="use-case-story-link"
                 [routerLink]="['/projects', projectName, 'stories', story.entityKey ?? story.id]">{{ story.name }}</a>
            </td>
            <td>{{ story.storyType }}</td>
          </ng-template>
        </app-relationship-section>
      </ng-template>

      <ng-template #actorsSection let-heading="heading" let-layout="layout">
        <app-relationship-section #ucActorsSection
          [title]="layout ? 'Additional actors' : 'Additional Actors'" [showHeading]="heading" [headingLevel]="layout ? 2 : 3"
          [layout]="layout ?? 'table'" rowIcon="pi pi-user" [rowText]="nameOf" [rowLink]="actorLink"
          linkTestid="use-case-actor-link" [canRemove]="canEdit()"
          [items]="actors()" [headers]="['Name']"
          [canAdd]="canEdit() && useCaseId != null"
          [addLabel]="layout ? 'Add actor' : 'Add Actor'" addTestid="use-case-add-actor"
          removeTestid="use-case-remove-actor" rowTestid="use-case-actor-row" testid="use-case-actors"
          emptyText="No additional actors."
          [unsavedHint]="unsavedHint('actors')"
          [removeAriaLabel]="ucActorRemoveAria" [trackBy]="refTrackBy"
          (add)="showActorSelector = true" (remove)="removeActor($event)">
          <ng-template #row let-actor>
            <td>
              <a class="entity-link" data-testid="use-case-actor-link"
                 [routerLink]="['/projects', projectName, 'actors', actor.entityKey ?? actor.id]">{{ actor.name }}</a>
            </td>
          </ng-template>
        </app-relationship-section>
      </ng-template>
    </div>
  `,
  styles: [`
    .form-actions { margin-top: 1rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .section { margin-top: 1.5rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .section-header h3 { margin: 0; }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
    .no-scenario-hint { color: var(--p-text-muted-color); font-style: italic; margin: 0.5rem 0; }
    .primary-scenario-actions { display: flex; gap: 0.5rem; margin-top: 0.25rem; }
    .primary-scenario-card { display: flex; flex-direction: column; gap: 0.5rem; }
    .primary-scenario-name { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .step-count { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .back-link { margin-bottom: var(--rq-space-3); }
    .uc-summary { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3); }
    .uc-summary-form { margin-bottom: var(--rq-space-4); }
    .uc-actor { color: var(--p-text-secondary-color); }
    .uc-actor strong { margin-left: var(--rq-space-1); color: var(--p-text-color); }
    .uc-review { flex: 1; min-width: 12rem; --rq-review-status-gap: 0; }
    /* Under the actor, not squeezed beside it. */
    @media (max-width: 40rem) { .uc-review { flex-basis: 100%; } }
    .uc-text { white-space: pre-line; }
    .tab-sections { display: flex; flex-direction: column; gap: var(--rq-space-4); }
    .tab-sections app-relationship-section { margin-top: 0; }
  `]
})
export class UseCaseEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  isNew = signal(true);
  useCaseName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.useCaseName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  useCase = signal<UseCaseDto | null>(null);
  /** #583: the relationships that cite this use case, from the loaded use case. */
  readonly relationships = computed(() => this.useCase()?.relationships ?? []);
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
   * from the first frame, and the create path clears it as soon as it knows there is nothing to
   * load.
   */
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** #525: the use case read answered 404 (deleted, or never existed). */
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
  saving = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('UseCase'));
  canDelete = computed(() => this.permissionService.canDelete('UseCase'));
  goals = signal<GoalDto[]>([]);
  stories = signal<StoryDto[]>([]);
  actors = signal<ActorDto[]>([]);
  additionalScenarios = signal<ScenarioDto[]>([]);
  primaryScenario = signal<ScenarioDto | null>(null);

  /** The list to go back to, as it was when the use case was opened from it (#632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };
  protected readonly listState = carriedListState();
  /** #625: what Save & return in the scenario editor brought back, until it has been shown. */
  readonly saved = signal(takeScenarioSaved());
  private readonly reader = viewChild(UseCaseScenariosComponent);

  /**
   * #625: the form shows instead of the tabs while `edit` is in the URL, so Back leaves it. The value
   * says which field to start on. Someone who can't edit doesn't get it by its address.
   */
  private readonly editParam = signal<string | null>(null);
  readonly editing = computed(() => !this.isNew() && this.canEdit() && this.editParam() != null);
  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() || this.editing() ? [] : [
    { key: 'scenarios', label: 'Scenarios',
      count: (this.useCase()?.scenarioId != null ? 1 : 0) + this.additionalScenarios().length },
    { key: 'traceability', label: 'Traceability',
      count: this.goals().length + this.stories().length + this.relationships().length },
    { key: 'actors', label: 'Actors', count: this.primaryActor().length + this.actors().length },
  ]);
  private readonly allActors = signal<ActorDto[]>([]);
  /** The primary actor as a list of one; the use case has only the name. */
  readonly primaryActor = computed<{ id: number | null; name: string; entityKey?: string | null }[]>(() => {
    const name = this.useCase()?.primaryActorName;
    if (!name) return [];
    const actor = this.allActors().find(a => a.name === name);
    return [actor ? { id: actor.id, name, entityKey: actor.entityKey } : { id: null, name }];
  });

  /** Only the wizard's first step has nothing saved yet; without it a reader would see the hint too. */
  unsavedHint(what: string): string | undefined {
    return this.useCaseId == null ? `Save the use case's details first to add ${what}.` : undefined;
  }

  readonly nameOf = (x: { name: string }) => x.name;
  readonly goalLink = (x: { id: number | null; entityKey?: string | null }) => this.linkTo('Goal', x);
  readonly storyLink = (x: { id: number | null; entityKey?: string | null }) => this.linkTo('Story', x);
  readonly actorLink = (x: { id: number | null; entityKey?: string | null }) => this.linkTo('Actor', x);
  readonly relationshipLink = (x: RelationshipSummaryDto) => this.linkTo('ModelRelationship', x);
  readonly relationshipText = (x: RelationshipSummaryDto) => `${x.from.name} → ${x.to.name}`;
  readonly relationshipMeta = (x: RelationshipSummaryDto) => x.technology || 'Model relationship';
  private linkTo(type: string, x: { id: number | null; entityKey?: string | null }): string[] | null {
    return entityRoute(this.projectName, type, x.id, x.entityKey);
  }

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** The `edit` the form was last open with, until it is left. */
  private openedForm: string | null = null;
  private readonly editSync = effect(() => {
    const field = this.editing() && this.editorState() === 'ready' ? this.editParam() : null;
    untracked(() => {
      if (field) {
        this.openedForm = field;
        this.focusField(field === 'primary-actor' ? '#useCasePrimaryActorInput' : '#name');
      } else if (!this.isNew() && this.editParam() == null) {
        // The form was left and its changes discarded (the guard asked).
        if (this.hasUnsavedChanges()) this.resetForm();
        if (this.openedForm) {
          this.focusField(`[data-testid="${this.openedForm === 'primary-actor' ? 'use-case-change-primary-actor' : 'use-case-edit'}"]`);
          this.openedForm = null;
        }
      }
    });
  });

  private focusField(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }

  private resetForm(): void {
    const uc = this.useCase();
    if (uc) {
      this.useCaseName.set(uc.name);
      this.detailsForm.reset({ name: uc.name, primaryActorName: uc.primaryActorName ?? '', text: uc.text ?? '' });
    }
    this.submitted.set(false);
    this.updateAvailable.set(false);
    this.showError(null);
  }

  /** Leaves the form. With unsaved changes the guard asks first. */
  async stopEditing(): Promise<void> {
    await this.router.navigate([], {
      relativeTo: this.route, queryParams: { edit: null }, queryParamsHandling: 'merge', replaceUrl: true, state: this.listState,
    });
  }

  /** #468: a step of this use case's scenario reads with this use case's primary actor. */
  stepReadsAs(step: StepDto): string {
    return readsAs(step.name, step, this.useCase()?.primaryActorName);
  }
  actorOptions = signal<{label: string, value: string}[]>([]);

  // Derived id sets used as excludeIds for the entity selector dialogs
  goalIds = computed(() => this.goals().map(g => g.id).filter((id): id is number => id != null));
  storyIds = computed(() => this.stories().map(s => s.id).filter((id): id is number => id != null));
  actorIds = computed(() => this.actors().map(a => a.id).filter((id): id is number => id != null));
  // Exclude already-selected primary ID from the primary selector
  primaryScenarioExcludeIds = computed(() => {
    const id = this.useCase()?.scenarioId;
    return id != null ? [id] : [];
  });
  // Exclude primary ID + additional scenario IDs from the additional selector
  additionalScenarioIds = computed(() => [
    ...this.primaryScenarioExcludeIds(),
    ...this.additionalScenarios().map(s => s.id).filter((id): id is number => id != null)
  ]);

  showGoalSelector = false;
  showStorySelector = false;
  showActorSelector = false;
  showScenarioSelector = false;
  showPrimaryScenarioSelector = false;

  submitted = signal(false);

  /** Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form. Replaces the three `ngModel` fields and the `trackChanges()` +
   * `original*` comparison.
   */
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    primaryActorName: new FormControl('', { validators: [Validators.required], nonNullable: true }),
    text: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A use case needs a name.' };
  readonly primaryActorErrors = { required: 'A use case needs a primary actor.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  projectName = '';
  useCaseId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  protected version: number | null = null;
  private readonly destroyRef = inject(DestroyRef);
  private sseBound = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private useCaseService: UseCaseService,
    private actorService: ActorService,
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
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => this.editParam.set(params.get('edit')));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      this.listReturn = openedFromList(this.router, this.projectName, 'use-cases')
        ?? { commands: ['/projects', this.projectName, 'use-cases'], queryParams: {} };
      await this.permissionService.loadForProject(this.projectName);

      // Load all actors for the primary actor dropdown
      const actors = await this.actorService.listActors(this.projectName);
      this.allActors.set(actors);
      this.actorOptions.set(actors.map(a => ({ label: a.name, value: a.name })));

      const idParam = params.get('useCaseId') ?? '';
      if (idParam === 'new') {
        this.isNew.set(true);
        this.useCaseId = null;
        this.version = null;
        this.review.set(null);
        this.wizardStep = 'details';
        this.submitted.set(false);
        this.detailsForm.reset({ name: '', primaryActorName: '', text: '' });
        this.goals.set([]);
        this.stories.set([]);
        this.actors.set([]);
        this.additionalScenarios.set([]);
        this.primaryScenario.set(null);
        // Nothing to load, so resolve the gate (#185) - otherwise the create wizard sits behind
        // the skeleton forever and create becomes unreachable.
        this.loading.set(false);
        this.loadError.set(null);
      } else {
        this.isNew.set(false);
        this.pageRef = itemRef(idParam);
        if (this.pageRef == null) {
          this.loading.set(false);
          this.notFound.set(true);
          return;
        }
        this.useCaseId = typeof this.pageRef === 'number' ? this.pageRef : null;
        await this.loadUseCase();
      }
    });
  }

  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.detailsForm.markAsPristine();
    await this.loadUseCase(false);
    this.announcer.announce('Use case reloaded.');
  }


  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * use case (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  onIssueResolved(): void {
    const dirty = this.hasUnsavedChanges();
    void this.loadUseCase(false);
    if (dirty) {
      this.updateAvailable.set(true);
      this.announcer.announce('Resolving the issue changed this use case. Your unsaved changes are preserved.');
    }
  }
  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty;
  }

  /** Edit-mode Save: blocked on invalid, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.detailsForm.dirty && !this.saving();
  }

  ngOnDestroy(): void {
    if (this.useCaseId) {
      void this.eventStreamService.removeSubscription('UseCase', this.useCaseId);
    }
  }

  /**
   * Reads the use case and applies it in two parts: server state always, form state only when the
   * user has nothing unsaved.
   *
   * This editor had no guard of any kind, so every caller reset the form - including the SSE
   * subscription below, which meant a remote change discarded whatever the user was typing. The
   * initial load was worse still: `ngOnInit` awaits `loadForProject()` *and* `listActors()` before
   * this fetch is even issued, so the window between the form rendering and the reset landing is
   * the widest of any editor here (#185).
   *
   * The check sits after the await on purpose, so it catches edits made while the request was
   * still in flight. Applying it to every caller also means a 409 recovery keeps the edit the user
   * is retrying rather than throwing it away, matching #184.
   *
   * The five collections stay unconditional: they render their own tables, so a refresh after an
   * association still lands even with a rename sitting in the Name field - the stale-table trap
   * #184 found in `actor-editor`. `useCaseName` is the *persisted* name, so it moves only with the
   * form.
   */
  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadUseCase();
  }

  /**
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch and 409 recovery - where
   *                 blanking the form the user is looking at would be worse than a stale moment,
   *                 and where a failure belongs in the inline message rather than in place of the
   *                 form. Mirrors `scenario-editor`.
   */
  private async loadUseCase(skeleton = true): Promise<void> {
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const uc = await this.useCaseService.getUseCase(this.projectName, this.useCaseId ?? this.pageRef!);
      this.useCaseId = uc.id;
      // Always take the version. The entity moved on, and holding the stale one guarantees a
      // 409 on the user's next save.
      this.useCase.set(uc);
      this.version = uc.version;
      this.takeReview(uc);
      if (!this.hasUnsavedChanges()) {
        this.useCaseName.set(uc.name);
        this.detailsForm.reset({
          name: uc.name,
          primaryActorName: uc.primaryActorName ?? '',
          text: uc.text ?? '',
        });
      }
      this.goals.set(uc.goals ?? []);
      this.stories.set(uc.stories ?? []);
      this.actors.set(uc.actors ?? []);
      this.additionalScenarios.set(uc.additionalScenarios ?? []);
      await this.readPrimaryScenario(uc);
    } catch (e) {
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load use case.');
      } else {
        this.showError('Failed to load use case.');
      }
    } finally {
      if (skeleton) {
        this.loading.set(false);
      }
    }
    if (this.useCaseId && !this.sseBound) {
      void this.eventStreamService.addSubscription('UseCase', this.useCaseId);
      this.sseBound = true;
      this.eventStreamService.events$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(envelope => {
        if (envelope.targetType !== 'UseCase' || envelope.targetId !== this.useCaseId) return;
        if (envelope.eventType === 'TargetDeleted') {
          this.announcer.announce('This use case was deleted in another session.');
          return;
        }
        const dirty = this.hasUnsavedChanges();
        void this.loadUseCase(false);
        if (dirty) {
          this.updateAvailable.set(true);
          this.announcer.announce('This use case was changed elsewhere. Your unsaved changes are preserved.');
        } else {
          this.announcer.announceThrottled('UseCase:' + this.useCaseId, 'This use case was updated.');
        }
      });
    }
  }

  /**
   * Runs the commit for the wizard's current step. Only Details talks to the API; the other
   * three steps' associations commit through their selectors as the user works, and each one
   * refreshes the held version via refreshCollections().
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

  /** Done on the last step: the use case is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.useCaseId != null) {
      this.router.navigate(['/projects', this.projectName, 'use-cases', this.entityKey() ?? this.useCaseId]);
    } else {
      this.onBack();
    }
  }

  /**
   * Issues `EditUseCase` and, on success, adopts the id and version from the response.
   *
   * Deliberately does not navigate on create - the old path routed to the saved use case
   * immediately, which is what made all five association sections unreachable until a second
   * visit. The wizard captures the id and advances instead.
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const { name, primaryActorName, text } = this.detailsForm.getRawValue();
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        name,
        // '' clears; null would leave the text as it is (#316).
        text,
        // Required on a use case; the server refuses '' and reads null as "leave it" (#325).
        primaryActorName,
      };
      if (this.useCaseId != null) input['useCaseId'] = this.useCaseId;
      if (this.version != null) input['version'] = this.version;

      const result = await this.commandService.execute('EditUseCase', input);
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      const wasCreate = this.useCaseId == null;
      if (wasCreate) {
        this.projectService.notifyTreeChanged();
      }

      const saved = result.entity as UseCaseDto | null;
      if (saved) {
        this.useCaseId = saved.id;
        this.version = saved.version;
        this.takeReview(saved);
        this.useCaseName.set(saved.name);
      }
      this.detailsForm.markAsPristine();
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Use case saved.' });

      if (wasCreate && this.useCaseId != null) {
        await this.loadUseCase(false);
      }
      return result;
    } catch {
      return {
        success: false,
        entityType: 'UseCase',
        entity: null,
        error: 'An unexpected error occurred.',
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
    if (!isStaleVersion(result) || this.useCaseId == null) {
      return false;
    }
    await this.loadUseCase(false);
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
      // The page reads from the saved use case: its actor, its text, how its steps read.
      await this.loadUseCase(false);
      this.updateAvailable.set(false);
      await this.stopEditing();
      return;
    }
    if (await this.recoverFromStaleVersion(result)) {
      this.showError(STALE_VERSION_MESSAGE);
      return;
    }
    this.showError(result.error ?? 'Save failed.');
    this.retryable.set(isNetworkError(result));
  }

  /** The wizard's own list of the primary scenario's steps; a saved use case's tab reads its scenarios itself. */
  private async readPrimaryScenario(uc: UseCaseDto): Promise<void> {
    this.primaryScenario.set(this.isNew() && uc.scenarioId
      ? await this.scenarioService.getScenario(this.projectName, uc.scenarioId) : null);
  }

  private async refreshCollections(): Promise<void> {
    try {
      const uc = await this.useCaseService.getUseCase(this.projectName, this.useCaseId!);
      // Take the version. Every association command here merges the use case and bumps its
      // @Version, and none of them returns an entity (they register no result extractor), so
      // this refetch is the only place the new value can come from. It was refetching
      // everything EXCEPT this, which made the bug invisible: the refresh looked complete.
      // Without it, adding a goal and then saving the name 409s. See #178/#180.
      this.version = uc.version;
      this.takeReview(uc);
      this.useCase.set(uc);
      this.goals.set(uc.goals ?? []);
      this.stories.set(uc.stories ?? []);
      this.actors.set(uc.actors ?? []);
      this.additionalScenarios.set(uc.additionalScenarios ?? []);
      await this.readPrimaryScenario(uc);
    } catch {
      this.showError('Failed to refresh.');
    }
  }

  /**
   * Apply the merged use case an association command returns (#180). Every goal/story/actor
   * association here merges the use case and returns it — version, goals, stories, actors and
   * additional scenarios — as `result.entity`, so we consume that instead of refetching.
   * Associations never change the primary scenario, so unlike `refreshCollections()` this issues no
   * scenario GET either. (The scenario commands keep `refreshCollections()` precisely because they
   * do change the primary scenario.)
   *
   * Guarded on `version`: concurrent associations can resolve out of order, and since every merge
   * increments `@Version`, a response older than what we hold would restore stale lists, so we
   * ignore it. A skipped version self-corrects through the next-save 409 recovery.
   */
  private applyAssociationResult(entity: UseCaseDto | null): void {
    if (!entity) {
      return;
    }
    if (this.version != null && entity.version <= this.version) {
      return;
    }
    this.version = entity.version;
    this.takeReview(entity);
    this.useCase.set(entity);
    this.goals.set(entity.goals ?? []);
    this.stories.set(entity.stories ?? []);
    this.actors.set(entity.actors ?? []);
    this.additionalScenarios.set(entity.additionalScenarios ?? []);
  }

  @ViewChild('ucScenariosSection') ucScenariosSection?: RelationshipSectionComponent<ScenarioDto>;
  @ViewChild('ucGoalsSection') ucGoalsSection?: RelationshipSectionComponent<GoalDto>;
  @ViewChild('ucStoriesSection') ucStoriesSection?: RelationshipSectionComponent<StoryDto>;
  @ViewChild('ucActorsSection') ucActorsSection?: RelationshipSectionComponent<ActorDto>;
  /** Accessible names + row identity for the relationship lists. */
  scenarioRemoveAria = (x: { name: string }) => 'Remove scenario ' + x.name;
  ucGoalRemoveAria = (x: { name: string }) => 'Remove goal ' + x.name;
  ucStoryRemoveAria = (x: { name: string }) => 'Remove story ' + x.name;
  ucActorRemoveAria = (x: { name: string }) => 'Remove actor ' + x.name;
  refTrackBy = (x: { id: number | null }) => x.id;

  async addGoal(ref: EntityReferenceDto): Promise<void> {
    this.showGoalSelector = false;
    const result = await this.commandService.execute('AddGoalToGoalContainer', {
      projectName: this.projectName, goalContainerId: this.useCaseId, goalId: ref.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucGoalsSection?.announceAdded(ref.name);
    } else this.showError(result.error ?? 'Failed to add goal.');
  }

  async removeGoal(goal: GoalDto): Promise<void> {
    const result = await this.commandService.execute('RemoveGoalFromGoalContainer', {
      projectName: this.projectName, goalContainerId: this.useCaseId, goalId: goal.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucGoalsSection?.announceRemoved(goal.name);
    } else this.showError(result.error ?? 'Failed to remove goal.');
  }

  async addStory(ref: EntityReferenceDto): Promise<void> {
    this.showStorySelector = false;
    const result = await this.commandService.execute('AddStoryToStoryContainer', {
      projectName: this.projectName, storyContainerId: this.useCaseId, storyId: ref.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucStoriesSection?.announceAdded(ref.name);
    } else this.showError(result.error ?? 'Failed to add story.');
  }

  async removeStory(story: StoryDto): Promise<void> {
    const result = await this.commandService.execute('RemoveStoryFromStoryContainer', {
      projectName: this.projectName, storyContainerId: this.useCaseId, storyId: story.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucStoriesSection?.announceRemoved(story.name);
    } else this.showError(result.error ?? 'Failed to remove story.');
  }

  async addActorToList(ref: EntityReferenceDto): Promise<void> {
    this.showActorSelector = false;
    const result = await this.commandService.execute('AddActorToActorContainer', {
      projectName: this.projectName, actorContainerId: this.useCaseId, actorId: ref.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucActorsSection?.announceAdded(ref.name);
    } else this.showError(result.error ?? 'Failed to add actor.');
  }

  async removeActor(actor: ActorDto): Promise<void> {
    const result = await this.commandService.execute('RemoveActorFromActorContainer', {
      projectName: this.projectName, actorContainerId: this.useCaseId, actorId: actor.id,
      containerType: 'UseCase'
    });
    if (result.success) {
      this.applyAssociationResult(result.entity as UseCaseDto | null);
      this.ucActorsSection?.announceRemoved(actor.name);
    } else this.showError(result.error ?? 'Failed to remove actor.');
  }

  /** Save the use case — the backend auto-creates a primary scenario with the use case name. */
  async createPrimaryScenario(): Promise<void> {
    this.saving.set(true);
    this.showError(null);
    try {
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        name: this.detailsForm.controls.name.value,
        // '' clears; null would leave the text as it is (#316).
        text: this.detailsForm.controls.text.value,
        // Not a details save: an empty control means "leave the actor as it is" (#325).
        primaryActorName: this.detailsForm.controls.primaryActorName.value || null,
        useCaseId: this.useCaseId,
        version: this.version
      };
      const result = await this.commandService.execute('EditUseCase', input);
      if (result.success) {
        const saved = result.entity as UseCaseDto;
        await this.refreshCollections();
        if (saved.scenarioId) {
          this.router.navigate(['/projects', this.projectName, 'scenarios', saved.scenarioKey ?? saved.scenarioId], this.isNew() ? {} : {
            queryParams: useCaseReturnParams({ useCase: this.entityKey() ?? this.useCaseId!, view: 'steps', step: null }),
            state: this.listState,
          });
        }
      } else {
        this.showError(result.error ?? 'Failed to create primary scenario.');
      }
    } catch {
      this.showError('An unexpected error occurred.');
    } finally {
      this.saving.set(false);
    }
  }

  async selectPrimaryScenario(ref: EntityReferenceDto): Promise<void> {
    this.showPrimaryScenarioSelector = false;
    const result = await this.commandService.execute('SetPrimaryScenarioOnUseCase', {
      projectName: this.projectName,
      useCaseId: this.useCaseId,
      scenarioId: ref.id
    });
    if (result.success) {
      await this.refreshCollections();
      this.reader()?.announceAdded(ref.name);
    } else this.showError(result.error ?? 'Failed to set primary scenario.');
  }

  async addScenario(ref: EntityReferenceDto): Promise<void> {
    this.showScenarioSelector = false;
    const result = await this.commandService.execute('AddScenarioToUseCase', {
      projectName: this.projectName,
      useCaseId: this.useCaseId,
      scenarioId: ref.id
    });
    if (result.success) {
      await this.refreshCollections();
      this.ucScenariosSection?.announceAdded(ref.name);
      this.reader()?.announceAdded(ref.name);
    } else this.showError(result.error ?? 'Failed to add scenario.');
  }

  async removeScenario(scenario: { id: number; name: string }): Promise<void> {
    const result = await this.commandService.execute('RemoveScenarioFromUseCase', {
      projectName: this.projectName,
      useCaseId: this.useCaseId,
      scenarioId: scenario.id
    });
    if (result.success) {
      await this.refreshCollections();
      this.ucScenariosSection?.announceRemoved(scenario.name);
      this.reader()?.announceRemoved(scenario.name);
    } else this.showError(result.error ?? 'Failed to remove scenario.');
  }

  navigateTo(type: string, ref: ItemRef): void {
    this.router.navigate(['/projects', this.projectName, type, ref]);
  }

  onCopy(): void {
    this.confirmationService.confirm({
      message: 'Create a copy of this use case?',
      accept: async () => {
        const result = await this.commandService.execute('CopyUseCase', {
          projectName: this.projectName, useCaseId: this.useCaseId
        });
        if (result.success && result.entity) {
          this.projectService.notifyTreeChanged();
          const copy = result.entity as UseCaseDto;
          this.router.navigate(['/projects', this.projectName, 'use-cases', copy.entityKey ?? copy.id]);
        } else {
          this.showError(result.error ?? 'Copy failed.');
        }
      }
    });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this use case?',
      accept: async () => {
        const result = await this.commandService.execute('DeleteUseCase', {
          projectName: this.projectName, useCaseId: this.useCaseId, version: this.version
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          returnToList(this.router, this.projectName, 'use-cases');
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  onBack(): void {
    this.location.back();
  }
}
