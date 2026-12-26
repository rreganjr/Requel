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
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnDestroy, OnInit, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SelectModule } from '@openng/optimus-ui/select';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { AnnouncerService } from '../../core/announcer.service';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { EventStreamService } from '../../core/event-stream.service';
import { isNotFound } from '../../core/http-errors';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { QueryStateService } from '../../core/query-state.service';
import { StakeholderService } from '../../core/stakeholder.service';
import { CommandResult } from '../../models/command';
import { EntityReferenceDto } from '../../models/entity-reference';
import { STAKEHOLDER_TYPE_LABELS, StakeholderDto, StakeholderPermissionDto, StakeholderPermissionRules, userLabel } from '../../models/stakeholder';
import { StreamEventEnvelope } from '../../models/stream';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { AppFormWizardComponent, AppWizardStepComponent, WizardCommitRequest } from '../../shared/app-form-wizard';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
import { AppTagComponent } from '../../shared/app-tag';
import { AutoGrowDirective } from '../../shared/auto-grow';
import {
  EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState, EntityEditorTab, EntityEditorTabDirective,
} from '../../shared/entity-editor';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { ENTITY_ICONS, ItemRef, entityRoute, itemRef } from '../../shared/entity-routes';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { carriedListState, openedFromList, returnToList } from '../../shared/list-return';
import { paragraphsOf } from '../../shared/paragraphs';
import { SourcesSectionComponent } from '../../shared/sources-section';
import { TermsUsedComponent } from '../../shared/terms-used';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { PermissionGroupKey, PermissionMatrix } from './permission-matrix';
import { PERMISSION_GROUPS, StakeholderPermissionsComponent } from './stakeholder-permissions';

/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This stakeholder was changed elsewhere, so nothing was saved. Your changes are still here. Review them, then save again.';
const STALE_AND_UNREAD_MESSAGE =
  'This stakeholder was changed elsewhere, so nothing was saved, and its latest version could not be loaded. Try again in a moment.';
const CHANGED_ELSEWHERE = 'This stakeholder was changed elsewhere. Your unsaved changes are preserved.';

/** What the Details form edits: the team with an account, the name and description without one. */
function sameDetails(a: StakeholderDto | null, b: StakeholderDto | null): boolean {
  return (a?.userDetails?.teamName ?? '') === (b?.userDetails?.teamName ?? '')
    && (a?.userDetails != null || (a?.name === b?.name && (a?.nonUserDetails?.text ?? '') === (b?.nonUserDetails?.text ?? '')));
}

function sameAccess(a: StakeholderDto | null, b: StakeholderDto | null): boolean {
  return [...a?.userDetails?.permissionKeys ?? []].sort().join() === [...b?.userDetails?.permissionKeys ?? []].sort().join();
}

/**
 * A stakeholder's page (#631), and the wizard that makes one (#173).
 *
 * With a linked account it has three tabs: Details (the account, and the team), Project access (their
 * permissions) and Goals. Without one, Details is its description, to read or to edit by permission, and
 * there is no Project access.
 *
 * Details and Project access are two drafts of one stakeholder, each with its own Save. Both saves send
 * the version, which each of them changes, so the page keeps the stakeholder as it was last saved
 * ({@link stakeholder}) apart from what is being edited, and takes the version from every answer.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stakeholder-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, EntityEditorTabDirective, TermsUsedComponent,
            NgTemplateOutlet, ReactiveFormsModule, RouterLink, ButtonModule, InputText, TextareaModule, SelectModule,
            ConfirmDialogModule, RelationshipSectionComponent, SourcesSectionComponent, StakeholderPermissionsComponent,
            EntitySelectorDialogComponent, AppTagComponent, AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="stakeholder-editor" data-testid="stakeholder-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? newTitle() : stakeholderName()" entityLabel="Stakeholder"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'stakeholders']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="stakeholder-error"
                         [updateAvailable]="updateAvailable()" updateTestid="stakeholder-update-banner"
                         [projectName]="projectName" entityType="Stakeholder" [entityId]="stakeholderId"
                         [showAnnotations]="false" [showSources]="false" testid="stakeholder-editor"
                         (retryLoad)="retryLoad()" (retrySave)="retrySave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="keepDrafts()"
                         [display]="!isNew()" [tabs]="tabs()" [canEdit]="canEdit()">
        <ng-container ngProjectAs="[lead]">
          @if (!notFound()) {
            <a class="rq-action-link back-link" [routerLink]="listReturn.commands" [queryParams]="listReturn.queryParams"
               [state]="{ returning: true }" data-testid="stakeholder-back">
              <i class="pi pi-arrow-left" aria-hidden="true"></i> Stakeholders
            </a>
          }
        </ng-container>
        <ng-container ngProjectAs="[actions]">
          @if (canDelete() && !isNew()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="stakeholder-delete"
                      [outlined]="true" (onClick)="onDelete()" />
          }
        </ng-container>
        <ng-container ngProjectAs="[summary]">
          @if (!isNew()) {
            <div class="rq-item-summary">
              <app-tag [tone]="isUserType() ? 'primary' : 'neutral'" [label]="typeLabel()" data-testid="stakeholder-type" />
              @if (savedTeam(); as team) { <span class="rq-item-fact" data-testid="stakeholder-header-team">{{ team }}</span> }
            </div>
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!-- Create runs as a wizard (#173), so Goals can be reached before the first visit to the page. -->
            <app-form-wizard
              [(activeKey)]="wizardStep"
              navLabel="New stakeholder steps"
              (stepCommit)="onStepCommit($event)"
              (cancelled)="onBack()"
              (finished)="onWizardFinished()"
              data-testid="stakeholder-wizard"
            >
              <app-wizard-step key="details" label="Details"
                               [helper]="isUserType() ? 'User, team and permissions' : 'Name and description'"
                               [form]="detailsForm">
                <ng-template>
                  @if (isUserType()) {
                    <app-field label="User" controlId="stakeholderUserInput"
                               [control]="detailsForm.controls.username"
                               [errorMessages]="usernameErrors" [submitted]="submitted()">
                      <p-select appFieldControl inputId="stakeholderUserInput" data-testid="stakeholder-user"
                                [formControl]="detailsForm.controls.username" [options]="userOptions()"
                                optionLabel="label" optionValue="value"
                                placeholder="Select a user" [filter]="true" />
                    </app-field>
                    <ng-container [ngTemplateOutlet]="teamField" />
                    @if (matrix.rows().length) { <app-stakeholder-permissions class="wizard-access" [matrix]="matrix" /> }
                  } @else {
                    <ng-container [ngTemplateOutlet]="descriptionFields" />
                  }
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="goals" label="Goals" helper="Link goals to this stakeholder"
                               [optional]="true">
                <ng-template>
                  <!-- No heading: the wizard panel's own h2 already reads "Goals". -->
                  <app-relationship-section #goalsSection title="Goals" [showHeading]="false"
                    [items]="goals()" [headers]="['Name']" [canAdd]="canEditGoals() && stakeholderId != null"
                    [canRemove]="canEditGoals()" addLabel="Add Goal" addTestid="stakeholder-add-goal"
                    removeTestid="stakeholder-remove-goal" rowTestid="stakeholder-goal-row" testid="stakeholder-goals"
                    emptyText="No goals assigned." [unsavedHint]="stakeholderId == null ? 'Save the stakeholder\\'s details first to add goals.' : undefined"
                    [removeAriaLabel]="goalRemoveAria" [trackBy]="goalTrackBy"
                    (add)="showGoalSelector.set(true)" (remove)="onRemoveGoal($event)">
                    <ng-template #row let-g>
                      <td><a class="entity-link" [routerLink]="goalLink(g)">{{ g.name }}</a></td>
                    </ng-template>
                  </app-relationship-section>
                </ng-template>
              </app-wizard-step>
            </app-form-wizard>
          }
        </ng-template>

        <!-- Someone who can edit the stakeholder lands on the form, and anyone else on what it says. -->
        <ng-template rqEditorTab="details" rqEditorTabFor="read">
          @if (isUserType()) {
            <section class="rq-panel" aria-labelledby="accountTitle" data-testid="stakeholder-reader">
              <div class="rq-form-head static-head"><h2 id="accountTitle" class="rq-subheading">Account details</h2></div>
              <div class="form-body"><ng-container [ngTemplateOutlet]="accountFacts" [ngTemplateOutletContext]="{ team: true }" /></div>
            </section>
          } @else {
            <div class="rq-item-sections">
              <div class="rq-panel" data-testid="stakeholder-reader">
                <div class="rq-prose">
                  @for (paragraph of paragraphs(); track $index) {
                    <p>{{ paragraph }}</p>
                  } @empty {
                    <p class="rq-prose-empty" data-testid="stakeholder-reader-empty">This stakeholder has no description yet.</p>
                  }
                  <app-terms-used [projectName]="projectName" [name]="stakeholder()?.name" [text]="stakeholder()?.nonUserDetails?.text" />
                </div>
                <ng-container [ngTemplateOutlet]="goalsStrip" />
              </div>
              <ng-container [ngTemplateOutlet]="sources" />
            </div>
          }
        </ng-template>
        <ng-template rqEditorTab="details" rqEditorTabFor="edit">
          <div class="rq-item-sections">
            <section class="rq-panel rq-form-panel" aria-labelledby="detailsTitle" data-testid="stakeholder-edit-form">
              <div class="rq-form-head">
                <h2 id="detailsTitle" class="rq-subheading">{{ isUserType() ? 'Account details' : 'Edit stakeholder' }}</h2>
                <p-button label="Save details" icon="pi pi-check" data-testid="stakeholder-save"
                          [disabled]="!canSave()" [loading]="saving() === 'details'" (onClick)="onSave()" />
              </div>
              <div class="form-body">
                @if (isUserType()) {
                  <ng-container [ngTemplateOutlet]="accountFacts" />
                  <ng-container [ngTemplateOutlet]="teamField" [ngTemplateOutletContext]="{ stacked: true }" />
                } @else {
                  <ng-container [ngTemplateOutlet]="descriptionFields" [ngTemplateOutletContext]="{ stacked: true }" />
                }
              </div>
              @if (!isUserType()) { <ng-container [ngTemplateOutlet]="goalsStrip" /> }
            </section>
            @if (!isUserType()) { <ng-container [ngTemplateOutlet]="sources" /> }
          </div>
        </ng-template>

        <ng-template rqEditorTab="access">
          @if (matrix.rows().length) {
            <app-stakeholder-permissions [matrix]="matrix" [filterable]="true" [group]="permissionGroup()"
                                         (groupChange)="showGroup($event)">
              @if (canEdit()) {
                <p-button tableAction label="Save access" icon="pi pi-check" data-testid="stakeholder-save-access"
                          [disabled]="!canSaveAccess()" [loading]="saving() === 'access'" (onClick)="onSaveAccess()" />
              }
            </app-stakeholder-permissions>
          } @else {
            <div class="rq-panel form-body" data-testid="stakeholder-permissions-unavailable">
              <p>The permissions could not be loaded.</p>
              <p-button label="Try again" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="retryPermissions()" />
            </div>
          }
        </ng-template>

        <ng-template rqEditorTab="goals">
          <div class="rq-item-sections">
            <app-relationship-section #goalsSection title="Linked goals" layout="rows" [items]="goals()"
              [canAdd]="canEditGoals() && stakeholderId != null" [canRemove]="canEditGoals()"
              addLabel="Add goal" addTestid="stakeholder-add-goal"
              removeTestid="stakeholder-remove-goal" rowTestid="stakeholder-goal-row" testid="stakeholder-goals"
              emptyText="No goals are linked to this stakeholder yet." linkTestid="stakeholder-goal-link"
              [rowIcon]="icons['Goal']" [rowText]="goalName" [rowLink]="goalLink"
              [removeAriaLabel]="goalRemoveAria" [trackBy]="goalTrackBy"
              (add)="showGoalSelector.set(true)" (remove)="onRemoveGoal($event)" />
          </div>
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            [visible]="showGoalSelector()"
            [projectName]="projectName"
            entityType="Goal"
            [excludeIds]="goalIds()"
            (selected)="onGoalSelected($event)"
            (closed)="showGoalSelector.set(false)" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies, used by the wizard's step and the page, so the two can't drift: the wizard shows
        the fields beside their labels, and the page under them (stacked). Controls bind [formControl],
        not formControlName: these are projected into the wizard, where formControlName would look for a
        parent formGroup that is not there.
      -->
      <ng-template #teamField let-stacked="stacked">
        <app-field label="Team" controlId="team" [control]="detailsForm.controls.teamName" [stacked]="!!stacked"
                   [divider]="false" [submitted]="submitted()">
          <input appFieldControl pInputText [formControl]="detailsForm.controls.teamName" id="team" class="team"
                 placeholder="Team name" data-testid="stakeholder-team" />
        </app-field>
      </ng-template>
      <ng-template #descriptionFields let-stacked="stacked">
        <app-field label="Name" controlId="name" [control]="detailsForm.controls.name" [stacked]="!!stacked" [divider]="!stacked"
                   [errorMessages]="nameErrors" [submitted]="submitted()">
          <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name" [class.name]="stacked"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Stakeholder name" data-testid="stakeholder-name" />
        </app-field>
        <app-field label="Description" controlId="text" [control]="detailsForm.controls.text" [stacked]="!!stacked" [divider]="false"
                   [submitted]="submitted()">
          <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" [rows]="stacked ? 7 : 4" appAutoGrow
                    placeholder="Description of this stakeholder"
                    data-testid="stakeholder-text"></textarea>
        </app-field>
        <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
      </ng-template>

      <ng-template #accountFacts let-team="team">
        <dl class="rq-strip facts" data-testid="stakeholder-account">
          <div><dt>Linked account</dt><dd data-testid="stakeholder-username">{{ stakeholder()?.userDetails?.username }}</dd></div>
          <div><dt>Email</dt><dd data-testid="stakeholder-email">{{ stakeholder()?.userDetails?.emailAddress || '—' }}</dd></div>
          <div><dt>Phone</dt><dd data-testid="stakeholder-phone">{{ stakeholder()?.userDetails?.phoneNumber || '—' }}</dd></div>
          @if (team) { <div><dt>Team</dt><dd data-testid="stakeholder-team-name">{{ savedTeam() || '—' }}</dd></div> }
        </dl>
      </ng-template>
      <ng-template #goalsStrip>
        <div class="goals-strip" data-testid="stakeholder-goals-summary">
          <span><i [class]="icons['Goal']" aria-hidden="true"></i>
            {{ goals().length === 1 ? '1 linked goal' : goals().length + ' linked goals' }}</span>
          <a class="rq-action-link" [routerLink]="[]" [queryParams]="{ tab: 'goals' }" queryParamsHandling="merge"
             [state]="listState" data-testid="stakeholder-view-goals">View goals <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
        </div>
      </ng-template>
      <!-- What it was built from (#272); nothing when it has no sources. -->
      <ng-template #sources>
        <app-sources-section [projectName]="projectName" entityType="NonUserStakeholder" [entityId]="stakeholderId" />
      </ng-template>
    </div>
  `,
  styles: [`
    .back-link { margin-bottom: var(--rq-space-3); }
    .form-body { padding: var(--rq-space-4); }
    .static-head { position: static; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap: var(--rq-space-3) var(--rq-space-6);
      max-width: 56rem; margin: 0; }
    .facts + app-field { display: block; margin-top: var(--rq-space-2); }
    .facts dt { color: var(--p-text-secondary-color); }
    .facts dd { margin: var(--rq-space-1) 0 0; font-size: var(--rq-font-size-lg); overflow-wrap: anywhere; }
    .team { width: 100%; max-width: 25rem; }
    .name { width: 100%; max-width: 44rem; }
    .wizard-access { margin-top: var(--rq-space-4); }
    .goals-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2);
      padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); background: var(--rq-tint-bg);
      color: var(--p-text-secondary-color); }
    .goals-strip span i { margin-right: var(--rq-space-2); color: var(--p-primary-color); }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
  `]
})
export class StakeholderEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly stakeholderService = inject(StakeholderService);
  private readonly commandService = inject(CommandService);
  private readonly projectService = inject(ProjectService);
  private readonly permissionService = inject(PermissionService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly eventStreamService = inject(EventStreamService);
  private readonly announcer = inject(AnnouncerService);
  private readonly queryState = inject(QueryStateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly icons = ENTITY_ICONS;
  /** The list this page was opened from, kept on the history entries its links make (#632). */
  readonly listState = carriedListState();

  readonly isNew = signal(true);
  readonly isUserType = signal(true);
  /** The stakeholder as it was last read or saved, whatever the forms hold. */
  readonly stakeholder = signal<StakeholderDto | null>(null);
  /** The saved name; for an account, the person's name without the username after it. */
  readonly stakeholderName = computed(() => {
    const s = this.stakeholder();
    return !s ? '' : s.userDetails ? userLabel(s.name, s.userDetails.username) : s.name;
  });
  readonly typeLabel = computed(() => STAKEHOLDER_TYPE_LABELS[this.isUserType() ? 'user' : 'non-user']);
  readonly savedTeam = computed(() => this.stakeholder()?.userDetails?.teamName ?? null);
  readonly paragraphs = computed(() => paragraphsOf(this.stakeholder()?.nonUserDetails?.text));
  readonly goals = signal<EntityReferenceDto[]>([]);
  readonly goalIds = computed(() => this.goals().map(g => g.id).filter((id): id is number => id != null));
  readonly newTitle = computed(() => this.isUserType() ? 'Add a project user' : 'Add a stakeholder without a linked account');
  readonly tabs = computed<EntityEditorTab[]>(() => this.isNew() ? [] : [
    { key: 'details', label: 'Details' },
    ...(this.isUserType() ? [{ key: 'access', label: 'Project access' }] : []),
    { key: 'goals', label: 'Goals', count: this.goals().length || null },
  ]);
  /** The list to go back to, as it was when the stakeholder was opened from it (#632). */
  listReturn: { commands: unknown[]; queryParams: Params } = { commands: [], queryParams: {} };

  /** #486: the breadcrumb and tab title follow the current name, or say what the wizard adds. */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => this.artifactName.set(this.isNew() ? this.newTitle() : this.stakeholderName()));

  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  /**
   * #185. The page renders only once the detail GET resolves, so there is no window in which a user can
   * type into a form the load is about to reset.
   */
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** #525: the stakeholder read answered 404 (deleted, or never existed). */
  readonly notFound = signal(false);
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  /** The save on its way. There is only ever one, since both send the version. */
  readonly saving = signal<'details' | 'access' | null>(null);
  /** The error from linking a goal, which the next one clears. A save's stays for its Retry. */
  private linkError: string | null = null;
  /** The save that Retry repeats. */
  private lastSave: 'details' | 'access' = 'details';
  readonly submitted = signal(false);
  /** Something a draft was made to has changed since (#140): show the reload banner. */
  readonly updateAvailable = signal(false);
  /** #648: the key the stakeholder is cited and linked by; shown under the title. */
  readonly entityKey = signal<string | null>(null);

  // #276: derived from the service's signals rather than read once after the load.
  readonly canEdit = computed(() => this.permissionService.canEdit('Stakeholder'));
  readonly canDelete = computed(() => this.permissionService.canDelete('Stakeholder'));
  readonly canEditGoals = computed(() => this.permissionService.canEdit('Goal'));

  readonly userOptions = signal<{ label: string; value: string }[]>([]);
  readonly showGoalSelector = signal(false);
  private readonly goalsSection = viewChild<RelationshipSectionComponent<EntityReferenceDto>>('goalsSection');
  readonly goalName = (g: EntityReferenceDto): string => g.name;
  readonly goalLink = (g: EntityReferenceDto) => entityRoute(this.projectName, 'Goal', g.id, g.entityKey);
  /** Accessible name for each goal's remove button. */
  readonly goalRemoveAria = (g: EntityReferenceDto): string => 'Remove goal ' + g.name;
  /** Row identity for the goals list. */
  readonly goalTrackBy = (g: EntityReferenceDto) => g.id;

  /** The Project access draft: every permission, whatever the table shows of them. */
  readonly matrix = new PermissionMatrix(
    (entityType, type) => this.permissionService.hasPermission(entityType, type),
    () => this.permissionService.canEdit('Stakeholder'));
  /** #390: the user's own permissions have changed, and with them which boxes they can change. */
  private readonly rulesSync = effect(() => {
    this.permissionService.canEdit('Stakeholder');
    for (const row of this.matrix.rows()) {
      for (const type of Object.keys(row.keys)) this.permissionService.hasPermission(row.entityType, type);
    }
    this.permissionService.hasPermission('Project', 'Grant');
    untracked(() => this.matrix.applyRules());
  });
  private readonly shownGroup = signal<string | null>(null);
  readonly permissionGroup = computed<PermissionGroupKey>(() =>
    PERMISSION_GROUPS.find(g => g.value === this.shownGroup())?.value ?? 'requirements');

  /** Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * The Details draft, for both kinds of stakeholder. The half that isn't used is disabled rather than
   * left out: a disabled control counts for neither the value nor the validity, so one form can drive the
   * wizard's `[form]` for either.
   */
  readonly detailsForm = new FormGroup({
    username: new FormControl('', { validators: [Validators.required], nonNullable: true }),
    teamName: new FormControl('', { nonNullable: true }),
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A stakeholder needs a name.' };
  readonly usernameErrors = { required: 'Select a user.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  projectName = '';
  stakeholderId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  protected version: number | null = null;
  /** The stakeholder that the unsaved details, and the unsaved permissions, were made to. */
  private detailsOf: StakeholderDto | null = null;
  private accessOf: StakeholderDto | null = null;
  /** The permissions there are, read once for each stakeholder opened. */
  private catalog: { permissions: StakeholderPermissionDto[]; rules: StakeholderPermissionRules | null } | null = null;
  /** Goes up with each address, so an answer for the stakeholder before this one is dropped. */
  private visit = 0;
  /** The stakeholder whose live updates are on. */
  private followedId: number | null = null;

  ngOnInit(): void {
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => void this.onEvent(e));
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.shownGroup.set(params.get('permissions')));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.visit++;
      this.projectName = params.get('name') ?? '';
      this.listReturn = openedFromList(this.router, this.projectName, 'stakeholders')
        ?? { commands: ['/projects', this.projectName, 'stakeholders'], queryParams: {} };
      const idParam = params.get('stakeholderId') ?? '';
      const isNew = idParam === 'new-user' || idParam === 'new-nonuser';

      // Another stakeholder can open in the same page (search, Back). The guard has asked about the
      // changes to the last one, and nothing of it may end up in this one: not those changes, its
      // errors, or a question about it. All of it before the awaits in open().
      this.detailsForm.reset({ username: '', teamName: '', name: '', text: '' });
      this.matrix.load([], null, []);
      this.catalog = null;
      this.updateAvailable.set(false);
      this.showError(null);
      this.submitted.set(false);
      this.saving.set(null);
      this.confirmationService.close();
      this.showGoalSelector.set(false);
      this.notFound.set(false);
      this.loadError.set(null);
      this.stakeholder.set(null);
      this.goals.set([]);
      this.entityKey.set(null);
      this.isNew.set(isNew);
      this.pageRef = isNew ? null : itemRef(idParam);
      this.stakeholderId = typeof this.pageRef === 'number' ? this.pageRef : null;
      this.version = null;
      this.detailsOf = null;
      this.accessOf = null;
      if (isNew) this.applyMode(idParam === 'new-user');
      this.wizardStep = 'details';
      // The wizard has nothing to load, so it shows at once (#185).
      this.loading.set(!isNew);
      void this.open();
    });
  }

  /** Loads what the page needs, then the stakeholder, when the address names one. */
  private async open(): Promise<void> {
    const visit = this.visit;
    try {
      await this.permissionService.loadForProject(this.projectName);
    } catch (e) {
      if (visit !== this.visit) return;
      if (this.isNew()) throw e;
      this.loadError.set('Failed to load stakeholder.');
      this.loading.set(false);
      return;
    }
    if (visit !== this.visit) return;
    if (this.isNew()) {
      if (this.isUserType()) await Promise.all([this.loadUsers(), this.loadPermissions([])]);
      return;
    }
    if (this.pageRef == null) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    await this.loadStakeholder();
  }

  ngOnDestroy(): void {
    if (this.followedId != null) {
      void this.eventStreamService.removeSubscription('Stakeholder', this.followedId);
    }
  }

  /** Sets the page's error and, by default, marks it as one that Retry can't fix. */
  private showError(message: string | null, retryable = false): void {
    this.errorMessage.set(message);
    this.retryable.set(retryable);
  }

  // ---- the two drafts ---------------------------------------------------------------------------

  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty || this.matrix.changed();
  }

  /** Save details: blocked on invalid, unchanged, or while either save is on its way. */
  canSave(): boolean {
    return this.detailsForm.valid && this.detailsForm.dirty && !this.saving();
  }

  canSaveAccess(): boolean {
    return this.matrix.changed() && !this.saving();
  }

  /**
   * Enables the half of the form that this kind of stakeholder uses and disables the other, so a disabled
   * control's `required` can't block Continue for a field that doesn't show.
   */
  private applyMode(isUser: boolean): void {
    this.isUserType.set(isUser);
    const { username, teamName, name, text } = this.detailsForm.controls;
    for (const [control, used] of [[username, isUser], [teamName, isUser], [name, !isUser], [text, !isUser]] as const) {
      if (used) control.enable({ emitEvent: false }); else control.disable({ emitEvent: false });
    }
    // EditUserStakeholder finds the stakeholder by its user, so that can't change once there is one.
    if (this.stakeholderId != null) username.disable({ emitEvent: false });
  }

  /**
   * Takes the stakeholder as the server has it now, from a read or a command's answer. What was saved and
   * the version always; each draft only while it has no unsaved changes, and otherwise with a warning when
   * what it edits is now different (#185).
   *
   * Unsaved permissions are moved onto the new ones ({@link PermissionMatrix.rebase}): saving them sends
   * every permission, and the version sent with them is now the new one, so without that the save would
   * undo someone else's grant.
   */
  private take(s: StakeholderDto): void {
    // A command answers without the goals.
    if (s.goals) this.goals.set(s.goals);
    this.stakeholderId = s.id;
    this.version = s.version;
    this.stakeholder.set(s);
    this.entityKey.set(s.entityKey ?? null);
    this.applyMode(s.type === 'user');

    if (this.detailsForm.dirty) {
      this.detailsOf ??= s;
    } else {
      this.detailsOf = s;
      this.detailsForm.reset({
        username: s.userDetails?.username ?? '', teamName: s.userDetails?.teamName ?? '',
        name: s.name, text: s.nonUserDetails?.text ?? '',
      });
    }
    const keys = s.userDetails?.permissionKeys ?? [];
    if (this.matrix.changed()) {
      this.accessOf ??= s;
      this.matrix.rebase(keys);
    } else {
      this.accessOf = s;
      this.matrix.reset(keys);
    }
    this.warnIfDraftIsBehind();
  }

  private detailsBehind(): boolean {
    return this.detailsForm.dirty && !sameDetails(this.detailsOf, this.stakeholder());
  }

  private accessBehind(): boolean {
    return this.matrix.changed() && !sameAccess(this.accessOf, this.stakeholder());
  }

  /** A goal linked meanwhile changes the stakeholder as well, but nothing that a save would overwrite. */
  private warnIfDraftIsBehind(): void {
    if (this.updateAvailable() || !(this.detailsBehind() || this.accessBehind())) return;
    this.updateAvailable.set(true);
    this.announcer.announce(CHANGED_ELSEWHERE);
  }

  /** The banner was dismissed: the unsaved changes stay, now made to the stakeholder as it is saved. */
  keepDrafts(): void {
    this.updateAvailable.set(false);
    this.detailsOf = this.accessOf = this.stakeholder();
  }

  /**
   * The banner's Reload: drops the unsaved changes to what has changed elsewhere, and shows the latest.
   * Changes on the other tab, to something nobody else has touched, are kept.
   */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    // It can say that the unsaved changes are still here.
    this.showError(null);
    if (this.detailsBehind()) this.detailsForm.markAsPristine();
    if (this.accessBehind()) this.matrix.reset(this.stakeholder()?.userDetails?.permissionKeys ?? []);
    if (await this.loadStakeholder(false)) {
      this.announcer.announce('Stakeholder reloaded.');
    }
  }

  // ---- reading ----------------------------------------------------------------------------------

  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    this.loading.set(true);
    this.loadError.set(null);
    void this.open();
  }

  /**
   * Reads the stakeholder and takes it ({@link take}).
   *
   * @param skeleton show the loading skeleton and the retryable error state. Left out by every background
   *                 caller (a live update, a refused save, Reload), where blanking the page the user is
   *                 looking at would be worse than a stale moment.
   * @returns whether it was read
   */
  private async loadStakeholder(skeleton = true): Promise<boolean> {
    const visit = this.visit;
    try {
      const s = await this.stakeholderService.getStakeholder(this.projectName, this.stakeholderId ?? this.pageRef!);
      if (visit !== this.visit) return false;
      if (s.type === 'user' && !this.catalog) {
        await this.loadPermissions(s.userDetails?.permissionKeys ?? []);
        if (visit !== this.visit) return false;
      }
      // A read that was on its way during a save can answer with the stakeholder from before it.
      if (this.version == null || s.version >= this.version) this.take(s);
      this.follow(s.id);
      return true;
    } catch (e) {
      if (visit !== this.visit) return false;
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load stakeholder.');
      } else {
        this.showError('Failed to load stakeholder.');
      }
      return false;
    } finally {
      if (skeleton && visit === this.visit) {
        this.loading.set(false);
      }
    }
  }

  /**
   * The users the create wizard can pick from. #390: these come from the project's
   * stakeholder-candidates, which needs Stakeholder Edit, not the admin-only user list.
   */
  private async loadUsers(): Promise<void> {
    const visit = this.visit;
    try {
      const users = await this.stakeholderService.listCandidates(this.projectName);
      if (visit === this.visit) this.userOptions.set(users.map(u => ({ label: u.name || u.username, value: u.username })));
    } catch {
      if (visit === this.visit) this.showError('Failed to load users.');
    }
  }

  /** Reads which permissions there are, and ticks the saved ones. */
  private async loadPermissions(savedKeys: string[]): Promise<void> {
    const visit = this.visit;
    try {
      const [permissions, rules] = await Promise.all([
        this.stakeholderService.getAvailablePermissions(),
        // #75: without the rules the table still works; the server enforces them on save
        this.stakeholderService.getPermissionRules().catch(() => null),
      ]);
      if (visit !== this.visit) return;
      this.catalog = { permissions, rules };
      this.matrix.load(permissions, rules, savedKeys);
    } catch {
      // The page says so where the table would be; the wizard has nowhere else to.
      if (visit === this.visit && this.isNew()) this.showError('Failed to load permissions.');
    }
  }

  retryPermissions(): void {
    void this.loadPermissions(this.stakeholder()?.userDetails?.permissionKeys ?? []);
  }

  showGroup(group: PermissionGroupKey): void {
    void this.queryState.update(this.route, { permissions: group === 'requirements' ? null : group });
  }

  /** Live updates for the stakeholder on the page, and no longer for the one before it (#660). */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Stakeholder', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Stakeholder', id);
  }

  private async onEvent(envelope: StreamEventEnvelope): Promise<void> {
    if (envelope.targetType !== 'Stakeholder' || this.stakeholderId == null || envelope.targetId !== this.stakeholderId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This stakeholder was deleted in another session.');
      return;
    }
    // The server doesn't send a session its own changes (X-Session-Id), so this is someone else's.
    if (await this.loadStakeholder(false) && !this.updateAvailable()) {
      this.announcer.announceThrottled('Stakeholder:' + this.stakeholderId, 'This stakeholder was updated.');
    }
  }

  // ---- goals ------------------------------------------------------------------------------------

  async onGoalSelected(goal: EntityReferenceDto): Promise<void> {
    this.showGoalSelector.set(false);
    if (await this.link('AddGoalToGoalContainer', goal, 'Goal added', 'Failed to add goal.')) {
      this.goalsSection()?.announceAdded(goal.name);
    }
  }

  async onRemoveGoal(goal: EntityReferenceDto): Promise<void> {
    if (await this.link('RemoveGoalFromGoalContainer', goal, 'Goal removed', 'Failed to remove goal.')) {
      this.goalsSection()?.announceRemoved(goal.name);
    }
  }

  /**
   * Links a goal, or takes its link away, and takes the stakeholder these commands answer with (#180).
   * Two can be on their way at once and answer out of order; each raises the version, so an answer older
   * than what the page has is left out.
   */
  private async link(command: string, goal: EntityReferenceDto, done: string, failed: string): Promise<boolean> {
    const visit = this.visit;
    if (this.linkError && this.errorMessage() === this.linkError) this.showError(null);
    let error: string | null = null;
    try {
      const result = await this.commandService.execute<StakeholderDto>(command, {
        projectName: this.projectName, goalContainerId: this.stakeholderId, goalId: goal.id, containerType: 'Stakeholder',
      });
      if (visit !== this.visit) return false;
      if (result.success) {
        const s = result.entity;
        if (s && (this.version == null || s.version > this.version)) this.take(s);
      } else {
        error = result.error ?? failed;
      }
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
    return true;
  }

  // ---- saving -----------------------------------------------------------------------------------

  /** Save details: the team of a project user, or the name and description of anyone else. */
  onSave(): Promise<void> {
    return this.save('details');
  }

  /** Save access: every permission, including those the table doesn't show, with the team as it is saved. */
  onSaveAccess(): Promise<void> {
    return this.save('access');
  }

  retrySave(): void {
    void this.save(this.lastSave);
  }

  private async save(what: 'details' | 'access'): Promise<void> {
    if (this.saving()) return;
    if (what === 'details') {
      this.submitted.set(true);
      if (this.detailsForm.invalid) {
        this.detailsForm.markAllAsTouched();
        return;
      }
    }
    const visit = this.visit;
    const result = await this.send(what);
    if (result.success || visit !== this.visit) return;
    const stale = await this.recoverFromStaleVersion(result);
    if (visit !== this.visit) return;
    if (stale) {
      this.showError(stale);
    } else if (!this.errorMessage()) {
      this.showError(result.error ?? 'Save failed.', isNetworkError(result));
    }
  }

  /** What a save sends. The wizard's step has the team and the permissions together. */
  private inputFor(what: 'details' | 'access' | 'new'): { command: string; input: Record<string, unknown> } {
    const raw = this.detailsForm.getRawValue();
    const input: Record<string, unknown> = { projectName: this.projectName };
    if (this.version != null) input['version'] = this.version;
    if (!this.isUserType()) {
      if (this.stakeholderId != null) input['stakeholderId'] = this.stakeholderId;
      return { command: 'EditNonUserStakeholder', input: { ...input, name: raw.name, text: raw.text } };
    }
    input['username'] = this.stakeholder()?.userDetails?.username ?? raw.username;
    // The command takes a missing team as none, and missing permissions as no change.
    input['teamName'] = (what === 'access' ? this.savedTeam() : raw.teamName.trim()) || null;
    if (what !== 'details') input['permissionKeys'] = this.matrix.selectedKeys();
    return { command: 'EditUserStakeholder', input };
  }

  /** Sends one save, and takes the stakeholder it answers with. The other draft keeps its unsaved changes. */
  private async send(what: 'details' | 'access' | 'new'): Promise<CommandResult<StakeholderDto>> {
    const visit = this.visit;
    this.saving.set(what === 'access' ? 'access' : 'details');
    this.lastSave = what === 'access' ? 'access' : 'details';
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const { command, input } = this.inputFor(what);
      const sentDetails = JSON.stringify(this.detailsForm.getRawValue());
      const result = await this.commandService.execute<StakeholderDto>(command, input);
      if (visit !== this.visit) return result;
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) this.showError(unresolved.join(SEPARATOR));
        return result;
      }

      const s = result.entity;
      // What was changed while the save was on its way isn't saved yet.
      if (what !== 'access' && sentDetails === JSON.stringify(this.detailsForm.getRawValue())) this.detailsForm.markAsPristine();
      if (s) {
        if (what !== 'access') this.detailsOf = s;
        if (what !== 'details') this.accessOf = s;
        // Someone else can have saved after this did, and their change be here first.
        const latest = this.stakeholder();
        this.updateAvailable.set(false);
        this.take(latest?.id === s.id && latest.version > s.version ? latest : s);
      }
      // #276: the save can have changed the user's own permissions, and shouldn't wait for the event that
      // tells every session.
      if (what !== 'details' && this.isUserType()) {
        await this.permissionService.refresh().catch(() => undefined);
      }
      if (visit !== this.visit) return result;
      this.messageService.add({ severity: 'success', summary: 'Saved',
        detail: what === 'access' ? 'Project access saved.' : 'Stakeholder saved.' });
      return result;
    } catch {
      return { success: false, entityType: 'Stakeholder', entity: null, error: 'Save failed.', violations: null };
    } finally {
      if (visit === this.visit) this.saving.set(null);
    }
  }

  /**
   * If the save was refused because the stakeholder has changed (409), reads it again so the user can check
   * their changes against it and save again. Returns what to tell them, or null for another result.
   */
  private async recoverFromStaleVersion(result: CommandResult<unknown>): Promise<string | null> {
    if (!isStaleVersion(result) || this.stakeholderId == null) {
      return null;
    }
    // The rules decide which of the changes can still be saved.
    await this.permissionService.refresh().catch(() => undefined);
    return await this.loadStakeholder(false) ? STALE_VERSION_MESSAGE : STALE_AND_UNREAD_MESSAGE;
  }

  /** Runs the commit for the wizard's current step. Goals are linked as the user picks them. */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    if (request.step.key !== 'details') {
      request.complete();
      return;
    }
    this.submitted.set(true);
    const isFirst = this.stakeholderId == null;
    const result = await this.send('new');
    if (result.success) {
      if (isFirst) {
        this.projectService.notifyTreeChanged();
        await this.loadStakeholder(false);
      }
      request.complete();
      return;
    }
    const unresolved = this.errorMessage();
    request.fail(await this.recoverFromStaleVersion(result) ?? unresolved ?? result.error ?? 'Save failed.');
  }

  /** Done on the last step: the stakeholder is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.stakeholderId != null) {
      void this.router.navigate(['/projects', this.projectName, 'stakeholders', this.entityKey() ?? this.stakeholderId]);
    } else {
      this.onBack();
    }
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: 'Are you sure you want to delete this stakeholder?',
      accept: () => this.doDelete()
    });
  }

  private async doDelete(): Promise<void> {
    try {
      const result = await this.commandService.execute('DeleteStakeholder', {
        projectName: this.projectName,
        stakeholderId: this.stakeholderId,
        version: this.version
      });
      if (result.success) {
        this.projectService.notifyTreeChanged();
        // Nothing left to guard against: don't let the dirty check block the way out.
        this.detailsForm.markAsPristine();
        this.matrix.reset(this.matrix.selectedKeys());
        returnToList(this.router, this.projectName, 'stakeholders');
      } else {
        this.showError(refusalMessage(result, 'Delete failed.'));
      }
    } catch {
      this.showError('An unexpected error occurred.');
    }
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'stakeholders');
  }
}
