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
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnDestroy, OnInit,
  signal, untracked, viewChild, ViewChild, effect,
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
import { CommandResult } from '../../models/command';
import { StoryDto } from '../../models/story';
import { ActorDto } from '../../models/actor';
import { EntityReferenceDto } from '../../models/entity-reference';
import { StoryService } from '../../core/story.service';
import { ActorService } from '../../core/actor.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { StreamEventEnvelope } from '../../models/stream';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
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
import { ENTITY_ICONS, ItemRef, entityRoute, itemRef } from '../../shared/entity-routes';
import { AppTagComponent } from '../../shared/app-tag';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This story was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This story was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This story was changed elsewhere. Your unsaved changes are preserved.';

/** What the form edits, from a story or from the form itself. */
interface StoryDetails { name: string; storyType: string; primaryActorName: string | null; text: string | null }

function sameDetails(a: StoryDetails | null, b: StoryDetails | null): boolean {
  return a?.name === b?.name && a?.storyType === b?.storyType && (a?.text ?? '') === (b?.text ?? '')
    && (a?.primaryActorName ?? '') === (b?.primaryActorName ?? '');
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-story-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, ReviewStatusComponent,
            TermsUsedComponent, AiReviewButtonComponent, AppTagComponent, RouterLink, ReactiveFormsModule, NgTemplateOutlet,
            ButtonModule, InputText, TextareaModule, SelectModule,
            ConfirmDialogModule, EntitySelectorDialogComponent,
            RelationshipSectionComponent,
            AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="story-editor" data-testid="story-editor">
      <app-entity-editor #shell [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New Story' : storyName()" entityLabel="Story"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'stories']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="story-editor-error"
                         [updateAvailable]="updateAvailable()" updateTestid="story-update-banner"
                         [projectName]="projectName" entityType="Story" [entityId]="storyId" testid="story-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="keepDraft()" (issueResolved)="onIssueResolved()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="story-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Stories
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (!isNew()) {
            @if (canEdit()) {
              <p-button label="Copy" icon="pi pi-copy" severity="secondary"
                        data-testid="story-copy"
                        [outlined]="true" (onClick)="onCopy()" />
            }
            @if (canDelete()) {
              <p-button label="Delete" icon="pi pi-trash" severity="danger"
                        data-testid="story-delete"
                        [outlined]="true" (onClick)="onDelete()" />
            }
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              <!-- While the form shows, the actor is in it, and may have been changed there. -->
              @if (story()?.primaryActorName && !(canEdit() && shell.activeTab() === 'story')) {
                <span class="rq-item-fact" data-testid="story-header-actor">Primary actor <strong>{{ story()!.primaryActorName }}</strong></span>
              }
              @if (story()?.storyType; as type) {
                <app-tag tone="neutral" variant="pill" [label]="type" data-testid="story-header-type" />
              }
              <app-review-status class="rq-item-review" [projectName]="projectName" entityType="Story"
                                 [entityId]="storyId" [version]="version" [review]="review()"
                                 (changed)="onReviewChanged($event)" />
            </div>
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard so Goals and Additional Actors are reachable before
              the first save. Step 1 commits EditStory on Continue, which is what gives the
              later steps the persisted storyId their association commands need.
            -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New story steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="story-wizard"
            >
              <app-wizard-step key="details" label="Details" helper="Name, type and text"
                               [form]="detailsForm">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="goals" label="Goals" helper="Goals this story serves"
                               [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="goalsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="actors" label="Additional Actors"
                               helper="Actors beyond the primary" [optional]="true">
                <ng-template>
                  <ng-container [ngTemplateOutlet]="actorsSection"
                                [ngTemplateOutletContext]="{ heading: false }" />
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          }
        </ng-template>

        <!-- #626: the saved story. Someone who can edit it lands on the form, and anyone else on the prose. -->
        <ng-template rqEditorTab="story" rqEditorTabFor="read">
          <div class="rq-panel story-reader" data-testid="story-reader">
            @for (paragraph of paragraphs(); track $index) {
              <p>{{ paragraph }}</p>
            } @empty {
              <p class="story-empty" data-testid="story-reader-empty">This story has no text yet.</p>
            }
            <app-terms-used [projectName]="projectName" [name]="story()?.name" [text]="story()?.text" />
          </div>
        </ng-template>
        <ng-template rqEditorTab="story" rqEditorTabFor="edit">
          <section class="rq-panel rq-form-panel story-form" aria-labelledby="storyFormTitle" data-testid="story-edit-form">
            <div class="rq-form-head">
              <h2 id="storyFormTitle" class="rq-subheading">Edit story</h2>
              <div class="form-actions">
                <!-- #387: beside Save; disabled while there are unsaved changes. -->
                <app-ai-review-button entityType="Story" [entityId]="storyId"
                                      [dirty]="hasUnsavedChanges()" />
                <p-button label="Save story" icon="pi pi-check" data-testid="story-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              </div>
            </div>
            <div class="story-form-body">
              <ng-container [ngTemplateOutlet]="detailsFields" [ngTemplateOutletContext]="{ stacked: true }" />
            </div>
          </section>
        </ng-template>
        <ng-template rqEditorTab="traceability">
          <div class="rq-item-sections">
            <ng-container [ngTemplateOutlet]="goalsSection"
                          [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
            <app-relationship-section #storyReferencedBySection
              title="Used in use cases" layout="rows" [items]="useCases()"
              [canAdd]="canEdit() && storyId != null" [canRemove]="canEdit()"
              addLabel="Add to use case" addTestid="story-add-referrer"
              removeTestid="story-remove-referrer" rowTestid="story-referrer-row" testid="story-referenced-by"
              emptyText="No use case uses this story yet."
              linkTestid="story-referrer-link" [rowIcon]="icons['UseCase']" [rowText]="nameOf" [rowLink]="linkOf"
              [removeAriaLabel]="referrerRemoveAria" [trackBy]="refTrackBy"
              (add)="showReferrerSelector = true" (remove)="onRemoveReferrer($event)" />
            <!--
              #578: the scenarios that realize the story are its acceptance criteria, in order. The
              requirements (EARS) report reads each one's steps as WHEN / THE SYSTEM SHALL.
            -->
            <app-relationship-section #storyScenariosSection
              title="Linked scenarios" layout="rows" [items]="story()?.scenarios ?? []"
              description="The scenarios that realize this story, in order. Reports use them as its acceptance criteria."
              [canAdd]="canEdit() && storyId != null" [canRemove]="canEdit()"
              addLabel="Add scenario" addTestid="story-add-scenario"
              removeTestid="story-remove-scenario" rowTestid="story-scenario-row" testid="story-scenarios"
              emptyText="No scenarios linked yet."
              linkTestid="story-scenario-link" [rowIcon]="icons['Scenario']" [rowText]="nameOf" [rowLink]="linkOf"
              [removeAriaLabel]="scenarioRemoveAria" [trackBy]="refTrackBy"
              (add)="showScenarioSelector = true" (remove)="onRemoveScenario($event)">
              @if (canEdit() && storyId != null) {
                <p-button headerAction label="Create scenario" icon="pi pi-plus" size="small" severity="secondary"
                          [outlined]="true" data-testid="story-create-scenario" (onClick)="onCreateScenario()" />
              }
            </app-relationship-section>
          </div>
        </ng-template>
        <ng-template rqEditorTab="actors">
          <div class="rq-item-sections">
            <app-relationship-section title="Primary actor" layout="rows" [items]="primaryActor()" [canRemove]="false"
              emptyText="No primary actor assigned." testid="story-primary-actor-section" rowTestid="story-primary-actor-row"
              linkTestid="story-primary-actor-link" [rowIcon]="icons['Actor']" [rowText]="nameOf" [rowLink]="linkOf"
              [trackBy]="refTrackBy">
              @if (canEdit()) {
                <p-button headerAction label="Change primary actor" icon="pi pi-pencil" size="small" severity="secondary"
                          [outlined]="true" data-testid="story-change-primary-actor" (onClick)="changePrimaryActor()" />
              }
            </app-relationship-section>
            <ng-container [ngTemplateOutlet]="actorsSection"
                          [ngTemplateOutletContext]="{ heading: true, layout: 'rows' }" />
          </div>
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            [visible]="showGoalSelector"
            [projectName]="projectName"
            entityType="Goal"
            [excludeIds]="existingGoalIds()"
            (selected)="onGoalSelected($event)"
            (closed)="showGoalSelector = false" />

          <app-entity-selector-dialog
            [visible]="showActorSelector"
            [projectName]="projectName"
            entityType="Actor"
            [excludeIds]="existingActorIds()"
            (selected)="onActorSelected($event)"
            (closed)="showActorSelector = false" />

          <app-entity-selector-dialog
            [visible]="showScenarioSelector"
            [projectName]="projectName"
            entityType="Scenario"
            title="Add a Scenario"
            [excludeIds]="existingScenarioIds()"
            (selected)="onScenarioSelected($event)"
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

      <!--
        Shared bodies, used by both the wizard and the tabs so the two modes cannot drift
        apart: the wizard shows the fields beside their labels and the links as tables, and the
        saved story's page the fields under them (stacked) and the links as rows. Controls bind
        with [formControl], not formControlName: these templates are projected into the wizard,
        where formControlName would look for a parent formGroup that is not there.

        The two p-selects pass controlId matching their own inputId, so app-field's
        <label for> targets the input Optimus UI renders inside its wrapper rather than
        depending on DOM-probe timing.
      -->
      <ng-template #detailsFields let-stacked="stacked">
        <div [class.story-fields]="stacked">
          <app-field label="Name" [helper]="stacked ? '' : 'What the story is called.'" [stacked]="!!stacked" [divider]="!stacked"
                     [control]="detailsForm.controls.name"
                     [errorMessages]="nameErrors"
                     [submitted]="submitted()">
            <input appFieldControl pInputText [formControl]="detailsForm.controls.name"
                   [attr.maxlength]="nameMaxLength"
                   placeholder="Story name" data-testid="story-name" />
          </app-field>

          <app-field label="Type" controlId="storyTypeInput" [stacked]="!!stacked" [divider]="!stacked"
                     [control]="detailsForm.controls.storyType"
                     [submitted]="submitted()">
            <p-select appFieldControl inputId="storyTypeInput" data-testid="story-type"
                      [formControl]="detailsForm.controls.storyType"
                      [options]="storyTypeOptions"
                      optionLabel="label" optionValue="value" [styleClass]="stacked ? 'w-full' : ''" />
          </app-field>

          <app-field label="Primary actor" controlId="storyPrimaryActorInput" [stacked]="!!stacked" [divider]="!stacked"
                     [helper]="stacked ? '' : 'The actor this story is told from.'"
                     [control]="detailsForm.controls.primaryActorName"
                     [submitted]="submitted()">
            <p-select appFieldControl inputId="storyPrimaryActorInput"
                      data-testid="story-primary-actor"
                      [formControl]="detailsForm.controls.primaryActorName"
                      [options]="actorOptions()"
                      optionLabel="label"
                      optionValue="value"
                      [showClear]="true"
                      [pt]="{ clearIcon: { 'data-testid': 'story-primary-actor-clear' } }"
                      placeholder="Select primary actor"
                      styleClass="w-full" />
          </app-field>
        </div>

        <app-field label="Story text" [stacked]="!!stacked" [control]="detailsForm.controls.text" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea class="story-text" [formControl]="detailsForm.controls.text"
                    [rows]="stacked ? 10 : 4" appAutoGrow
                    placeholder="Story text" data-testid="story-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #goalsSection let-heading="heading" let-layout="layout">
        <app-relationship-section #storyGoalsSection
          title="Goals served" [showHeading]="heading" [layout]="layout ?? 'table'"
          [items]="story()?.goals ?? []" [headers]="['Name']"
          [canAdd]="canEdit() && storyId != null" [canRemove]="canEdit()"
          addLabel="Add goal" addTestid="story-add-goal"
          removeTestid="story-remove-goal" rowTestid="story-goal-row" testid="story-goals"
          emptyText="No goals linked yet."
          [unsavedHint]="unsavedHint('goals')"
          linkTestid="story-goal-link" [rowIcon]="icons['Goal']" [rowText]="nameOf" [rowLink]="linkOf"
          [removeAriaLabel]="goalRemoveAria" [trackBy]="refTrackBy"
          (add)="showGoalSelector = true" (remove)="onRemoveGoal($event)">
          <ng-template #row let-g>
            <td><a class="entity-link" data-testid="story-goal-link" [routerLink]="linkOf(g)">{{ g.name }}</a></td>
          </ng-template>
        </app-relationship-section>
      </ng-template>

      <ng-template #actorsSection let-heading="heading" let-layout="layout">
        <app-relationship-section #storyActorsSection
          title="Additional actors" [showHeading]="heading" [layout]="layout ?? 'table'"
          [items]="story()?.actors ?? []" [headers]="['Name']"
          [canAdd]="canEdit() && storyId != null" [canRemove]="canEdit()"
          addLabel="Add actor" addTestid="story-add-actor"
          removeTestid="story-remove-additional-actor" rowTestid="story-additional-actor-row" testid="story-additional-actors"
          emptyText="No additional actors assigned."
          [unsavedHint]="unsavedHint('actors')"
          linkTestid="story-additional-actor-link" [rowIcon]="icons['Actor']" [rowText]="nameOf" [rowLink]="linkOf"
          [removeAriaLabel]="actorRemoveAria" [trackBy]="refTrackBy"
          (add)="showActorSelector = true" (remove)="onRemoveActor($event)">
          <ng-template #row let-a>
            <td><a class="entity-link" data-testid="story-additional-actor-link" [routerLink]="linkOf(a)">{{ a.name }}</a></td>
          </ng-template>
        </app-relationship-section>
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
    .form-actions { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .story-reader { padding: var(--rq-space-6); }
    /* Plain text: the paragraphs are the story's own, and so are the line breaks in them. */
    .story-reader p {
      max-width: 52em; margin: 0 0 1em; font-size: 1.0625rem; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .story-reader p:last-of-type { margin-bottom: 0; }
    .story-reader app-terms-used:not(:empty) { margin-top: var(--rq-space-4); }
    .story-reader .story-empty { color: var(--p-text-muted-color); }
    .story-form-body { container-type: inline-size; padding: var(--rq-space-2) var(--rq-space-4) var(--rq-space-4); }
    .story-fields { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 0 var(--rq-space-4); }
    .story-fields input { width: 100%; }
    @container (max-width: 40rem) { .story-fields { grid-template-columns: 1fr; } }
    .story-form .story-text { line-height: 1.6; }
  `]
})
export class StoryEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  isNew = signal(true);
  storyName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.storyName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  story = signal<StoryDto | null>(null);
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
  /** #525: the story read answered 404 (deleted, or never existed). */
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
  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'story', label: 'Story' },
    { key: 'traceability', label: 'Traceability',
      count: ((this.story()?.goals?.length ?? 0) + this.useCases().length + (this.story()?.scenarios?.length ?? 0)) || null },
    { key: 'actors', label: 'Actors' },
  ]);
  /** The list to go back to, as it was when the story was opened from it (#632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };

  /**
   * #626: the story's paragraphs, for the page to read. A blank line ends one; what is left, line
   * breaks and indents included, shows as it was written.
   */
  readonly paragraphs = computed(() =>
    (this.story()?.text ?? '').split(/\r?\n(?:[ \t]*\r?\n)+/).filter(paragraph => paragraph.trim()));
  /** The use cases that use the story. Its project refers to it too, which the breadcrumb already says. */
  readonly useCases = computed(() => (this.story()?.referencedBy ?? []).filter(r => r.entityType === 'UseCase'));
  private readonly allActors = signal<ActorDto[]>([]);
  /** The primary actor as a list of one; the story has only the name. */
  readonly primaryActor = computed<EntityReferenceDto[]>(() => {
    const name = this.story()?.primaryActorName;
    if (!name) return [];
    const actor = this.allActors().find(a => a.name === name);
    return [{ entityType: 'Actor', id: actor?.id ?? null, name, entityKey: actor?.entityKey }];
  });

  readonly icons = ENTITY_ICONS;
  readonly nameOf = (x: EntityReferenceDto) => x.name;
  readonly linkOf = (x: EntityReferenceDto) => entityRoute(this.projectName, x.entityType, x.id, x.entityKey);

  /** Only the wizard's first step has nothing saved yet; without it a reader would see the hint too. */
  unsavedHint(what: string): string | undefined {
    return this.storyId == null ? `Save the story's details first to add ${what}.` : undefined;
  }

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly shell = viewChild(EntityEditorComponent);
  /** Set while Change primary actor is on its way to the form. */
  private readonly toPrimaryActor = signal(false);
  private readonly primaryActorFocus = effect(() => {
    if (!this.toPrimaryActor() || this.shell()?.activeTab() !== 'story') return;
    untracked(() => this.toPrimaryActor.set(false));
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#storyPrimaryActorInput')?.focus(),
      { injector: this.injector });
  });

  /** The primary actor is a field of the story, so it is changed in the form, on the Story tab. */
  changePrimaryActor(): void {
    this.toPrimaryActor.set(true);
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { tab: null }, queryParamsHandling: 'merge', state: carriedListState(),
    });
  }

  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  saving = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Story'));
  canDelete = computed(() => this.permissionService.canDelete('Story'));
  /** True once a save/commit has been attempted, so untouched invalid fields explain themselves. */
  submitted = signal(false);

  actorOptions = signal<{label: string, value: string}[]>([]);

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form. Replaces the previous `name` / `text` / `storyType` /
   * `primaryActorName` ngModel fields and the hand-rolled `trackChanges()` +
   * `original*` comparison, which the form's own dirty state now covers.
   */
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    storyType: new FormControl('Success', { validators: [Validators.required], nonNullable: true }),
    primaryActorName: new FormControl('', { nonNullable: true }),
    text: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A story needs a name.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  showGoalSelector = false;
  showScenarioSelector = false;
  showActorSelector = false;
  showReferrerSelector = false;
  storyTypeOptions = [
    { label: 'Success', value: 'Success' },
    { label: 'Exception', value: 'Exception' }
  ];

  projectName = '';
  storyId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  protected version: number | null = null;
  /** #626: the story the form's unsaved changes were made to. */
  private draftOf: StoryDto | null = null;
  /** #626: goes up with each address, so an answer for the story before this one is dropped. */
  private visit = 0;
  private readonly destroyRef = inject(DestroyRef);
  /** The story whose live updates are on. */
  private followedId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private storyService: StoryService,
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
      this.listReturn = openedFromList(this.router, this.projectName, 'stories')
        ?? { commands: ['/projects', this.projectName, 'stories'], queryParams: {} };
      const idParam = params.get('storyId') ?? '';
      const isNew = idParam === 'new';

      // Another story can open in the same page (a copy, Back). The guard has asked about the changes
      // to the last one. Nothing of it may end up in this one: not those changes, its errors, or
      // anything typed before this one is here. All of it before the awaits in open().
      this.detailsForm.markAsPristine();
      this.updateAvailable.set(false);
      this.showError(null);
      this.submitted.set(false);
      this.saving.set(false);
      this.notFound.set(false);
      this.loadError.set(null);
      this.isNew.set(isNew);
      this.pageRef = isNew ? null : itemRef(idParam);
      this.storyId = typeof this.pageRef === 'number' ? this.pageRef : null;
      this.version = null;
      this.draftOf = null;

      // The wizard has nothing to load, so it shows at once (#185), and what is typed while the
      // actors load is kept.
      this.loading.set(!isNew);
      if (isNew) {
        this.story.set(null);
        this.review.set(null);
        this.wizardStep = 'details';
        this.detailsForm.reset({ name: '', storyType: 'Success', primaryActorName: '', text: '' });
      }
      void this.open();
    });
  }

  /** Loads what the page needs, then the story, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    try {
      await this.permissionService.loadForProject(this.projectName);
      const actors = await this.actorService.listActors(this.projectName);
      if (visit !== this.visit) return;
      this.allActors.set(actors);
      this.actorOptions.set(actors.map(a => ({ label: a.name, value: a.name })));
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load story.');
      this.loading.set(false);
      return;
    }
    if (this.isNew()) return;
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    await this.loadStory();
  }

  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.detailsForm.markAsPristine();
    // Typing on before it arrives makes new unsaved changes, and the banner comes back for them.
    if (await this.loadStory(false) && !this.hasUnsavedChanges()) {
      this.announcer.announce('Story reloaded.');
    }
  }


  /**
   * #486: an issue was resolved in the annotations section; its position may have changed this
   * story (a rewrite, a merge, a spelling fix). Reload it as for a change from another session,
   * keeping unsaved edits.
   */
  async onIssueResolved(): Promise<void> {
    await this.loadStory(false, 'Resolving the issue changed this story. Your unsaved changes are preserved.');
  }

  /**
   * #626: says so when the saved story's own fields are no longer what the unsaved changes were made
   * to. A goal, a use case, a scenario or an actor linked meanwhile, on another tab or by someone
   * else, changes the story as well, but nothing that a save of the form would overwrite.
   */
  private warnIfDraftIsBehind(message = CHANGED_ELSEWHERE): void {
    if (!this.hasUnsavedChanges() || this.updateAvailable() || sameDetails(this.draftOf, this.story())) return;
    this.updateAvailable.set(true);
    this.announcer.announce(message);
  }

  /** The banner was dismissed: the unsaved changes stay, now made to the story as it is saved. */
  keepDraft(): void {
    this.updateAvailable.set(false);
    this.draftOf = this.story();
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
      void this.eventStreamService.removeSubscription('Story', this.followedId);
    }
  }

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /**
   * Reads the story and takes it ({@link takeStory}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch and 409 recovery - where
   *                 blanking the form the user is looking at would be worse than a stale moment,
   *                 and where a failure belongs in the inline message rather than in place of the
   *                 form. Mirrors `scenario-editor`.
   * @param warning  what to say when the user has unsaved changes to a story that is now different.
   * @returns whether the story was read
   */
  private async loadStory(skeleton = true, warning?: string): Promise<boolean> {
    const visit = this.visit;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const s = await this.storyService.getStory(this.projectName, this.storyId ?? this.pageRef!);
      if (visit !== this.visit) return false;
      this.storyId = s.id;
      // A read that was on its way during a save can answer with the story from before it.
      if (this.version == null || s.version >= this.version) this.takeStory(s, warning);
      this.follow(s.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load story.');
      } else {
        this.showError('Failed to load story.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * Takes the story as the server has it now, from a read or from a command that linked something to
   * it. Its version and lists always; the form only while it has no unsaved changes, and otherwise
   * with a warning when what the form edits is now different (#185, #626).
   *
   * The version and the form go together. Saving sends the version, so a new one beside a form that
   * still shows the old text would let that save overwrite someone else's change unseen.
   */
  private takeStory(s: StoryDto, warning?: string): void {
    this.story.set(s);
    this.version = s.version;
    this.takeReview(s);
    if (!this.hasUnsavedChanges()) {
      this.draftOf = s;
      this.storyName.set(s.name);
      this.detailsForm.reset({
        name: s.name,
        storyType: s.storyType,
        primaryActorName: s.primaryActorName ?? '',
        text: s.text,
      });
      return;
    }
    // Typed before the first read answered: there was no story for the changes to be made to.
    this.draftOf ??= s;
    this.warnIfDraftIsBehind(warning);
  }

  /** Live updates for the story on the page, and no longer for the one before it. */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Story', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Story', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Story' || this.storyId == null || envelope.targetId !== this.storyId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This story was deleted in another session.');
      return;
    }
    // Asked after the read, since the user can start typing while it is on its way.
    if (await this.loadStory(false) && !this.hasUnsavedChanges()) {
      this.announcer.announceThrottled('Story:' + this.storyId, 'This story was updated.');
    }
  }

  /**
   * Apply the merged story an association command returns (#180). Add/Remove Goal/Actor merge the
   * container — this story — so each returns it with its bumped `@Version` and refreshed goals /
   * actors as `result.entity`. Consuming that removes the follow-up GET this used to do.
   *
   * Guarded on `version`: two associations can be in flight at once (easiest by clicking two remove
   * buttons) and resolve out of order. Since every merge increments `@Version`, a response older
   * than what we already hold would restore a stale list, so we ignore it — this replaces the old
   * `storyReadSeq` ticket and keys off the server's commit order rather than client issue order. A
   * skipped version self-corrects through the next-save 409 recovery.
   *
   * An in-progress edit survives. The answer can also bring someone else's change to the text
   * (#626), and one for a story that is no longer on the page is dropped.
   */
  private applyAssociationResult(entity: StoryDto | null): void {
    if (!entity || entity.id !== this.storyId) {
      return;
    }
    if (this.version != null && entity.version <= this.version) {
      return;
    }
    this.takeStory(entity);
  }

  existingGoalIds(): number[] {
    return (this.story()?.goals ?? [])
      .filter(g => g.id != null)
      .map(g => g.id!);
  }

  existingActorIds(): number[] {
    return (this.story()?.actors ?? [])
      .filter(a => a.id != null)
      .map(a => a.id!);
  }

  existingReferrerIds(): number[] {
    return this.useCases()
      .filter(r => r.id != null)
      .map(r => r.id!);
  }

  /**
   * Runs the commit for the wizard's current step.
   *
   * Only Details talks to the API — Goals and Additional Actors commit through their
   * own association commands as the user works, so their Continue just advances.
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

  /** Done on the last step: the story is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.storyId != null) {
      this.router.navigate(['/projects', this.projectName, 'stories', this.entityKey() ?? this.storyId]);
    } else {
      this.onBack();
    }
  }

  /**
   * Issues `EditStory` for the Details values and, on success, adopts the id and
   * version from the response.
   *
   * The version is **spent on use**: every accepted `EditStory` bumps it server-side,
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
      const { name, storyType, primaryActorName, text } = sent;
      const input: Record<string, unknown> = {
        projectName: this.projectName,
        name,
        text,
        storyTypeName: storyType,
        // '' clears; null would leave the actor as it is (#325). The p-select clear sets null.
        primaryActorName: primaryActorName ?? '',
      };
      if (this.storyId != null) input['storyId'] = this.storyId;
      if (this.version != null) input['version'] = this.version;

      const wasCreate = this.storyId == null;
      const result = await this.commandService.execute('EditStory', input);
      if (result.success && wasCreate) {
        this.projectService.notifyTreeChanged();
      }
      // Another story is on the page by now.
      if (!result.success || visit !== this.visit) {
        return result;
      }

      // What was typed while the save was on its way isn't saved yet.
      if (sameDetails(sent, this.detailsForm.getRawValue())) {
        this.detailsForm.markAsPristine();
      }
      this.updateAvailable.set(false);
      const saved = result.entity as StoryDto | null;
      if (saved) {
        this.storyId = saved.id;
        this.draftOf = saved;
        // Someone else can have saved after this did, and their story be here first.
        const latest = this.story();
        this.takeStory(latest?.id === saved.id && latest.version > saved.version ? latest : saved);
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Story saved.' });

      // Hydrate goals / actors (and start the SSE subscription) the first time the
      // story exists, so the later steps have something to render.
      if (wasCreate && this.storyId != null) {
        await this.loadStory(false);
      }
      return result;
    } catch {
      return {
        success: false,
        entityType: 'Story',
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
    if (!isStaleVersion(result) || this.storyId == null) {
      return null;
    }
    return await this.loadStory(false) ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE;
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
      message: 'Create a copy of this story?',
      accept: async () => {
        const result = await this.commandService.execute('CopyStory', {
          projectName: this.projectName,
          storyId: this.storyId
        });
        if (result.success && result.entity) {
          this.projectService.notifyTreeChanged();
          const copy = result.entity as StoryDto;
          this.router.navigate(['/projects', this.projectName, 'stories', copy.entityKey ?? copy.id]);
        } else {
          this.showError(result.error ?? 'Copy failed.');
        }
      }
    });
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this story?',
      accept: async () => {
        const result = await this.commandService.execute('DeleteStory', {
          projectName: this.projectName,
          storyId: this.storyId,
          version: this.version
        });
        if (result.success) {
          this.projectService.notifyTreeChanged();
          // Nothing left to guard against — don't let the dirty check block the exit.
          this.detailsForm.markAsPristine();
          returnToList(this.router, this.projectName, 'stories');
        } else {
          this.showError(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  @ViewChild('storyGoalsSection') storyGoalsSection?: RelationshipSectionComponent<EntityReferenceDto>;
  @ViewChild('storyActorsSection') storyActorsSection?: RelationshipSectionComponent<EntityReferenceDto>;
  @ViewChild('storyReferencedBySection') storyReferencedBySection?: RelationshipSectionComponent<EntityReferenceDto>;
  @ViewChild('storyScenariosSection') storyScenariosSection?: RelationshipSectionComponent<EntityReferenceDto>;
  scenarioRemoveAria = (sc: EntityReferenceDto): string => 'Remove scenario ' + sc.name;

  existingScenarioIds(): number[] {
    return (this.story()?.scenarios ?? [])
      .filter(sc => sc.id != null)
      .map(sc => sc.id!);
  }

  /** #578: a new scenario, named for the story, that realizes it once it is created. */
  onCreateScenario(): void {
    this.router.navigate(['/projects', this.projectName, 'scenarios', 'new'], {
      queryParams: { story: this.storyId, scenarioName: this.storyName() || this.story()?.name || '' },
    });
  }

  async onScenarioSelected(ref: EntityReferenceDto): Promise<void> {
    this.showScenarioSelector = false;
    try {
      const result = await this.commandService.execute('AddScenarioToStory', {
        projectName: this.projectName,
        storyId: this.storyId,
        scenarioId: ref.id
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Scenario added', detail: 'Scenario added.' });
        this.storyScenariosSection?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add scenario.');
      }
    } catch {
      this.showError('Failed to add scenario.');
    }
  }

  async onRemoveScenario(ref: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveScenarioFromStory', {
        projectName: this.projectName,
        storyId: this.storyId,
        scenarioId: ref.id
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Scenario removed', detail: 'Scenario removed.' });
        this.storyScenariosSection?.announceRemoved(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to remove scenario.');
      }
    } catch {
      this.showError('Failed to remove scenario.');
    }
  }
  /** Accessible names + row identity for the relationship lists. */
  goalRemoveAria = (g: EntityReferenceDto): string => 'Remove goal ' + g.name;
  actorRemoveAria = (a: EntityReferenceDto): string => 'Remove actor ' + a.name;
  referrerRemoveAria = (r: EntityReferenceDto): string => 'Remove reference from ' + r.name;
  refTrackBy = (x: EntityReferenceDto) => x.id;

  async onGoalSelected(ref: EntityReferenceDto): Promise<void> {
    this.showGoalSelector = false;
    try {
      const result = await this.commandService.execute('AddGoalToGoalContainer', {
        projectName: this.projectName,
        goalContainerId: this.storyId,
        goalId: ref.id,
        containerType: 'Story'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Goal added', detail: 'Goal added.' });
        this.storyGoalsSection?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add goal.');
      }
    } catch {
      this.showError('Failed to add goal.');
    }
  }

  async onRemoveGoal(goalRef: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveGoalFromGoalContainer', {
        projectName: this.projectName,
        goalContainerId: this.storyId,
        goalId: goalRef.id,
        containerType: 'Story'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Goal removed', detail: 'Goal removed.' });
        this.storyGoalsSection?.announceRemoved(goalRef.name);
      } else {
        this.showError(result.error ?? 'Failed to remove goal.');
      }
    } catch {
      this.showError('Failed to remove goal.');
    }
  }

  async onActorSelected(ref: EntityReferenceDto): Promise<void> {
    this.showActorSelector = false;
    try {
      const result = await this.commandService.execute('AddActorToActorContainer', {
        projectName: this.projectName,
        actorContainerId: this.storyId,
        actorId: ref.id,
        containerType: 'Story'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Actor added', detail: 'Actor added.' });
        this.storyActorsSection?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add actor.');
      }
    } catch {
      this.showError('Failed to add actor.');
    }
  }

  async onRemoveActor(actorRef: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveActorFromActorContainer', {
        projectName: this.projectName,
        actorContainerId: this.storyId,
        actorId: actorRef.id,
        containerType: 'Story'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StoryDto | null);
        this.messageService.add({ severity: 'success', summary: 'Actor removed', detail: 'Actor removed.' });
        this.storyActorsSection?.announceRemoved(actorRef.name);
      } else {
        this.showError(result.error ?? 'Failed to remove actor.');
      }
    } catch {
      this.showError('Failed to remove actor.');
    }
  }

  /**
   * Reverse-add: add THIS story to the picked container (a use case). The
   * AddStoryToStoryContainer command merges the CONTAINER, not the story, so its
   * response is the container DTO — we reload the story to refresh `referencedBy`
   * rather than adopting `result.entity`.
   */
  async onReferrerSelected(ref: EntityReferenceDto): Promise<void> {
    this.showReferrerSelector = false;
    try {
      const result = await this.commandService.execute('AddStoryToStoryContainer', {
        projectName: this.projectName,
        storyContainerId: ref.id,
        storyId: this.storyId,
        containerType: ref.entityType ?? 'UseCase'
      });
      if (result.success) {
        await this.loadStory(false);
        this.messageService.add({ severity: 'success', summary: 'Reference added', detail: 'Reference added.' });
        this.storyReferencedBySection?.announceAdded(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to add reference.');
      }
    } catch {
      this.showError('Failed to add reference.');
    }
  }

  async onRemoveReferrer(ref: EntityReferenceDto): Promise<void> {
    try {
      const result = await this.commandService.execute('RemoveStoryFromStoryContainer', {
        projectName: this.projectName,
        storyContainerId: ref.id,
        storyId: this.storyId,
        containerType: ref.entityType ?? 'UseCase'
      });
      if (result.success) {
        await this.loadStory(false);
        this.messageService.add({ severity: 'success', summary: 'Reference removed', detail: 'Reference removed.' });
        this.storyReferencedBySection?.announceRemoved(ref.name);
      } else {
        this.showError(result.error ?? 'Failed to remove reference.');
      }
    } catch {
      this.showError('Failed to remove reference.');
    }
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'stories');
  }
}
