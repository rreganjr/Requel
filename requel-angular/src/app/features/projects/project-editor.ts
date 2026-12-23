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
import { Component, OnInit, signal, computed, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PageHeaderComponent } from '../../shared/page-header';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Router } from '@angular/router';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { MessageModule } from '@openng/optimus-ui/message';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { ProjectDto } from '../../models/project';
import { OrganizationDto } from '../../models/user';
import { ProjectService } from '../../core/project.service';
import { UserService } from '../../core/user.service';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DomainService } from '../../core/domain.service';
import { DomainSummaryDto } from '../../models/domain';
import { CommandService, isNetworkError } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { DocumentImportService } from '../../core/document-import.service';
import { TagSelectorComponent } from '../../shared/tag-selector';
import { LoadingStateComponent } from '../../shared/loading-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import {
  AppFormWizardComponent,
  AppWizardStepComponent,
  WizardCommitRequest,
} from '../../shared/app-form-wizard';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { CommandResult } from '../../models/command';
import { AutoGrowDirective } from '../../shared/auto-grow';

/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-editor',
  standalone: true,
  imports: [AutoGrowDirective, PageHeaderComponent, AppCardComponent, NgTemplateOutlet, ReactiveFormsModule,
            InputText, TextareaModule, ButtonModule, SelectModule, MessageModule, SubmitErrorComponent,
            TagSelectorComponent, LoadingStateComponent, ErrorStateComponent,
            AppFieldComponent, AppFieldControlDirective,
            AppFormWizardComponent, AppWizardStepComponent, FormsModule, CheckboxModule],
  template: `
    <div class="project-editor" data-testid="project-editor">
      <div class="page-header">
        <app-page-header [title]="isNew() ? 'New Project' : 'Project: ' + originalName()" />
        <div class="page-actions">
          @if (!isNew()) {
            <p-button icon="pi pi-download" label="Export" [outlined]="true"
                      severity="secondary" size="small" data-testid="project-export"
                      (onClick)="onExport()" />
          }
        </div>
      </div>

      <app-submit-error [message]="errorMessage()" testid="project-error" [retryable]="retryable()" (retry)="onSave()" />
      <div role="status" aria-live="polite">
        @if (successMessage()) {
          <p-message severity="success" [text]="successMessage()!" />
        }
      </div>

      @if (loading()) {
        <app-card>
          <app-loading-state label="Loading project…" [lines]="4" testid="project-editor-loading" />
        </app-card>
      } @else if (loadError()) {
        <app-error-state [message]="loadError()!" testid="project-editor-load-error"
                         (retry)="retryLoad()" />
      } @else if (isNew()) {
        <!--
          Create runs as a wizard (#173) so Tags is reachable before the first save. Project is
          the odd one of the five: it is not created inside an existing project, so step 2 has
          no parent context to inherit - the tag selector keys off the project this wizard is
          in the middle of creating, which is why it cannot render until step 1 commits.
        -->
        <app-form-wizard
          [(activeKey)]="wizardStep"
          navLabel="New project steps"
          (stepCommit)="onStepCommit($event)"
          (cancelled)="onCancel()"
          (finished)="onWizardFinished()"
          data-testid="project-wizard"
        >
          <app-wizard-step key="details" label="Details" helper="Name, organization, description"
                           [form]="detailsForm">
            <ng-template>
              <ng-container [ngTemplateOutlet]="detailsFields" />
            </ng-template>
          </app-wizard-step>

          @if (domainChoices().length > 0) {
            <!-- #516: shown only when the server has domains to offer -->
            <app-wizard-step key="domains" label="Domains" helper="Start from a kind of project"
                             [optional]="true">
              <ng-template>
                <p class="hint">A domain adds the goals, actors, stories and glossary terms most
                  projects of its kind need, and asks questions (as open issues) whose answers add
                  more. Choose any that fit; you can add one later from the project overview.</p>
                <ul class="domain-choices">
                  @for (d of domainChoices(); track d.key) {
                    <li>
                      <p-checkbox [binary]="true" [inputId]="'project-domain-' + d.key"
                                  [ngModel]="checkedDomains().has(d.key)"
                                  (ngModelChange)="toggleDomain(d.key, $event)"
                                  [attr.data-testid]="'project-domain-' + d.key" />
                      <label [for]="'project-domain-' + d.key">{{ d.name }}</label>
                      @if (d.description) {
                        <p class="domain-description">{{ d.description }}</p>
                      }
                    </li>
                  }
                </ul>
              </ng-template>
            </app-wizard-step>
          }

          <app-wizard-step key="tags" label="Tags" helper="Categorise this project"
                           [optional]="true">
            <ng-template>
              <ng-container [ngTemplateOutlet]="tagsSection" />
            </ng-template>
          </app-wizard-step>

          @if (ideaAvailable()) {
            <!-- #511: shown only when the server can draft from an idea -->
            <app-wizard-step key="idea" label="Start from an idea" helper="Draft requirements with AI"
                             [optional]="true">
              <ng-template>
                <p class="hint">Describe what the project is for in a few sentences, and Requel's AI
                  assistant drafts the goals, stories, actors, use cases and glossary terms it implies
                  for you to review. Leave it empty to start with an empty project.</p>
                <app-field label="Your idea" controlId="project-idea" [control]="ideaControl" [divider]="false">
                  <textarea appFieldControl pTextarea [formControl]="ideaControl" id="project-idea"
                            rows="6" data-testid="project-idea"
                            placeholder="Who it's for, what they need to do, and why"></textarea>
                </app-field>
              </ng-template>
            </app-wizard-step>
          }
        </app-form-wizard>
      } @else {
        <app-card>
          <ng-container [ngTemplateOutlet]="detailsFields" />

          <div class="actions">
            <p-button label="Save" icon="pi pi-check" data-testid="project-save"
                      [loading]="saving()" [disabled]="!canSave()" (onClick)="onSave()" />
            <p-button label="Cancel" icon="pi pi-times" severity="secondary" data-testid="project-cancel"
                      (onClick)="onCancel()" [outlined]="true" />
          </div>
        </app-card>

        <ng-container [ngTemplateOutlet]="tagsSection" />
      }

      <!--
        Shared bodies, used by both the wizard step and the edit view so the two cannot drift.
        Controls bind [formControl], not formControlName: these are projected into the wizard,
        where formControlName would look for a parent formGroup that is not there.
      -->
      <ng-template #detailsFields>
        <app-field label="Project Name" controlId="name" [control]="detailsForm.controls.name"
                   [errorMessages]="nameErrors" [submitted]="submitted()">
          <input appFieldControl pInputText [formControl]="detailsForm.controls.name" id="name"
                 [attr.maxlength]="nameMaxLength"
                 placeholder="Project name" data-testid="project-name" />
        </app-field>

        <app-field label="Organization" controlId="projectOrgInput"
                   [control]="detailsForm.controls.organization" [submitted]="submitted()">
          <p-select appFieldControl inputId="projectOrgInput" data-testid="project-org"
                    [formControl]="detailsForm.controls.organization"
                    [options]="orgOptions()" optionLabel="label" optionValue="value"
                    [editable]="true" placeholder="Select or type organization" />
        </app-field>

        <app-field label="Description" controlId="description" [control]="detailsForm.controls.description"
                   [divider]="false" [submitted]="submitted()">
          <textarea appFieldControl pTextarea [formControl]="detailsForm.controls.description" id="description"
                    rows="4" appAutoGrow data-testid="project-description"></textarea>
        </app-field>
      </ng-template>

      <ng-template #tagsSection>
        @if (tagEntityId() != null) {
          <app-tag-selector
            [projectName]="originalName()"
            entityType="Project"
            [entityId]="tagEntityId()"
            [canEdit]="canEdit()" />
        } @else {
          <p class="empty-text">Save the project's details first to add tags.</p>
        }
      </ng-template>
    </div>

  `,
  styles: [`
    .project-editor { max-width: 800px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--rq-space-2); margin-bottom: 1rem; }
    .empty-text { color: var(--p-text-muted-color); font-style: italic; }
    .hint { color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-3); }
    .domain-choices { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column;
      gap: var(--rq-space-3); }
    .domain-choices li { display: grid; grid-template-columns: auto 1fr; column-gap: var(--rq-space-2);
      align-items: center; }
    .domain-choices label { font-weight: 600; }
    .domain-description { grid-column: 2; margin: 0; color: var(--p-text-secondary-color); }
    .actions { display: flex; gap: 0.5rem; }
  `]
})
export class ProjectEditorComponent implements OnInit, DirtyCheckable {

  readonly isNew = signal(true);
  readonly submitted = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));
  readonly tagEntityId = signal<number | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly retryable = signal(false);
  /** Sets the inline submit error and, by default, marks it non-retryable. */
  private showError(message: string | null): void {
    this.errorMessage.set(message);
    this.retryable.set(false);
  }
  readonly successMessage = signal<string | null>(null);
  // Load failures are tracked separately from save/inline errors so the
  // retryable error state replaces the form only when the initial load fails.
  readonly loadError = signal<string | null>(null);
  readonly originalName = signal('');
  private projectVersion: number | null = null;
  private lastNameParam: string | null = null;

  /** Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /**
   * Details step / edit form. Replaces the template-driven `NgForm` and its three `ngModel`
   * bindings, which is also what retires the `setTimeout(() => markAsPristine())` after load -
   * `reset()`/`patchValue()` settle synchronously.
   *
   * `organization` holds either an `OrganizationDto` (picked from the list) or a raw string
   * (typed into the editable select). `onSave` splits those into `organizationId` /
   * `organizationName`, so one control backs two DTO fields; `applyCommandErrors`' shared alias
   * routes `organizationId`/`organizationName` violations back to this control (#176).
   */
  readonly detailsForm = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    organization: new FormControl<OrganizationDto | string | null>(null),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly nameErrors = { required: 'A project needs a name.' };

  /** Active wizard step key, two-way bound to `app-form-wizard`. */
  wizardStep = 'details';

  // Organization dropdown
  readonly organizations = signal<OrganizationDto[]>([]);
  readonly orgOptions = computed(() =>
    this.organizations().map(org => ({ label: org.name, value: org }))
  );

  private readonly destroyRef = inject(DestroyRef);
  private readonly importService = inject(DocumentImportService);

  /** #516: the loaded, shown domains offered on the Domains step, and the ones checked. */
  readonly domainChoices = signal<DomainSummaryDto[]>([]);
  readonly checkedDomains = signal<ReadonlySet<string>>(new Set());
  private readonly domainService = inject(DomainService);

  /** #511: the optional "Start from an idea" step, shown when the server can draft from one. */
  readonly ideaAvailable = signal(false);
  readonly ideaControl = new FormControl('', { nonNullable: true });
  /** What the idea step did, for {@link onWizardFinished}. */
  private ideaOutcome: { sessionId?: number; idea?: string; error?: string } | null = null;
  /** #609: the idea step's start, while it runs; Done waits for it. */
  private ideaStarting: Promise<void> | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private projectService: ProjectService,
    private userService: UserService,
    private commandService: CommandService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    // Load orgs once
    this.userService.listOrganizations().then(orgs => this.organizations.set(orgs));

    // React to route param changes (handles sidebar project clicks)
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      // Leaving a dirty editor is handled uniformly by dirtyCheckGuard
      // (CanDeactivate). The old in-editor "Save & Switch" flow was removed with
      // the #154 route move — nothing navigates editor→editor anymore.
      this.loadProject(params.get('name'));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.detailsForm.dirty;
  }

  /** Edit-mode Save: blocked on invalid, unchanged, or in-flight. */
  canSave(): boolean {
    return this.detailsForm.valid && this.detailsForm.dirty && !this.saving();
  }

  /** #511: whether a new project could start from an idea; any failure hides the step. */
  private async loadIdeaAvailability(): Promise<void> {
    try {
      this.ideaAvailable.set((await this.importService.serverAvailability('PROPOSE')).available);
    } catch {
      this.ideaAvailable.set(false);
    }
  }

  /** Re-run the last attempted load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadProject(this.lastNameParam);
  }

  private async loadProject(nameParam: string | null): Promise<void> {
    const newIsNew = nameParam === 'new' || !nameParam;
    this.isNew.set(newIsNew);
    this.lastNameParam = nameParam;
    this.showError(null);
    this.successMessage.set(null);
    this.loadError.set(null);
    this.loading.set(true);

    try {
      if (!newIsNew && nameParam) {
        const [project] = await Promise.all([
          this.projectService.getProject(nameParam),
          this.permissionService.loadForProject(nameParam)
        ]);
        this.populateForm(project);
      } else {
        this.projectVersion = null;
        this.tagEntityId.set(null);
        this.originalName.set('');
        this.ideaControl.reset('');
        this.ideaOutcome = null;
        void this.loadIdeaAvailability();
        this.checkedDomains.set(new Set());
        void this.loadDomainChoices();
        this.wizardStep = 'details';
        this.submitted.set(false);
        this.detailsForm.reset({ name: '', organization: null, description: '' });
      }
    } catch (err: unknown) {
      // Previously uncaught: a failed load left a blank form with no feedback.
      // Surface a retryable error state instead.
      this.loadError.set(err instanceof Error ? err.message : 'Failed to load project.');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Runs the commit for the wizard's current step. Only Details talks to the API - the Tags
   * step commits through `app-tag-selector` as the user works, and `AssignTag` mutates the Tag
   * rather than the project, so it does not spend the project's version (verified in #158 and
   * re-confirmed in doc/work/2.0/173-create-flow-wizards-plan.md §2). Project is the one wizard of the
   * five whose second step needs no version handling at all.
   */
  async onStepCommit(request: WizardCommitRequest): Promise<void> {
    if (request.step.key === 'idea') {
      await this.startIdea(request);
      return;
    }
    if (request.step.key === 'domains') {
      await this.addDomains(request);
      return;
    }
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
    request.fail(result.error ?? 'Save failed.');
  }

  /**
   * Done on the last step: the project exists, so route to it by its saved name - or, #511, to
   * the review of the requirements drafted from the idea, or to the import page with the idea and
   * why its draft could not start.
   */
  async onWizardFinished(): Promise<void> {
    const name = this.originalName();
    if (!name) {
      this.onCancel();
      return;
    }
    // #609: Done could run before the idea's draft had started, which opened the overview and
    // left the draft to be found by chance. Wait for it; failing that, find the project's draft.
    await this.ideaStarting;
    let idea = this.ideaOutcome;
    this.ideaOutcome = null;
    if (idea == null && this.ideaControl.value.trim()) {
      const drafts = await this.importService.list(name).catch(() => []);
      const draft = drafts.find(d => d.mode === 'PROPOSE');
      if (draft) idea = { sessionId: draft.id };
    }
    if (idea?.sessionId != null) {
      void this.router.navigate(['/projects', name, 'imports', idea.sessionId]);
    } else if (idea?.error) {
      void this.router.navigate(['/projects', name, 'imports'], {
        queryParams: { mode: 'idea' },
        state: { idea: idea.idea, error: idea.error },
      });
    } else {
      void this.router.navigate(['/projects', name]);
    }
  }

  /** #516: check or uncheck a domain on the Domains step. */
  toggleDomain(key: string, checked: boolean): void {
    const next = new Set(this.checkedDomains());
    if (checked) {
      next.add(key);
    } else {
      next.delete(key);
    }
    this.checkedDomains.set(next);
  }

  /** #516: the domains a new project could start from; any failure hides the step. */
  private async loadDomainChoices(): Promise<void> {
    try {
      this.domainChoices.set((await this.domainService.list()).filter(d => !d.hidden));
    } catch {
      this.domainChoices.set([]);
    }
  }

  /**
   * #516: the Domains step's commit: AddDomain for each checked domain, in the list's order. One
   * that fails is reported and the others still apply; committing again leaves the added ones as
   * they are (the server reports them unchanged).
   */
  private async addDomains(request: WizardCommitRequest): Promise<void> {
    const name = this.originalName();
    const keys = this.domainChoices().map(d => d.key).filter(k => this.checkedDomains().has(k));
    if (!name || keys.length === 0) {
      request.complete();
      return;
    }
    const failed: string[] = [];
    for (const key of keys) {
      try {
        const result = await this.domainService.add(name, key);
        if (!result.success) {
          failed.push(`${key}: ${result.error ?? 'not added'}`);
        }
      } catch {
        failed.push(`${key}: not added`);
      }
    }
    if (failed.length > 0) {
      request.fail('Some domains were not added. ' + failed.join('; '));
      return;
    }
    request.complete();
  }

  /**
   * #511: the idea step's commit. An empty idea skips it. Otherwise the draft starts in the
   * project just created, titled with its name; a refusal doesn't hold the wizard (the project
   * exists), it hands the idea to the import page with the reason.
   */
  private startIdea(request: WizardCommitRequest): Promise<void> {
    this.ideaStarting = this.doStartIdea(request).finally(() => { this.ideaStarting = null; });
    return this.ideaStarting;
  }

  private async doStartIdea(request: WizardCommitRequest): Promise<void> {
    const idea = this.ideaControl.value.trim();
    const name = this.originalName();
    if (!idea || !name) {
      request.complete();
      return;
    }
    let error: string;
    try {
      const result = await this.importService.startIdea(name, name, idea);
      if (result.success && result.entity) {
        this.ideaOutcome = { sessionId: result.entity.id };
        request.complete();
        return;
      }
      error = result.error ?? 'The draft could not start.';
    } catch {
      error = 'The draft could not start.';
    }
    this.ideaOutcome = { idea, error };
    request.complete();
  }

  /**
   * Issues `EditProject` and, on success, adopts version/name.
   *
   * Deliberately does NOT navigate. The old create path routed to `/projects/{name}` the moment
   * the project saved, which is what made Tags unreachable without a second visit - and here it
   * also destroyed the wizard, since the route param is the project identity. The wizard keeps
   * the component alive and lets `onWizardFinished` do the navigating.
   */
  private async saveDetails(): Promise<CommandResult<unknown>> {
    this.saving.set(true);
    this.showError(null);
    this.successMessage.set(null);
    clearServerErrors(this.detailsForm);

    try {
      const { name, organization, description } = this.detailsForm.getRawValue();
      // Resolve organization: object = existing org by id, string = new org by name.
      const orgId = typeof organization === 'object' && organization ? organization.id : null;
      // No organization selected sends organizationName '' - the server reads null as "leave it
      // as it is" on update, so '' is what clears it (#316).
      const orgName = typeof organization === 'string' && organization
        ? organization
        : (orgId == null ? '' : null);

      const input: Record<string, unknown> = {
        version: this.projectVersion,
        projectName: this.isNew() ? null : this.originalName(),
        name,
        // '' clears; null would leave the description as it is (#316).
        description,
        organizationId: orgId,
        organizationName: orgName,
      };

      const result = await this.commandService.execute('EditProject', input);
      if (!result.success) {
        const unresolved = applyCommandErrors(this.detailsForm, result.violations);
        this.showError(
          unresolved.length ? unresolved.join(SEPARATOR) : (result.error ?? 'Save failed.')
        );
        this.retryable.set(isNetworkError(result));
        return result;
      }

      this.successMessage.set('Project saved successfully.');
      const saved = result.entity as ProjectDto | null;
      if (saved) {
        this.projectVersion = saved.version;
        this.tagEntityId.set(saved.id);
      }
      this.originalName.set(name);
      this.detailsForm.markAsPristine();
      return result;
    } catch (err: unknown) {
      return {
        success: false,
        entityType: 'Project',
        entity: null,
        error: err instanceof Error ? err.message : 'Save failed.',
        violations: null,
      };
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * Edit-mode Save. Renaming changes the route identity, so a successful rename
   * navigates to the editor at the new name.
   */
  async onSave(): Promise<void> {
    this.submitted.set(true);
    if (this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      return;
    }

    const previousName = this.originalName();
    const result = await this.saveDetails();
    if (!result.success) {
      return;
    }
    const name = this.detailsForm.controls.name.value;
    if (name !== previousName) {
      try {
        await this.router.navigate(['/projects', name, 'edit']);
      } catch (err: unknown) {
        // The save succeeded; only the route change failed. Report it rather than rejecting
        // out of onSave - the original code had this navigation inside its try/catch and
        // relied on that, so letting it escape would be a behaviour change.
        this.showError(
          err instanceof Error ? `Saved, but navigation failed: ${err.message}` : 'Saved, but navigation failed.'
        );
      }
    }
  }

  async onExport(): Promise<void> {
    const projectName = this.originalName();
    if (!projectName) {
      return;
    }
    try {
      // Fetch via HttpClient so the AuthInterceptor adds the JWT Bearer header.
      // A plain window.open() of the export URL would issue an unauthenticated
      // navigation and the JWT-protected endpoint would return 401 with no
      // Content-Disposition, so no download would ever fire.
      const blob = await this.projectService.downloadProjectXml(projectName);
      const sanitized = projectName.replace(/[^a-zA-Z0-9._-]/g, '_');
      this.triggerBlobDownload(blob, `${sanitized}.xml`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to export project';
      this.showError(`Export failed: ${message}`);
    }
  }

  private triggerBlobDownload(blob: Blob, filename: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Defer revocation. Setting timeout=0 (or revoking synchronously) is a
    // common bug: Chromium fires the download's "begin" event almost
    // immediately, but it hasn't necessarily copied the blob bytes yet.
    // Revoking too soon yields a captured download with an empty body
    // (Playwright's download.saveAs() then writes a 0-byte file). FileSaver.js
    // uses 40s for the same reason; 60s is a comfortable upper bound for any
    // realistic export size and gets GC'd on navigation either way.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  }

  onCancel(): void {
    this.router.navigate(['/projects']);
  }

  private populateForm(project: ProjectDto): void {
    this.tagEntityId.set(project.id);
    this.projectVersion = project.version;
    this.originalName.set(project.name);
    // Match loaded org name to an OrganizationDto from the dropdown list
    const matchedOrg = this.organizations().find(o => o.name === project.organizationName);
    this.detailsForm.reset({
      name: project.name,
      organization: matchedOrg ?? project.organizationName ?? null,
      description: project.description ?? '',
    });
  }

}
