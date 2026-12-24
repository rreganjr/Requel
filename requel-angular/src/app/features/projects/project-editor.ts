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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { CommandService, isNetworkError } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { TagSelectorComponent } from '../../shared/tag-selector';
import { LoadingStateComponent } from '../../shared/loading-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { CommandResult } from '../../models/command';
import { AutoGrowDirective } from '../../shared/auto-grow';

/** Joins page-level violations that resolved to no control. */
const SEPARATOR = '; ';

/** Edits a project's details and tags, at `/projects/:name/edit`. Creating one is NewProjectComponent (#619). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-editor',
  standalone: true,
  imports: [AutoGrowDirective, PageHeaderComponent, AppCardComponent, ReactiveFormsModule,
            InputText, TextareaModule, ButtonModule, SelectModule, MessageModule, SubmitErrorComponent,
            TagSelectorComponent, LoadingStateComponent, ErrorStateComponent,
            AppFieldComponent, AppFieldControlDirective],
  template: `
    <div class="project-editor" data-testid="project-editor">
      <div class="page-header">
        <app-page-header [title]="'Project: ' + originalName()" />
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
      } @else {
        <app-card>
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

          <div class="actions">
            <p-button label="Save" icon="pi pi-check" data-testid="project-save"
                      [loading]="saving()" [disabled]="!canSave()" (onClick)="onSave()" />
            <p-button label="Cancel" icon="pi pi-times" severity="secondary" data-testid="project-cancel"
                      (onClick)="onCancel()" [outlined]="true" />
          </div>
        </app-card>

        <app-tag-selector [projectName]="originalName()" entityType="Project" [entityId]="tagEntityId()"
                          [canEdit]="canEdit()" />
      }
    </div>

  `,
  styles: [`
    .project-editor { max-width: 800px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--rq-space-2); margin-bottom: 1rem; }
    .actions { display: flex; gap: 0.5rem; }
  `]
})
export class ProjectEditorComponent implements OnInit, DirtyCheckable {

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
   * The details form. Replaces the template-driven `NgForm` and its three `ngModel`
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

  // Organization dropdown
  readonly organizations = signal<OrganizationDto[]>([]);
  readonly orgOptions = computed(() =>
    this.organizations().map(org => ({ label: org.name, value: org }))
  );

  private readonly destroyRef = inject(DestroyRef);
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

  /** Re-run the last attempted load; wired to the error state's (retry) output. */
  retryLoad(): void {
    void this.loadProject(this.lastNameParam);
  }

  private async loadProject(nameParam: string | null): Promise<void> {
    this.lastNameParam = nameParam;
    this.showError(null);
    this.successMessage.set(null);
    this.loadError.set(null);
    this.loading.set(true);

    try {
      if (nameParam) {
        const [project] = await Promise.all([
          this.projectService.getProject(nameParam),
          this.permissionService.loadForProject(nameParam)
        ]);
        this.populateForm(project);
      }
    } catch (err: unknown) {
      // Previously uncaught: a failed load left a blank form with no feedback.
      // Surface a retryable error state instead.
      this.loadError.set(err instanceof Error ? err.message : 'Failed to load project.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Issues `EditProject` and, on success, adopts version/name. {@link onSave} does the navigating. */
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
        projectName: this.originalName(),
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
