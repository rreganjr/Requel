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
  ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnInit, signal, effect, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppCardComponent } from '../../shared/app-card';
import { ActivatedRoute, Router } from '@angular/router';
import { DirtyCheckable } from '../../core/dirty-check.guard';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { isNetworkError, refusalMessage } from '../../core/command.service';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ReportGeneratorDto, hasParameters } from '../../models/report';
import { ReportService, isInProject, runFailure } from '../../core/report.service';
import { isNotFound } from '../../core/http-errors';
import { returnToList } from '../../shared/list-return';
import { PermissionService } from '../../core/permission.service';
import { FileUploadButtonComponent } from '../../shared/file-upload-button';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { applyCommandErrors, clearServerErrors } from '../../shared/form-errors';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { EntityEditorBodyDirective, EntityEditorComponent, EntityEditorState } from '../../shared/entity-editor';
import { ItemRef, itemRef } from '../../shared/entity-routes';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { returnFocus } from '../../shared/return-focus';
import { ReportRunDrawerComponent } from './report-run-drawer';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-report-editor',
  standalone: true,
  imports: [
    EntityEditorComponent,
    EntityEditorBodyDirective,
    AppCardComponent,
    ReactiveFormsModule,
    ButtonModule,
    InputText,
    TextareaModule,
    ConfirmDialogModule,
    FileUploadButtonComponent,
    AppFieldComponent,
    AppFieldControlDirective,
    SubmitErrorComponent,
    ReportRunDrawerComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="report-editor" data-testid="report-editor">
      <app-entity-editor [entityKey]="isNew() ? null : entityKey()" [title]="isNew() ? 'New report template' : reportName()"
                         entityLabel="Report" [state]="editorState()" [loadError]="loadError()"
                         [listLink]="['/projects', projectName, 'reports']"
                         [saveError]="errorMessage()" [saveRetryable]="retryable()" saveErrorTestid="report-error"
                         [projectName]="projectName" entityType="ReportGenerator" [entityId]="reportId()"
                         [showAnnotations]="!isNew()" [showSources]="false" testid="report-editor"
                         (retryLoad)="retryLoad()" (retrySave)="onSave()">
        <ng-container ngProjectAs="[actions]">
          <p-button label="Reports" icon="pi pi-list" severity="secondary" data-testid="report-back"
                    [outlined]="true" (onClick)="onBack()" />
          @if (!isNew() && canDelete()) {
            <p-button label="Delete" icon="pi pi-trash" severity="danger" data-testid="report-delete"
                      [outlined]="true" (onClick)="onDelete()" />
          }
          @if (!isNew()) {
            <!-- #636: as on the list: a report with parameters asks for them, one without downloads at once. -->
            @if (configurable()) {
              <p-button label="Configure run" icon="pi pi-sliders-h" data-testid="report-run"
                        [outlined]="true" (onClick)="onRun()" />
            } @else {
              <p-button #runButton label="Run & download" icon="pi pi-download" data-testid="report-run"
                        [outlined]="true" (onClick)="onRun()" [loading]="running()" />
            }
          }
        </ng-container>
        <ng-container ngProjectAs="[status]">
          <app-submit-error class="run-error" heading="Report generation failed" [message]="runError()" testid="report-run-failed"
                            [retryable]="true" retryLabel="Try again" (retry)="onRun()" />
          @if (!isNew() && form.dirty) {
            <p class="rq-strip saved-note" data-testid="report-saved-note">A run uses the saved template, without your unsaved changes.</p>
          }
        </ng-container>
        <ng-template rqEditorBody>
        <app-card>
          <form [formGroup]="form" (ngSubmit)="onSave()">
            <!-- controlId "name" / "text": ReportEditorPage and BaseListPage's default
                 readySelector locate #name and #text, so those ids stay stable. -->
            <app-field
              label="Name"
              controlId="name"
              [control]="form.controls.name"
              [submitted]="submitted()"
            >
              <input
                id="name"
                pInputText
                appFieldControl
                formControlName="name"
                [attr.maxlength]="nameMaxLength"
                placeholder="Template name"
              />
            </app-field>

            @if (report()?.builtinKey) {
              <p class="bundled-hint" data-testid="report-bundled-hint">
                Bundled generator: it renders the current bundled template. Saving new template
                text detaches it, and from then on your text is what renders.
              </p>
            }
            <app-field
              label="XSLT Template"
              controlId="text"
              [control]="form.controls.text"
              [submitted]="submitted()"
              [divider]="false"
            >
              <div class="xslt-field">
                <textarea
                  id="text"
                  pTextarea
                  appFieldControl
                  formControlName="text"
                  rows="20"
                  placeholder="Paste XSLT stylesheet here..."
                  class="xslt-textarea"
                ></textarea>
                <div class="upload-row">
                  <app-file-upload-button label="Upload XSLT" [outlined]="true" size="small"
                                          accept=".xsl,.xslt,.xml" (fileSelected)="onFileUpload($event)" />
                  <span class="upload-hint">Upload a .xsl/.xslt file to replace the template text.</span>
                </div>
              </div>
            </app-field>

            <div class="form-actions">
              <p-button
                type="submit"
                label="Save"
                icon="pi pi-check"
                data-testid="report-save"
                [loading]="saving()"
                [disabled]="form.invalid || form.pristine || saving()"
              />
            </div>
          </form>
        </app-card>
        </ng-template>
      </app-entity-editor>
    </div>

    @if (configuring(); as r) {
      <app-report-run-drawer [projectName]="projectName" [report]="r" [unsaved]="form.dirty" (closed)="configuring.set(null)" />
    }

    <p-confirmDialog />
  `,
  styles: [`
    /* The local .form-grid (140px label column) is gone; app-field owns the rows now. */
    .xslt-field { display: flex; flex-direction: column; gap: var(--rq-space-2); }
    .xslt-textarea { width: 100%; font-family: monospace; font-size: var(--rq-font-size-xs); }
    app-field input { width: 100%; }
    .upload-row { display: flex; align-items: center; gap: var(--rq-space-3); }
    .upload-hint { font-size: var(--rq-font-size-xs); color: var(--p-text-secondary-color); }
    .bundled-hint { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-3); }
    .run-error:has(*), .saved-note { margin-bottom: var(--rq-space-4); }
    .saved-note { margin-top: 0; }
    .form-actions { margin-block: var(--rq-space-4) var(--rq-space-6); }
  `]
})
export class ReportEditorComponent implements OnInit, DirtyCheckable {
  report = signal<ReportGeneratorDto | null>(null);
  reportName = signal('');
  /** #486: the breadcrumb and tab title follow this entity's current name (a rename, a rewrite). */
  private readonly artifactName = inject(ArtifactNameService);
  private readonly leafNameSync = effect(() => {
    const name = this.reportName();
    if (name && !this.isNew()) {
      this.artifactName.set(name);
    }
  });
  reportId = signal<number | null>(null);
  saving = signal(false);
  submitted = signal(false);
  running = signal(false);
  /** #636: why the last run from here failed; one with parameters says so in the drawer. */
  readonly runError = signal<string | null>(null);
  /** The saved report whose run is being configured in the drawer. */
  readonly configuring = signal<ReportGeneratorDto | null>(null);
  readonly configurable = computed(() => hasParameters(this.report() ?? {}));
  errorMessage = signal<string | null>(null);
  retryable = signal(false);
  /**
   * #185. The edit form renders only once the detail GET resolves, so there is no window in which
   * a user can type into a form the load is about to reset. Starts true: an edit route is loading
   * from the first frame, and the create path clears it synchronously in ngOnInit.
   */
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** #525: the read answered 404 (deleted, or never existed), or the address names no report. */
  notFound = signal(false);
  /** #648: the key the report is cited and linked by; shown under the title. */
  readonly entityKey = computed(() => this.report()?.entityKey ?? null);
  readonly editorState = computed<EntityEditorState>(() =>
    this.notFound() ? 'not-found' : this.loading() ? 'loading' : this.loadError() ? 'error' : 'ready');
  private lastReportRef: ItemRef | null = null;

  /**
   * Mirrors the backend `@Size(max = ValidationLimits.ARTIFACT_NAME_MAX)` (#171). Bound with
   * `[attr.maxlength]` rather than `maxlength` on purpose: Angular's MaxLengthValidator directive
   * matches `[maxlength][formControl]`, so the plain binding would register a SECOND maxlength
   * validator on top of the one in the form definition. `attr.` sets the HTML attribute only, which
   * is all that is wanted here — the browser stops the typing, the form owns the validation.
   */
  readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;

  /** `text` has no maxLength: it is `@Lob` server-side, so there is no bound to mirror. */
  readonly form = new FormGroup({
    name: new FormControl('', {
      validators: [Validators.required, Validators.maxLength(ARTIFACT_NAME_MAX_LENGTH)],
      nonNullable: true,
    }),
    text: new FormControl('', { nonNullable: true }),
  });

  projectName = '';
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('ReportGenerator'));
  canDelete = computed(() => this.permissionService.canDelete('ReportGenerator'));

  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly runButton = viewChild('runButton', { read: ElementRef<HTMLElement> });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reportService: ReportService,
    private permissionService: PermissionService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  isNew(): boolean {
    return this.reportId() === null;
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      this.projectName = params.get('name') ?? '';
      this.runError.set(null);
      this.configuring.set(null);
      const idParam = params.get('reportId');
      const newIsNew = !idParam || idParam === 'new';

      // Reset the form synchronously for the new-report path BEFORE the
      // loadForProject await. Otherwise typing during the yield would later
      // be clobbered by the reset. See term-editor.ts for the same pattern.
      if (newIsNew) {
        this.reportId.set(null);
        this.submitted.set(false);
        this.form.reset({ name: '', text: '' });
        // Nothing to load, so resolve the gate synchronously (#185) - otherwise the create form
        // would sit behind the skeleton forever. Same reason the reset above is synchronous.
        this.loading.set(false);
        this.loadError.set(null);
      }

      await this.permissionService.loadForProject(this.projectName);

      if (!newIsNew) {
        const ref = itemRef(idParam);
        if (ref == null) {
          this.loading.set(false);
          this.notFound.set(true);
          return;
        }
        await this.loadReport(ref);
      }
    });
  }

  /** Derived from the form, so there is no change-tracker to keep in step (#132). */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /**
   * Reads the report and applies it in two parts: server state always, form state only when the
   * user has nothing unsaved.
   *
   * The patch/`markAsPristine()` pair used to run unconditionally. `page.goto()` on the edit route
   * returns long before this fetch does, so anything typed in that gap was silently discarded and
   * the form went back to pristine - Save then stayed disabled with no explanation (#185).
   * `ngOnInit`'s create path already resets synchronously to dodge exactly this; the edit path had
   * no equivalent. The check sits after the await on purpose, so it catches edits made while the
   * request was still in flight.
   *
   * `reportName` is the *persisted* name - it titles the page, names the download, and is quoted
   * in the delete confirmation - so it moves only with the form, matching `goal-editor`.
   * `submitted` likewise: clearing it would hide validation errors the user is looking at.
   */
  /** Re-run the last attempted load; wired to the error state's (retry) output. */
  retryLoad(): void {
    if (this.lastReportRef != null) {
      void this.loadReport(this.lastReportRef);
    }
  }

  /**
   * @param skeleton show the loading skeleton and the retryable error state. Suppressed for the
   *                 post-save refetch, where blanking the form the user is looking at would be
   *                 worse than a stale moment, and where a failure belongs in the inline message
   *                 rather than in place of the form. Mirrors `scenario-editor`.
   */
  private async loadReport(ref: ItemRef, skeleton = true): Promise<void> {
    this.lastReportRef = ref;
    if (skeleton) {
      this.loading.set(true);
      this.loadError.set(null);
      this.notFound.set(false);
    }
    try {
      const r = await this.reportService.getReport(this.projectName, ref);
      this.report.set(r);
      this.reportId.set(r.id);
      if (!this.hasUnsavedChanges()) {
        this.reportName.set(r.name);
        this.form.patchValue({ name: r.name, text: r.text ?? '' });
        this.form.markAsPristine();
        this.submitted.set(false);
      }
    } catch (e) {
      if (skeleton && isNotFound(e)) {
        this.notFound.set(true);
      } else if (skeleton) {
        this.loadError.set('Failed to load the report.');
      } else {
        this.errorMessage.set('Failed to load the report.');
      }
    } finally {
      if (skeleton) {
        this.loading.set(false);
      }
    }
  }

  async onSave(): Promise<void> {
    this.submitted.set(true);
    // Before the validity check, not after: a `server` error from the previous attempt
    // makes its control invalid, so leaving the clear until later meant a second save
    // bailed out here and never ran — the form was stuck at that value with Save
    // disabled and no way to retry. Clearing first re-validates against the client
    // rules only, and lets the server have another say.
    clearServerErrors(this.form);

    if (this.form.invalid) {
      // Replaces the imperative `if (!this.name.trim())` check and its page-level
      // "Document name is required." message — `required` renders under the field now.
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);
    this.retryable.set(false);

    const { name, text } = this.form.getRawValue();
    const trimmedName = name.trim();
    const result = await this.reportService.saveReport(
      // '' clears; null would leave the text as it is (#316).
      this.projectName, this.reportId(), trimmedName, text
    );
    this.saving.set(false);

    if (result.success) {
      // It was about the template as it was.
      this.runError.set(null);
      this.messageService.add({ severity: 'success', summary: 'Report template saved', life: 3000 });
      const saved = result.entity as ReportGeneratorDto | null;
      if (this.isNew() && saved?.id) {
        this.form.patchValue({ name: trimmedName });
        this.form.markAsPristine();
        this.router.navigate(['/projects', this.projectName, 'reports', saved.entityKey ?? saved.id], { replaceUrl: true });
      } else {
        // Mark pristine BEFORE the refetch. The load method only adopts server state into the
        // form when the form has nothing unsaved (#185), and what was "unsaved" a moment ago is
        // exactly what we just persisted - leaving it dirty would make the reload skip its own
        // result, so Save stayed enabled on a freshly saved form. Same ordering scenario-editor
        // uses around its post-save refetch.
        this.form.markAsPristine();
        await this.loadReport(this.reportId()!, false);
      }
      return;
    }

    const unresolved = applyCommandErrors(this.form, result.violations);
    this.retryable.set(isNetworkError(result));
    if (unresolved.length) {
      this.errorMessage.set(unresolved.join(SEPARATOR));
    } else if (!result.violations?.length) {
      this.errorMessage.set(result.error ?? 'Save failed.');
    }
  }

  onDelete(): void {
    this.confirmationService.confirm({
      message: `Delete report "${this.reportName()}"? This cannot be undone.`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',
      accept: async () => {
        const result = await this.reportService.deleteReport(this.projectName, this.reportId()!);
        if (result.success) {
          this.messageService.add({ severity: 'success', summary: 'Report deleted', life: 3000 });
          returnToList(this.router, this.projectName, 'reports');
        } else {
          this.errorMessage.set(refusalMessage(result, 'Delete failed.'));
        }
      }
    });
  }

  /**
   * Runs the saved template (#636): what is typed here and not saved stays as it is, and isn't in the report. The
   * file still comes when another page of the project is open by then, and not when the project was left.
   */
  async onRun(): Promise<void> {
    const [report, project] = [this.report(), this.projectName];
    if (!report || this.running()) return;
    this.runError.set(null);
    if (hasParameters(report)) {
      this.configuring.set(report);
      return;
    }
    this.running.set(true);
    try {
      const generated = await this.reportService.generate(project, report);
      if (this.destroyRef.destroyed ? isInProject(this.router, project) : project === this.projectName) this.reportService.save(generated);
    } catch (e) {
      if (this.reportId() === report.id) this.runError.set(runFailure(e, report.name));
    } finally {
      this.running.set(false);
      if (!this.destroyRef.destroyed) returnFocus(() => this.runButton()?.nativeElement.querySelector('button'), this.injector);
    }
  }

  /**
   * Replacing the template from a file is a user edit, so the control is marked dirty
   * explicitly — `patchValue` does not do it, and without this Save would stay disabled
   * after an upload.
   */
  onFileUpload(file: File): void {
    const reader = new FileReader();
    reader.onload = () => {
      this.form.controls.text.setValue(reader.result as string);
      this.form.controls.text.markAsDirty();
      if (!this.form.controls.name.value) {
        this.form.controls.name.setValue(file.name.replace(/\.[^.]+$/, ''));
        this.form.controls.name.markAsDirty();
      }
    };
    reader.readAsText(file);
  }

  onBack(): void {
    returnToList(this.router, this.projectName, 'reports');
  }
}

/**
 * Separator for several command-level messages sharing the one page-level banner.
 * Semicolons, not spaces: two sentence fragments run together ("Email is invalid Phone
 * is required") read as one broken sentence. This is the separator the pre-#132 code
 * used and e2e/account.e2e.ts asserts.
 */
const SEPARATOR = '; ';
