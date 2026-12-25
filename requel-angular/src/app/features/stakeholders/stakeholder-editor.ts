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
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { isNotFound } from '../../core/http-errors';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SelectModule } from '@openng/optimus-ui/select';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { AnnouncerService } from '../../core/announcer.service';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { StakeholderDto, StakeholderPermissionDto, StakeholderPermissionRules, UserStakeholderDetails } from '../../models/stakeholder';
import { EntityReferenceDto } from '../../models/entity-reference';
import { StreamEventEnvelope } from '../../models/stream';
import { StakeholderService } from '../../core/stakeholder.service';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { EntitySelectorDialogComponent } from '../../shared/entity-selector-dialog';
import { RelationshipSectionComponent } from '../../shared/app-relationship-section';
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
import { DEFINITION_RISK } from '../../models/assistant-definition';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { AutoGrowDirective } from '../../shared/auto-grow';
import { ItemRef, itemRef } from '../../shared/entity-routes';


/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Wording for the stale-version recovery path, so the 409 case reads as recoverable. */
const STALE_VERSION_MESSAGE =
  'This stakeholder was changed elsewhere. Your copy has been refreshed - review the values and continue.';

interface PermissionGroup {
  entityType: string;
  permissions: { key: string; type: string; checked: boolean }[];
}

/**
 * #392: a user stakeholder's name is "Display Name [username]"; the user select shows just the
 * display name, the same label the create wizard's candidates use.
 */
export function userLabel(stakeholderName: string, username: string): string {
  const suffix = ` [${username}]`;
  return stakeholderName.endsWith(suffix) ? stakeholderName.slice(0, -suffix.length) : stakeholderName;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stakeholder-editor',
  standalone: true,
  imports: [AutoGrowDirective, EntityEditorComponent, EntityEditorBodyDirective, TermsUsedComponent, AppCardComponent, NgTemplateOutlet, ReactiveFormsModule, RouterLink,
            ButtonModule, InputText, TextareaModule, SelectModule,
            CheckboxModule, ConfirmDialogModule, RelationshipSectionComponent,
            EntitySelectorDialogComponent, AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent],
  providers: [ConfirmationService],
  template: `
    <div class="stakeholder-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? (isUserType() ? 'Add User Stakeholder' : 'Add Non-User Stakeholder') : stakeholderName()" entityLabel="Stakeholder"
                         [state]="editorState()" [loadError]="loadError()" [listLink]="['/projects', projectName, 'stakeholders']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="stakeholder-error"
                         [updateAvailable]="updateAvailable()" updateTestid="stakeholder-update-banner"
                         [projectName]="projectName" entityType="NonUserStakeholder" [entityId]="stakeholderId"
                         [showAnnotations]="false" [showSources]="!isNew() && !isUserType()" testid="stakeholder-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()" (reloadUpdate)="reloadFromExternalChange()"
                         (dismissUpdate)="updateAvailable.set(false)">
        <ng-container ngProjectAs="[actions]">
          <p-button label="Stakeholders" icon="pi pi-list" severity="secondary"
                    [outlined]="true" (onClick)="onBack()" />
          @if (canDelete() && !isNew()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger"
                      [outlined]="true" (onClick)="onDelete()" />
          }
        </ng-container>
        <ng-template rqEditorBody>
          @if (isNew()) {
            <!--
              Create runs as a wizard (#173) so Goals is reachable before the first save. The User
              select stays on step 1 and stays [disabled]="!isNew()" - it is the mode selector, and
              EditUserStakeholder is keyed by username, so it can never change after creation.
            -->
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
                  <ng-container [ngTemplateOutlet]="detailsFields" />
                </ng-template>
              </app-wizard-step>

              <app-wizard-step key="goals" label="Goals" helper="Link goals to this stakeholder"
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

              <div class="form-actions">
                <p-button label="Save" icon="pi pi-check" data-testid="stakeholder-save"
                          [disabled]="!canSave()" [loading]="saving()" (onClick)="onSave()" />
              </div>
            </app-card>

            <ng-container [ngTemplateOutlet]="goalsSection"
                          [ngTemplateOutletContext]="{ heading: true }" />
          }
        </ng-template>
        <ng-container ngProjectAs="[after]">
          <app-entity-selector-dialog
            [visible]="showGoalSelector"
            [projectName]="projectName"
            entityType="Goal"
            [excludeIds]="goalIds()"
            (selected)="onGoalSelected($event)"
            (closed)="showGoalSelector = false" />

          <p-confirmDialog />
        </ng-container>
      </app-entity-editor>

      <!--
        Shared bodies, used by both the wizard step and the edit view so the two cannot drift.
        Controls bind [formControl], not formControlName: these are projected into the wizard,
        where formControlName would look for a parent formGroup that is not there.
      -->
      <ng-template #detailsFields>
        @if (isUserType()) {
          <app-field label="User" controlId="stakeholderUserInput"
                     [control]="detailsForm.controls.username"
                     [errorMessages]="usernameErrors" [submitted]="submitted()">
            <p-select appFieldControl inputId="stakeholderUserInput" data-testid="stakeholder-user"
                      [formControl]="detailsForm.controls.username" [options]="userOptions()"
                      optionLabel="label" optionValue="value"
                      placeholder="Select a user" [filter]="true" />
          </app-field>

          @if (loadedUserDetails(); as ud) {
            <app-field label="Email">
              <span class="readonly-field">{{ ud.emailAddress || '—' }}</span>
            </app-field>
            <app-field label="Phone">
              <span class="readonly-field">{{ ud.phoneNumber || '—' }}</span>
            </app-field>
          }

          <app-field label="Team" controlId="team" [control]="detailsForm.controls.teamName"
                     [divider]="permissionGroups().length === 0" [submitted]="submitted()">
            <input appFieldControl pInputText [formControl]="detailsForm.controls.teamName" id="team"
                   placeholder="Team name" data-testid="stakeholder-team" />
          </app-field>

          @if (permissionGroups().length > 0) {
            <div class="permissions-section">
              <!-- #519: h2, like the editor's other section titles; an h3 here followed the
                   page's h1 directly (axe heading-order). -->
              <h2 class="rq-section-title" id="stakeholder-permissions-heading">Permissions</h2>
              <div class="permission-grid" role="group"
                   aria-labelledby="stakeholder-permissions-heading">
                <div class="permission-header"></div>
                <div class="permission-header">Edit</div>
                <div class="permission-header">Delete</div>
                <div class="permission-header">Grant</div>
                <div class="permission-header">Approve</div>
                @for (group of permissionGroups(); track group.entityType) {
                  <div class="permission-entity">{{ entityLabel(group.entityType) }}</div>
                  @for (type of permissionTypes; track type) {
                    <div class="permission-check">
                      @if (getPermission(group, type); as perm) {
                        <p-checkbox [formControl]="permissionControl(perm.key)" [binary]="true"
                                    [inputId]="'perm-' + perm.key"
                                    [attr.title]="permissionTitle(perm.key)"
                                    [attr.data-testid]="'stakeholder-perm-' + perm.key" />
                        @if (isOwnedFlagged(perm.key)) {
                          <!-- #75: covered as an owned delete by another permission; see the notes -->
                          <span class="owned-flag" aria-hidden="true"
                                [attr.data-testid]="'stakeholder-owned-' + perm.key">*</span>
                        }
                        <!--
                          Each checkbox needs its own name; the column header alone is not an
                          accessible name. Visually hidden so the grid still reads as a matrix.
                        -->
                        <label class="rq-visually-hidden" [attr.for]="'perm-' + perm.key">
                          {{ type }} {{ entityLabel(group.entityType) }}{{ permissionTitle(perm.key) ? ', ' + permissionTitle(perm.key) : '' }}
                        </label>
                      }
                    </div>
                  }
                }
              </div>
              @if (impliedNotes().length > 0) {
                <ul class="permission-notes" data-testid="stakeholder-implied-notes">
                  @for (note of impliedNotes(); track note) {
                    <li>{{ note }}</li>
                  }
                </ul>
              }
              @if (ownedNotes().length > 0) {
                <ul class="permission-notes" data-testid="stakeholder-owned-notes">
                  @for (note of ownedNotes(); track note) {
                    <li>* {{ note }}</li>
                  }
                </ul>
              }
              <!-- #75: what the grid can't show on its own -->
              <p class="permission-note" data-testid="stakeholder-permissions-about">
                {{ permissionsAbout }}
              </p>
              @if (hasDefinitionPermission()) {
                <!-- #264: say the risk where the permission is granted -->
                <p class="permission-note" data-testid="stakeholder-definition-risk">
                  {{ definitionRisk }}
                </p>
              }
            </div>
          }
        } @else {
          <app-field label="Name" controlId="name" [control]="detailsForm.controls.name"
                     [errorMessages]="nameErrors" [submitted]="submitted()">
            <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
                   [attr.maxlength]="nameMaxLength"
                   placeholder="Stakeholder name" data-testid="stakeholder-name" />
          </app-field>

          <app-field label="Description" controlId="text" [control]="detailsForm.controls.text" [divider]="false"
                     [submitted]="submitted()">
            <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.text" id="text" rows="4" appAutoGrow
                      placeholder="Description of this stakeholder"
                      data-testid="stakeholder-text"></textarea>
          </app-field>
          <app-terms-used [projectName]="projectName" [name]="detailsForm.controls.name.value" [text]="detailsForm.controls.text.value" />
        }
      </ng-template>

      <ng-template #goalsSection let-heading="heading">
        <app-relationship-section
          title="Goals" [showHeading]="heading"
          [items]="goals()" [headers]="['Name']"
          [canAdd]="canEditGoals() && stakeholderId != null"
          addLabel="Add Goal" addTestid="stakeholder-add-goal"
          removeTestid="stakeholder-remove-goal" rowTestid="stakeholder-goal-row" testid="stakeholder-goals"
          emptyText="No goals assigned."
          unsavedHint="Save the stakeholder's details first to add goals."
          [removeAriaLabel]="goalRemoveAria" [trackBy]="goalTrackBy"
          (add)="showGoalSelector = true" (remove)="onRemoveGoal($event)">
          <ng-template #row let-g>
            <td><a class="entity-link" [routerLink]="['/projects', projectName, 'goals', g.entityKey ?? g.id]">{{ g.name }}</a></td>
          </ng-template>
        </app-relationship-section>
      </ng-template>
    </div>
  `,
  styles: [`
    .readonly-field { color: var(--p-text-color); padding: 0.5rem 0; }
    .form-actions { margin-top: 1rem; }
    .permissions-section { grid-column: 1 / -1; margin-top: 0.5rem; }
    .permissions-section h2 { margin: 0 0 0.5rem 0; }
    .permission-grid { display: grid; grid-template-columns: 140px repeat(4, 64px); gap: 0.25rem 0.5rem; align-items: center; }
    .permission-header { font-weight: 600; font-size: 0.85rem; text-align: center; }
    .permission-entity { font-size: 0.9rem; }
    .permission-check { text-align: center; }
    .permission-note { margin: 0.5rem 0 0; font-size: 0.85rem; color: var(--p-text-muted-color); }
    .permission-notes { margin: 0.5rem 0 0; padding-left: 1.25rem; font-size: 0.85rem; }
    .owned-flag { margin-left: 0.15rem; font-weight: 600; }
    .section { margin-top: 1.5rem; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .section-header h3 { margin: 0; }
    .entity-link { cursor: pointer; color: var(--p-primary-color); text-decoration: underline; }
    .empty-text { color: var(--p-text-secondary-color); font-style: italic; }
  `]
})
export class StakeholderEditorComponent implements OnInit, OnDestroy, DirtyCheckable {
  isNew = signal(true);
  isUserType = signal(true);
  stakeholderName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.stakeholderName();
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
   * from the first frame, and the create path clears it as soon as it knows there is nothing to
   * load.
   */
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** #525: the stakeholder read answered 404 (deleted, or never existed). */
  notFound = signal(false);
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  saving = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  canDelete = computed(() => this.permissionService.canDelete('Stakeholder'));
  userOptions = signal<{ label: string; value: string }[]>([]);
  loadedUserDetails = signal<UserStakeholderDetails | null>(null);
  permissionGroups = signal<PermissionGroup[]>([]);
  goals = signal<EntityReferenceDto[]>([]);
  goalIds = computed(() => this.goals().map(g => g.id).filter((id): id is number => id != null));
  submitted = signal(false);

  showGoalSelector = false;
  @ViewChild(RelationshipSectionComponent) goalsSection?: RelationshipSectionComponent<EntityReferenceDto>;
  /** Accessible name for each goal's remove button. */
  goalRemoveAria = (g: EntityReferenceDto): string => 'Remove goal ' + g.name;
  /** Row identity for the goals list. */
  goalTrackBy = (g: EntityReferenceDto) => g.id;

  /** Column order of the permission matrix; was an inline array literal in the template. */
  // #501: Approve exists only on the reviewable types; other rows leave that cell empty.
  readonly permissionTypes = ['Edit', 'Delete', 'Grant', 'Approve'];

  /** Issue #75: what each permission implies and covers, and which Grant governs it. */
  readonly permissionRules = signal<StakeholderPermissionRules>(
    { implied: [], ownedDeletes: [], grantKeys: {} });
  /** The checked permission keys, kept in step with the grid. */
  private readonly checkedKeys = signal<ReadonlySet<string>>(new Set());

  /** #75: the general rules the grid can't show cell by cell. */
  readonly permissionsAbout = 'Deleting something also removes it from the goals, stories, use'
    + ' cases and relations it belongs to, and deletes what only it owned; a delete covered that'
    + ' way is marked * and explained above. Grant lets a person give or remove that row\'s'
    + ' permissions, but only ones they hold themselves.';

  /** "Scenario Edit is included with UseCase Edit: <reason>" for each implied permission in effect. */
  readonly impliedNotes = computed(() => {
    const checked = this.checkedKeys();
    const notes = new Set<string>();
    for (const rule of this.permissionRules().implied) {
      if (checked.has(rule.granted)) {
        notes.add(`${this.keyLabel(rule.implied)} is included with ${this.keyLabel(rule.granted)}: `
          + rule.reason);
      }
    }
    return [...notes];
  });

  /** One line per owned-delete note in effect, naming the deletes it covers. */
  readonly ownedNotes = computed(() => {
    const checked = this.checkedKeys();
    const byNote = new Map<string, string[]>();
    for (const rule of this.permissionRules().ownedDeletes) {
      if (checked.has(rule.granted) && !checked.has(rule.flagged)) {
        const labels = byNote.get(rule.note) ?? [];
        const label = this.keyLabel(rule.flagged);
        if (!labels.includes(label)) {
          labels.push(label);
        }
        byNote.set(rule.note, labels);
      }
    }
    return [...byNote.entries()].map(([note, labels]) => `${labels.join(', ')}: ${note}`);
  });

  /** #75: the permission is not granted, but another granted one deletes what it owns. */
  isOwnedFlagged(key: string): boolean {
    const checked = this.checkedKeys();
    return !checked.has(key) && this.permissionRules().ownedDeletes
      .some(rule => rule.flagged === key && checked.has(rule.granted));
  }

  /** Why a checkbox is disabled, or flagged; empty when it is neither. */
  permissionTitle(key: string): string {
    const impliers = this.activeImpliers(key);
    if (impliers.length > 0) {
      return 'included with ' + impliers.map(k => this.keyLabel(k)).join(', ');
    }
    if (!this.canGrant(key)) {
      const grantKey = this.permissionRules().grantKeys[key];
      return `you can't change this: it needs ${this.keyLabel(key)}`
        + (grantKey ? ` and ${this.keyLabel(grantKey)}` : '');
    }
    if (this.isOwnedFlagged(key)) {
      return 'deleted as owned items by another permission, see the notes';
    }
    return '';
  }

  /** "com.rreganjr.requel.project.UseCase[Edit]" as "UseCase Edit" (AI definitions for #264). */
  private keyLabel(key: string): string {
    const open = key.indexOf('[');
    const entity = key.substring(key.lastIndexOf('.', open) + 1, open);
    return `${this.entityLabel(entity)} ${key.substring(open + 1, key.length - 1)}`;
  }

  private activeImpliers(key: string): string[] {
    const checked = this.checkedKeys();
    return this.permissionRules().implied
      .filter(rule => rule.implied === key && checked.has(rule.granted))
      .map(rule => rule.granted);
  }

  /**
   * #75: the server lets the editor change a permission only when they hold it and the Grant
   * that governs it. Without the rules loaded, leave it to the server.
   */
  private canGrant(key: string): boolean {
    const grantKey = this.permissionRules().grantKeys[key];
    if (!grantKey) {
      return true;
    }
    return this.holds(key) && this.holds(grantKey);
  }

  private holds(key: string): boolean {
    const open = key.indexOf('[');
    const entity = key.substring(key.lastIndexOf('.', open) + 1, open);
    return this.permissionService.hasPermission(entity, key.substring(open + 1, key.length - 1));
  }

  /**
   * #75: tick what a ticked permission implies, then disable what is implied or not the editor's
   * to change. An implied permission whose implier is unticked stays ticked and becomes editable.
   */
  private applyPermissionRules(): void {
    const controls = this.permissionsForm.controls;
    const checked = new Set(Object.entries(controls).filter(([, c]) => c.value).map(([k]) => k));
    let added = true;
    while (added) {
      added = false;
      for (const rule of this.permissionRules().implied) {
        if (checked.has(rule.granted) && controls[rule.implied] && !checked.has(rule.implied)) {
          controls[rule.implied].setValue(true, { emitEvent: false });
          checked.add(rule.implied);
          added = true;
        }
      }
    }
    this.checkedKeys.set(checked);
    for (const [key, control] of Object.entries(controls)) {
      const locked = this.activeImpliers(key).length > 0 || !this.canGrant(key);
      if (locked && control.enabled) {
        control.disable({ emitEvent: false });
      } else if (!locked && control.disabled) {
        control.enable({ emitEvent: false });
      }
    }
  }

  /** Issue #264: what granting AssistantDefinition[Edit] lets someone do. */
  readonly definitionRisk = 'AI definitions: lets this person write the instructions the AI'
    + ' reviews follow in this project. ' + DEFINITION_RISK;

  /** True when the grid has the AssistantDefinition row (#264). */
  hasDefinitionPermission(): boolean {
    return this.permissionGroups().some(g => g.entityType === 'AssistantDefinition');
  }

  /** The grid's row label: AssistantDefinition reads as "AI definitions" (#264). */
  entityLabel(entityType: string): string {
    return entityType === 'AssistantDefinition' ? 'AI definitions' : entityType;
  }

  /** Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form for BOTH modes. The irrelevant half is disabled rather than
   * omitted: disabled controls are excluded from `value` and from validity, so one form can
   * drive the wizard's `[form]` binding whichever mode the route asked for, and `getRawValue`
   * still reaches whatever a mode needs.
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

  /**
   * One boolean control per permission key, rebuilt whenever the matrix loads. Keeping these in
   * a form rather than mutating `perm.checked` is what lets `hasUnsavedChanges()` be pure form
   * state instead of the old string-join comparison against `originalPermissionKeys`.
   */
  readonly permissionsForm = new FormRecord<FormControl<boolean>>({});

  readonly nameErrors = { required: 'A stakeholder needs a name.' };
  readonly usernameErrors = { required: 'Select a user.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  projectName = '';
  stakeholderId: number | null = null;
  /** #648: what the address names the item by; the id is known once a key has loaded. */
  private pageRef: ItemRef | null = null;
  private version: number | null = null;
  private readonly destroyRef = inject(DestroyRef);
  /** The stakeholder whose live updates are on. */
  private followedId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private stakeholderService: StakeholderService,
    private commandService: CommandService,
    private projectService: ProjectService,
    private permissionService: PermissionService,
    private confirmationService: ConfirmationService,
    private messageService: MessageService,
    private eventStreamService: EventStreamService,
    private announcer: AnnouncerService
  ) {}

  ngOnInit(): void {
    // #75: keep implied, flagged and locked checkboxes in step with what is ticked
    this.permissionsForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.applyPermissionRules());
    this.eventStreamService.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(e => this.onEvent(e));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      await this.permissionService.loadForProject(this.projectName);

      const idParam = params.get('stakeholderId') ?? '';
      if (idParam === 'new-user') {
        this.resetForCreate(true);
        this.loadUsers();
        this.loadPermissions([]);
      } else if (idParam === 'new-nonuser') {
        this.resetForCreate(false);
      } else {
        this.isNew.set(false);
        this.pageRef = itemRef(idParam);
        if (this.pageRef == null) {
          this.loading.set(false);
          this.notFound.set(true);
          return;
        }
        this.stakeholderId = typeof this.pageRef === 'number' ? this.pageRef : null;
        this.loadStakeholder();
      }
    });
  }

  private resetForCreate(isUser: boolean): void {
    this.isNew.set(true);
    this.isUserType.set(isUser);
    this.stakeholderId = null;
    this.version = null;
    this.wizardStep = 'details';
    this.submitted.set(false);
    this.goals.set([]);
    this.detailsForm.reset({ username: '', teamName: '', name: '', text: '' });
    this.applyMode(isUser);
    // Nothing to load, so resolve the gate (#185) - otherwise the create wizard sits behind the
    // skeleton forever and create becomes unreachable. Both create routes - new-user and
    // new-nonuser - come through here.
    this.loading.set(false);
    this.loadError.set(null);
  }

  /**
   * Permissions live in their own form, so dirtiness is either half. `detailsForm.dirty` alone
   * would miss a user who only ticked a permission box.
   */
  /** A cross-session update arrived while the form was dirty (#140): show the reload banner. */
  updateAvailable = signal(false);
  /** #648: the key the stakeholder is cited and linked by; shown under the title. */
  readonly entityKey = signal<string | null>(null);

  /** Discard local edits and re-apply the latest server state (from the update banner, #140). */
  async reloadFromExternalChange(): Promise<void> {
    this.updateAvailable.set(false);
    this.detailsForm.markAsPristine();
    // #660: ticked permissions are unsaved changes too; left dirty, they kept the reload out.
    this.permissionsForm.markAsPristine();
    await this.loadStakeholder(false);
    this.announcer.announce('Stakeholder reloaded.');
  }

  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty || this.permissionsForm.dirty;
  }

  /** Edit-mode Save: blocked on invalid, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.hasUnsavedChanges() && !this.saving();
  }

  /**
   * Enables the half of the form the current mode uses and disables the other, so a disabled
   * control's `required` cannot block Continue for a mode that does not show it.
   */
  private applyMode(isUser: boolean): void {
    const { username, teamName, name, text } = this.detailsForm.controls;
    if (isUser) {
      username.enable({ emitEvent: false });
      teamName.enable({ emitEvent: false });
      name.disable({ emitEvent: false });
      text.disable({ emitEvent: false });
    } else {
      username.disable({ emitEvent: false });
      teamName.disable({ emitEvent: false });
      name.enable({ emitEvent: false });
      text.enable({ emitEvent: false });
    }
  }

  /** The control backing one permission checkbox. */
  permissionControl(key: string): FormControl<boolean> {
    return this.permissionsForm.controls[key];
  }

  ngOnDestroy(): void {
    if (this.followedId != null) {
      void this.eventStreamService.removeSubscription('Stakeholder', this.followedId);
    }
  }

  /**
   * The users the create wizard can pick from. #390: these come from the project's
   * stakeholder-candidates, which needs Stakeholder Edit, not the admin-only user list - a
   * non-admin who manages stakeholders got "Failed to load users." and an empty picker.
   */
  private async loadUsers(): Promise<void> {
    try {
      const users = await this.stakeholderService.listCandidates(this.projectName);
      this.userOptions.set(users.map(u => ({ label: u.name || u.username, value: u.username })));
    } catch {
      this.showError('Failed to load users.');
    }
  }

  /**
   * Reads the stakeholder and applies it in two parts: server state always, form state only when
   * the user has nothing unsaved.
   *
   * This editor had no guard, so every caller - initial load, SSE refresh, 409 recovery - patched
   * over whatever the user was typing and then marked both forms pristine, leaving Save disabled
   * with nothing on screen explaining why (#185). The window here is unusually wide even before
   * the detail GET: `loadUsers()` and `loadPermissions()` are awaited *inside* this method, so on
   * the user-stakeholder path the form is on screen and typeable across three round trips.
   *
   * The check therefore sits after those awaits rather than immediately after the detail GET, so
   * it catches edits made at any point while the load was still running.
   *
   * `hasUnsavedChanges()` is `detailsForm.dirty || permissionsForm.dirty`, so a user who has only
   * ticked a permission box is protected too - which is why `loadPermissions()` moved inside the
   * guard. It rebuilds the checkbox controls from the server's key set, so running it over a
   * half-ticked matrix would silently revert the ticks.
   *
   * Unconditional, because none of it is user-editable state: `version` (holding a stale one
   * guarantees a 409 on the next save), the user/non-user mode and the enable/disable pattern that
   * follows from it, the goals table, `loadedUserDetails` (template display only), and the user
   * dropdown options. Skipping the goals table behind a dirty form is the stale-table trap #184
   * found in `actor-editor`. `stakeholderName` is the *persisted* name, so it moves with the form.
   */
  /** Re-run the initial load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadStakeholder();
  }

  /**
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for every
   *                 background caller - SSE refresh, post-save refetch and 409 recovery and the association refreshes - where
   *                 blanking the form the user is looking at would be worse than a stale moment,
   *                 and where a failure belongs in the inline message rather than in place of the
   *                 form. Mirrors `scenario-editor`.
   */
  private async loadStakeholder(skeleton = true): Promise<void> {
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const s = await this.stakeholderService.getStakeholder(this.projectName, this.stakeholderId ?? this.pageRef!);
      this.stakeholderId = s.id;
      // Server state, always.
      this.version = s.version;
      this.entityKey.set(s.entityKey ?? null);
      const isUser = s.type === 'user';
      this.isUserType.set(isUser);
      this.applyMode(isUser);
      this.goals.set(s.goals ?? []);
      if (s.userDetails) {
        this.loadedUserDetails.set(s.userDetails);
        // #390: the user can't change once the stakeholder exists (the select is disabled), so
        // show just this one rather than loading a list. #392: label it with the user's name, as the
        // create wizard does - the stakeholder name carries a " [username]" suffix.
        this.userOptions.set([{ label: userLabel(s.name, s.userDetails.username), value: s.userDetails.username }]);
      }

      // Form state, only when the user has nothing unsaved - in either form.
      if (!this.hasUnsavedChanges()) {
        this.stakeholderName.set(s.name);
        if (s.userDetails) {
          this.detailsForm.patchValue({
            username: s.userDetails.username,
            teamName: s.userDetails.teamName ?? '',
          }, { emitEvent: false });
          await this.loadPermissions(s.userDetails.permissionKeys);
        } else if (s.nonUserDetails) {
          this.detailsForm.patchValue({
            name: s.name,
            text: s.nonUserDetails.text,
          }, { emitEvent: false });
        }
        this.detailsForm.markAsPristine();
        this.permissionsForm.markAsPristine();
      }
    } catch (e) {
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load stakeholder.');
      } else {
        this.showError('Failed to load stakeholder.');
      }
    } finally {
      if (skeleton) {
        this.loading.set(false);
      }
    }
    if (this.stakeholderId) {
      this.follow(this.stakeholderId);
    }
  }

  /**
   * Live updates for the stakeholder on the page, and no longer for the one before it: opening
   * another stakeholder keeps this component (#660).
   */
  private follow(id: number): void {
    if (this.followedId === id) return;
    if (this.followedId != null) void this.eventStreamService.removeSubscription('Stakeholder', this.followedId);
    this.followedId = id;
    void this.eventStreamService.addSubscription('Stakeholder', id);
  }

  private onEvent(envelope: StreamEventEnvelope): void {
    if (envelope.targetType !== 'Stakeholder' || this.stakeholderId == null || envelope.targetId !== this.stakeholderId) return;
    if (envelope.eventType === 'TargetDeleted') {
      this.announcer.announce('This stakeholder was deleted in another session.');
      return;
    }
    const dirty = this.hasUnsavedChanges();
    void this.loadStakeholder(false);
    if (dirty) {
      this.updateAvailable.set(true);
      this.announcer.announce('This stakeholder was changed elsewhere. Your unsaved changes are preserved.');
    } else {
      this.announcer.announceThrottled('Stakeholder:' + this.stakeholderId, 'This stakeholder was updated.');
    }
  }

  canEditGoals(): boolean {
    return this.permissionService.canEdit('Goal');
  }

  async onGoalSelected(goal: EntityReferenceDto): Promise<void> {
    this.showGoalSelector = false;
    try {
      const result = await this.commandService.execute('AddGoalToGoalContainer', {
        projectName: this.projectName,
        goalContainerId: this.stakeholderId,
        goalId: goal.id,
        containerType: 'Stakeholder'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StakeholderDto | null);
        this.messageService.add({ severity: 'success', summary: 'Goal added', detail: 'Goal added.' });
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
        goalContainerId: this.stakeholderId,
        goalId: goal.id,
        containerType: 'Stakeholder'
      });
      if (result.success) {
        this.applyAssociationResult(result.entity as StakeholderDto | null);
        this.messageService.add({ severity: 'success', summary: 'Goal removed', detail: 'Goal removed.' });
        this.goalsSection?.announceRemoved(goal.name);
      } else {
        this.showError(result.error ?? 'Failed to remove goal.');
      }
    } catch {
      this.showError('Failed to remove goal.');
    }
  }

  /**
   * Apply the merged container an association command returns (#180). Add/RemoveGoalFromGoalContainer
   * end by merging the container — this stakeholder — so each returns it with its bumped `@Version`
   * and refreshed goals as `result.entity`. Taking both from the response removes the follow-up GET.
   *
   * Guarded on `version`: two associations can be in flight at once and resolve out of order; since
   * every merge increments `@Version`, a response older than what we hold would restore a stale
   * goals list, so we ignore it. A skipped version self-corrects through the next-save 409 path.
   *
   * Never touches the form, so an in-progress edit survives.
   */
  private applyAssociationResult(entity: StakeholderDto | null): void {
    if (!entity) {
      return;
    }
    if (this.version != null && entity.version <= this.version) {
      return;
    }
    this.version = entity.version;
    this.goals.set(entity.goals ?? []);
  }

  onGoalClick(goal: EntityReferenceDto): void {
    this.router.navigate(['/projects', this.projectName, 'goals', goal.entityKey ?? goal.id]);
  }

  private async loadPermissions(selectedKeys: string[]): Promise<void> {
    try {
      const [available, rules] = await Promise.all([
        this.stakeholderService.getAvailablePermissions(),
        // #75: without the rules the grid still works; the server enforces them on save
        this.stakeholderService.getPermissionRules()
          .catch(() => ({ implied: [], ownedDeletes: [], grantKeys: {} })),
      ]);
      this.permissionRules.set(rules);
      const selectedSet = new Set(selectedKeys);

      // Group by entity type
      const groupMap = new Map<string, { key: string; type: string; checked: boolean }[]>();
      for (const p of available) {
        let group = groupMap.get(p.entityType);
        if (!group) {
          group = [];
          groupMap.set(p.entityType, group);
        }
        group.push({ key: p.permissionKey, type: p.permissionType, checked: selectedSet.has(p.permissionKey) });
      }

      const groups: PermissionGroup[] = [...groupMap.entries()]
          .map(([entityType, permissions]) => ({ entityType, permissions }))
          .sort((a, b) => a.entityType.localeCompare(b.entityType));
      this.permissionGroups.set(groups);

      // Rebuild the checkbox controls to match, then mark the whole set pristine: loading is
      // not a user edit, and leaving it dirty would arm the unsaved-changes guard on open.
      for (const key of Object.keys(this.permissionsForm.controls)) {
        this.permissionsForm.removeControl(key, { emitEvent: false });
      }
      for (const perm of groups.flatMap(g => g.permissions)) {
        this.permissionsForm.addControl(
          perm.key,
          new FormControl(perm.checked, { nonNullable: true }),
          { emitEvent: false }
        );
      }
      this.applyPermissionRules();
      this.permissionsForm.markAsPristine();
    } catch {
      this.showError('Failed to load permissions.');
    }
  }

  getPermission(group: PermissionGroup, type: string): { key: string; type: string; checked: boolean } | null {
    return group.permissions.find(p => p.type === type) ?? null;
  }

  getSelectedPermissionKeys(): string[] {
    return Object.entries(this.permissionsForm.controls)
        .filter(([, control]) => control.value)
        .map(([key]) => key);
  }

  /**
   * Runs the commit for the wizard's current step. Only Details talks to the API; the Goals
   * step's associations commit through the selector as the user works.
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

  /** Done on the last step: the stakeholder is already saved, so just go to it. */
  onWizardFinished(): void {
    if (this.stakeholderId != null) {
      this.router.navigate(['..', this.entityKey() ?? this.stakeholderId], { relativeTo: this.route });
    } else {
      this.onBack();
    }
  }

  /**
   * Issues whichever save command the mode calls for and, on success, adopts the id and
   * version from the response.
   *
   * The two commands are not symmetric: `EditUserStakeholder` is keyed by `username` and takes
   * no id, while `EditNonUserStakeholder` takes `stakeholderId` once one exists. That is why
   * the payload is built per branch rather than shared.
   *
   * Note this no longer navigates on create. The old code routed away the moment a new
   * stakeholder saved, which is exactly what made Goals unreachable until a second visit -
   * the wizard captures the id instead and moves to step 2.
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    this.saving.set(true);
    this.showError(null);
    clearServerErrors(this.detailsForm);
    try {
      const raw = this.detailsForm.getRawValue();
      const isUser = this.isUserType();

      const input: Record<string, unknown> = isUser
        ? {
            projectName: this.projectName,
            username: raw.username,
            teamName: raw.teamName || null,
            permissionKeys: this.getSelectedPermissionKeys(),
          }
        : {
            projectName: this.projectName,
            name: raw.name,
            text: raw.text,
          };
      if (!isUser && this.stakeholderId != null) input['stakeholderId'] = this.stakeholderId;
      if (this.version != null) input['version'] = this.version;

      const command = isUser ? 'EditUserStakeholder' : 'EditNonUserStakeholder';
      const result = await this.commandService.execute(command, input);
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        if (unresolved.length) {
          this.showError(unresolved.join(SEPARATOR));
        }
        return result;
      }

      const wasCreate = this.stakeholderId == null;
      if (wasCreate) {
        this.projectService.notifyTreeChanged();
      }

      const saved = result.entity as StakeholderDto | null;
      if (saved) {
        this.stakeholderId = saved.id;
        this.version = saved.version;
        this.entityKey.set(saved.entityKey ?? null);
        this.stakeholderName.set(saved.name);
      }
      this.detailsForm.markAsPristine();
      this.permissionsForm.markAsPristine();

      // #276: if this save changed permissions, re-fetch our own rather than waiting for the SSE
      // event to come back round — the acting session should not lag the ones it notified. Only
      // EditUserStakeholder carries permissionKeys; the non-user branch cannot change anyone's
      // access. Cheap and idempotent: a no-op when nothing is loaded.
      if (isUser) {
        await this.permissionService.refresh();
        // #75: the editor's own grants may have changed what they can change
        this.applyPermissionRules();
      }
      this.messageService.add({ severity: 'success', summary: 'Saved', detail: 'Stakeholder saved.' });

      if (wasCreate && this.stakeholderId != null) {
        await this.loadStakeholder(false);
      }
      return result;
    } catch {
      return {
        success: false,
        entityType: 'Stakeholder',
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
    if (!isStaleVersion(result) || this.stakeholderId == null) {
      return false;
    }
    await this.loadStakeholder(false);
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
