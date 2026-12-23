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
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { BaselineService } from '../../core/baseline.service';
import { PermissionService } from '../../core/permission.service';
import { BASELINE_TRIGGER_LABELS, BaselineDto } from '../../models/baseline';

/** What the name dialog is for. */
type NameDialog = { mode: 'take' } | { mode: 'rename'; baseline: BaselineDto } | { mode: 'restore'; baseline: BaselineDto };

/**
 * #500: a project's baselines, newest first. Take one, rename, delete, download, restore one as a
 * new project, compare one with now, or select two and compare them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-baseline-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, SubmitErrorComponent, LoadingStateComponent, AppTagComponent,
    ButtonModule, DialogModule, InputTextModule, ConfirmDialogModule, FormsModule, DatePipe],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Baselines" [eyebrow]="projectName" [showSearch]="false">
      <div actions class="actions">
        <p-button label="Compare" icon="pi pi-arrows-h" [outlined]="true" data-testid="baseline-compare"
                  [disabled]="selected().length !== 2" (onClick)="compareSelected()"
                  [attr.title]="selected().length !== 2 ? 'Select two baselines to compare' : null" />
        @if (canEdit()) {
          <p-button label="Take baseline" icon="pi pi-camera" data-testid="baseline-take"
                    (onClick)="openDialog({ mode: 'take' })" />
        }
      </div>

      <p class="hint">
        A baseline is a stored copy of the project. Named ones are kept until deleted; daily and
        before-import ones are kept for a while, then pruned.
      </p>
      <app-submit-error [message]="errorMessage()" testid="baseline-error" [retryable]="loadFailed()" (retry)="load()" />

      @if (loading()) {
        <app-loading-state testid="baseline-loading" />
      } @else {
        <app-data-table [value]="baselines()" [columns]="columns" [showToolbar]="false" [paginator]="true"
                        [selectable]="true" (selectionChange)="selected.set($event)"
                        [rowSelectLabel]="rowLabel" [rowClickable]="false" [rowActions]="rowActions"
                        actionsAriaLabel="Baseline actions" testid="baseline-table" rowTestid="baseline-row"
                        emptyIcon="pi pi-camera" emptyTitle="No baselines yet"
                        [emptyMessage]="canEdit() ? 'Take one to keep this version of the project.' : 'None have been taken.'" />
      }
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
    @if (confirming()) {
      <p-confirmDialog />
    }

    <ng-template #nameCell let-b>
      @if (b.name) {
        <span data-testid="baseline-name-cell">{{ b.name }}</span>
      } @else {
        <app-tag tone="neutral" label="Automatic" data-testid="baseline-automatic" />
      }
    </ng-template>
    <ng-template #triggerCell let-b>{{ triggerLabel(b) }}</ng-template>
    <ng-template #byCell let-b>{{ b.createdBy ?? 'Requel' }}</ng-template>
    <ng-template #whenCell let-b>{{ b.createdAt | date:'medium' }}</ng-template>
    <ng-template #sizeCell let-b>{{ size(b.sizeBytes) }}</ng-template>
  `,
  styles: [`
    :host { display: block; }
    .actions { display: flex; gap: var(--rq-space-2); flex-wrap: wrap; }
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
  private readonly confirmationService = inject(ConfirmationService);

  projectName = '';
  readonly baselines = signal<BaselineDto[]>([]);
  readonly selected = signal<BaselineDto[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly dialog = signal<NameDialog | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly working = signal(false);
  readonly confirming = signal(false);
  dialogName = '';

  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));

  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<{ $implicit: BaselineDto }>;
  @ViewChild('triggerCell', { static: true }) triggerCell!: TemplateRef<{ $implicit: BaselineDto }>;
  @ViewChild('byCell', { static: true }) byCell!: TemplateRef<{ $implicit: BaselineDto }>;
  @ViewChild('whenCell', { static: true }) whenCell!: TemplateRef<{ $implicit: BaselineDto }>;
  @ViewChild('sizeCell', { static: true }) sizeCell!: TemplateRef<{ $implicit: BaselineDto }>;
  columns: DataTableColumn<BaselineDto>[] = [];

  readonly rowActions: RowAction<BaselineDto>[] = [
    { label: 'Compare with now', icon: 'pi pi-arrows-h', command: b => this.compareWithNow(b) },
    { label: 'Download XML', icon: 'pi pi-download', command: b => void this.download(b) },
    { label: 'Rename', icon: 'pi pi-pencil', command: b => this.openDialog({ mode: 'rename', baseline: b }),
      visible: () => this.canEdit() },
    { label: 'Restore as new project', icon: 'pi pi-history',
      command: b => this.openDialog({ mode: 'restore', baseline: b }),
      visible: () => this.permissionService.canCreateProjects },
    { label: 'Delete', icon: 'pi pi-trash', command: b => this.confirmDelete(b), visible: () => this.canEdit() },
  ];

  readonly rowLabel = (b: BaselineDto): string => `Select baseline ${this.label(b)}`;

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.columns = [
      { field: 'name', header: 'Name', cellTemplate: this.nameCell },
      { field: 'trigger', header: 'Taken', cellTemplate: this.triggerCell },
      { field: 'createdBy', header: 'By', cellTemplate: this.byCell },
      { field: 'createdAt', header: 'When', cellTemplate: this.whenCell },
      { field: 'sizeBytes', header: 'Size', cellTemplate: this.sizeCell },
    ];
    void this.permissionService.loadForProject(this.projectName);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.errorMessage.set(null);
    try {
      this.baselines.set(await this.service.list(this.projectName));
      this.selected.set([]);
    } catch {
      this.loadFailed.set(true);
      this.errorMessage.set('Failed to load baselines.');
    } finally {
      this.loading.set(false);
    }
  }

  triggerLabel(b: BaselineDto): string {
    return BASELINE_TRIGGER_LABELS[b.trigger] ?? b.trigger;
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
