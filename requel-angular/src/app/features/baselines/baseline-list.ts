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
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { BaselineService } from '../../core/baseline.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { BASELINE_TRIGGER_LABELS, BaselineDto, RestoreBaselineResultDto } from '../../models/baseline';
import { RestoreOverDialogComponent } from './restore-over-dialog';

/** A baseline with how it was taken in words, which the table shows and filters by. */
type BaselineRow = BaselineDto & { takenAs: string };

/** What the name dialog is for. */
type NameDialog = { mode: 'take' } | { mode: 'rename'; baseline: BaselineDto } | { mode: 'restore'; baseline: BaselineDto };

/**
 * #500: a project's baselines, newest first. Take one, rename, delete, download, restore one as a
 * new project or (#610) over this one, compare one with now, or select two and compare them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-baseline-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, SubmitErrorComponent, AppTagComponent, RestoreOverDialogComponent,
    ButtonModule, DialogModule, InputTextModule, ConfirmDialogModule, FormsModule, DatePipe],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Baselines" layout="open" [fill]="true" [showSearch]="false"
                   description="A baseline is a stored copy of the project. Named ones are kept until deleted; automatic ones are kept for a while, then pruned.">
      <p-button actions label="Compare" icon="pi pi-arrows-h" severity="secondary" [outlined]="true"
                data-testid="baseline-compare"
                [disabled]="selected().length !== 2" (onClick)="compareSelected()"
                [attr.title]="selected().length !== 2 ? 'Select two baselines to compare' : null" />
      @if (canEdit()) {
        <p-button actions label="Take baseline" icon="pi pi-camera" data-testid="baseline-take"
                  (onClick)="openDialog({ mode: 'take' })" />
      }
      <app-submit-error [message]="errorMessage()" testid="baseline-action-error" />
      <div role="status">
        @if (restored(); as r) {
          <div class="restored" data-testid="baseline-restored">
            <p>{{ projectName }} is restored to {{ r.label }}. To undo it, restore the newest
              <strong>Before restore</strong> baseline over the project.</p>
            @if (r.result.skippedStakeholders.length) {
              <p data-testid="baseline-restored-skipped">Left out, because they no longer have an account:
                {{ r.result.skippedStakeholders.join(', ') }}.</p>
            }
            @for (links of r.result.droppedStakeholderLinks; track $index) {
              <p data-testid="baseline-restored-dropped">{{ links.stakeholder }} isn't a stakeholder now, so
                the link to {{ links.goals.join(', ') }} wasn't restored.</p>
            }
          </div>
        }
      </div>

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['baseline', 'baselines']"
                      [value]="baselines()" [columns]="columns" [loading]="loading()"
                      [loadError]="loadError()" (retry)="load()"
                      [globalFilterFields]="['name', 'takenAs', 'createdBy']"
                      [selectable]="true" (selectionChange)="selected.set($event)"
                      [rowSelectLabel]="rowLabel" [rowLabel]="rowName" [rowClickable]="false" [rowActions]="rowActions"
                      actionsAriaLabel="Baseline actions" testid="baseline" rowTestid="baseline-row"
                      emptyIcon="pi-camera" emptyTitle="No baselines yet"
                      [emptyMessage]="canEdit() ? 'Take one to keep this version of the project.' : 'None have been taken.'" />
    </app-list-page>

    @if (dialog(); as d) {
      <p-dialog [visible]="true" (visibleChange)="!$event && closeDialog()" [modal]="true" [focusOnShow]="true"
                [header]="dialogTitle(d)" closeAriaLabel="Close" [style]="{ width: '30rem' }">
        <form (ngSubmit)="submitDialog(d)" data-testid="baseline-dialog">
          <app-submit-error [message]="dialogError()" testid="baseline-dialog-error" />
          <div class="field">
            <label for="baseline-name">{{ d.mode === 'restore' ? 'New project name' : 'Name' }}</label>
            <input id="baseline-name" name="baselineName" pInputText [(ngModel)]="dialogName"
                   [attr.placeholder]="d.mode === 'restore' ? restorePlaceholder(d.baseline) : null"
                   data-testid="baseline-name" maxlength="255" />
            @if (d.mode === 'restore') {
              <small class="hint">Leave empty for "{{ restorePlaceholder(d.baseline) }}". The project itself isn't changed.</small>
            }
          </div>
          <div class="dialog-actions">
            <p-button label="Cancel" [text]="true" type="button" (onClick)="closeDialog()" />
            <p-button [label]="dialogAction(d)" type="submit" [loading]="working()" data-testid="baseline-dialog-submit" />
          </div>
        </form>
      </p-dialog>
    }
    @if (restoringOver(); as b) {
      <app-restore-over-dialog [projectName]="projectName" [baseline]="b"
                               (restored)="onRestoredOver(b, $event)" (cancelled)="restoringOver.set(null)" />
    }
    @if (confirming()) {
      <p-confirmDialog />
    }

    <ng-template #nameCell let-b>
      <div class="name-cell"><span class="rq-icon-tile" aria-hidden="true"><i [class]="icon"></i></span>
      @if (b.name) {
        <span data-testid="baseline-name-cell">{{ b.name }}</span>
      } @else {
        <app-tag tone="neutral" label="Automatic" data-testid="baseline-automatic" />
      }
      </div>
    </ng-template>
    <ng-template #byCell let-b>{{ b.createdBy ?? 'Requel' }}</ng-template>
    <ng-template #whenCell let-b>{{ b.createdAt | date:'medium' }}</ng-template>
    <ng-template #sizeCell let-b>{{ size(b.sizeBytes) }}</ng-template>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .name-cell { display: flex; align-items: center; gap: var(--rq-space-3); }
    .restored {
      margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4); border-radius: var(--rq-radius-md);
      background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg);
    }
    .restored p { margin: 0; }
    .restored p + p { margin-top: var(--rq-space-2); }
    .hint { color: var(--p-text-secondary-color); margin: 0 0 var(--rq-space-3); }
    .field { display: flex; flex-direction: column; gap: var(--rq-space-1); margin-bottom: var(--rq-space-3); }
    .field label { font-weight: 600; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: var(--rq-space-2); }
  `],
})
export class BaselineListComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(BaselineService);
  private readonly permissionService = inject(PermissionService);
  private readonly projectService = inject(ProjectService);
  private readonly confirmationService = inject(ConfirmationService);

  /** #632: the filter text and page, kept in the URL. They stay in the server's order, newest first. */
  readonly list = listState('baselines');
  readonly icon = ENTITY_ICONS['Baseline'];
  projectName = '';
  readonly baselines = signal<BaselineRow[]>([]);
  readonly selected = signal<BaselineDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Why the last download or delete failed. */
  readonly errorMessage = signal<string | null>(null);
  readonly dialog = signal<NameDialog | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly working = signal(false);
  readonly confirming = signal(false);
  /** #610: the baseline being restored over the project. */
  readonly restoringOver = signal<BaselineDto | null>(null);
  /** #610: what the last restore over the project did. */
  readonly restored = signal<{ label: string; result: RestoreBaselineResultDto } | null>(null);
  /** #610: it deletes what the project holds, so it needs what deleting the project does. */
  readonly canRestoreOver = signal(false);
  dialogName = '';

  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));

  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<{ $implicit: BaselineRow }>;
  @ViewChild('byCell', { static: true }) byCell!: TemplateRef<{ $implicit: BaselineRow }>;
  @ViewChild('whenCell', { static: true }) whenCell!: TemplateRef<{ $implicit: BaselineRow }>;
  @ViewChild('sizeCell', { static: true }) sizeCell!: TemplateRef<{ $implicit: BaselineRow }>;
  columns: DataTableColumn<BaselineRow>[] = [];

  readonly rowActions: RowAction<BaselineDto>[] = [
    { label: 'Compare with now', icon: 'pi pi-arrows-h', command: b => this.compareWithNow(b) },
    { label: 'Download XML', icon: 'pi pi-download', command: b => void this.download(b) },
    { label: 'Rename', icon: 'pi pi-pencil', command: b => this.openDialog({ mode: 'rename', baseline: b }),
      visible: () => this.canEdit() },
    { label: 'Restore as new project', icon: 'pi pi-history',
      command: b => this.openDialog({ mode: 'restore', baseline: b }),
      visible: () => this.permissionService.canCreateProjects },
    { label: 'Restore over this project', icon: 'pi pi-replay', command: b => this.openRestoreOver(b),
      visible: () => this.canRestoreOver() },
    { label: 'Delete', icon: 'pi pi-trash', command: b => this.confirmDelete(b), visible: () => this.canEdit() },
  ];

  readonly rowLabel = (b: BaselineDto): string => `Select baseline ${this.label(b)}`;
  readonly rowName = (b: BaselineDto): string => this.label(b);

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.columns = [
      { field: 'name', header: 'Baseline', cellTemplate: this.nameCell },
      { field: 'takenAs', header: 'Taken' },
      { field: 'createdBy', header: 'By', cellTemplate: this.byCell },
      { field: 'createdAt', header: 'When', cellTemplate: this.whenCell },
      { field: 'sizeBytes', header: 'Size', cellTemplate: this.sizeCell },
    ];
    void this.permissionService.loadForProject(this.projectName);
    void this.loadProject();
    void this.load();
  }

  /** The project says whether the user may delete it, which covers administrators too. */
  private async loadProject(): Promise<void> {
    try {
      this.canRestoreOver.set((await this.projectService.getProject(this.projectName)).canDelete);
    } catch {
      this.canRestoreOver.set(false);
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.errorMessage.set(null);
    try {
      this.baselines.set((await this.service.list(this.projectName))
        .map(b => ({ ...b, takenAs: BASELINE_TRIGGER_LABELS[b.trigger] ?? b.trigger })));
      this.selected.set([]);
    } catch {
      this.loadError.set('Failed to load baselines.');
    } finally {
      this.loading.set(false);
    }
  }

  size(bytes: number): string {
    return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`;
  }

  /** The baseline's name, or when it was taken. */
  label(b: BaselineDto): string {
    return b.name ?? new Date(b.createdAt).toLocaleString();
  }

  restorePlaceholder(b: BaselineDto): string {
    return `${this.projectName} (${b.name ?? 'baseline ' + b.createdAt.slice(0, 10)})`;
  }

  /** Two selected: the older one is `from`. */
  compareSelected(): void {
    const [a, b] = [...this.selected()].sort((x, y) => x.createdAt.localeCompare(y.createdAt) || x.id - y.id);
    if (!a || !b) return;
    void this.router.navigate(['/projects', this.projectName, 'baselines', 'compare'],
      { queryParams: { from: a.id, to: b.id } });
  }

  compareWithNow(b: BaselineDto): void {
    void this.router.navigate(['/projects', this.projectName, 'baselines', 'compare'],
      { queryParams: { from: b.id, to: 'now' } });
  }

  async download(b: BaselineDto): Promise<void> {
    this.errorMessage.set(null);
    try {
      const blob = await this.service.download(this.projectName, b.id);
      const safe = `${this.projectName}-${b.name ?? b.createdAt.slice(0, 16)}`.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safe}.xml`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Revoke later: revoking at once can cut the download off before the browser copies it.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      this.errorMessage.set('Failed to download the baseline.');
    }
  }

  openDialog(d: NameDialog): void {
    this.dialogName = d.mode === 'rename' ? (d.baseline.name ?? '') : '';
    this.dialogError.set(null);
    this.dialog.set(d);
  }

  openRestoreOver(b: BaselineDto): void {
    this.restored.set(null);
    this.restoringOver.set(b);
  }

  async onRestoredOver(b: BaselineDto, result: RestoreBaselineResultDto): Promise<void> {
    this.restoringOver.set(null);
    this.restored.set({ label: this.label(b), result });
    if (result.restoredParts.includes('STAKEHOLDERS')) {
      void this.permissionService.loadForProject(this.projectName);
    }
    await this.load();
  }

  closeDialog(): void {
    this.dialog.set(null);
  }

  dialogTitle(d: NameDialog): string {
    switch (d.mode) {
      case 'take': return 'Take a baseline';
      case 'rename': return d.baseline.name ? 'Rename baseline' : 'Name baseline';
      case 'restore': return 'Restore as a new project';
    }
  }

  dialogAction(d: NameDialog): string {
    return d.mode === 'take' ? 'Take baseline' : d.mode === 'rename' ? 'Save' : 'Restore';
  }

  async submitDialog(d: NameDialog): Promise<void> {
    const name = this.dialogName.trim();
    if (d.mode !== 'restore' && !name) {
      this.dialogError.set('Name is required.');
      return;
    }
    this.working.set(true);
    this.dialogError.set(null);
    try {
      const result = d.mode === 'take' ? await this.service.take(this.projectName, name)
        : d.mode === 'rename' ? await this.service.rename(this.projectName, d.baseline.id, name)
          : await this.service.restore(this.projectName, d.baseline.id, name);
      if (!result.success) {
        this.dialogError.set(result.error ?? 'That did not work.');
        return;
      }
      this.dialog.set(null);
      if (d.mode === 'restore') {
        const project = result.entity as { name?: string } | null;
        if (project?.name) {
          void this.router.navigate(['/projects', project.name]);
          return;
        }
      }
      await this.load();
    } finally {
      this.working.set(false);
    }
  }

  confirmDelete(b: BaselineDto): void {
    // The dialog is only rendered while confirming (closed, Optimus UI leaves an unnamed alertdialog
    // host, which axe flags), so ask once it has rendered and subscribed.
    this.confirming.set(true);
    setTimeout(() => this.confirmationService.confirm({
      header: 'Delete baseline?',
      message: `Delete "${this.label(b)}"? The project itself isn't changed. This can't be undone.`,
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => void this.delete(b),
      reject: () => this.confirming.set(false),
    }));
  }

  private async delete(b: BaselineDto): Promise<void> {
    this.confirming.set(false);
    this.errorMessage.set(null);
    const result = await this.service.delete(this.projectName, b.id);
    if (!result.success) {
      this.errorMessage.set(result.error ?? 'Failed to delete the baseline.');
      return;
    }
    await this.load();
  }
}
