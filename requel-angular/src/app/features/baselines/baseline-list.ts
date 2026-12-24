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
  ChangeDetectionStrategy, Component, ElementRef, Injector, LOCALE_ID, OnInit, TemplateRef, ViewChild, afterNextRender,
  computed, inject, signal, viewChild,
} from '@angular/core';
import { DatePipe, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { Confirmation, ConfirmationService } from '@openng/optimus-ui/api';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { FileUploadButtonComponent } from '../../shared/file-upload-button';
import { BaselineService } from '../../core/baseline.service';
import { safeFileStem, saveBlob } from '../../core/download';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { QueryPatch, QueryStateService } from '../../core/query-state.service';
import { CommandResult } from '../../models/command';
import {
  BASELINE_TRIGGER_LABELS, BaselineDto, BaselineHistoryImportDto, RestoreBaselineResultDto, baselineTitle,
} from '../../models/baseline';
import { BaselineChoice, BaselineComparePanelComponent, ComparisonSide } from './baseline-compare-panel';
import { RestoreOverDialogComponent } from './restore-over-dialog';

/** A baseline as the list shows and filters it: its name or what it is, why, by whom, when and its month. */
type BaselineRow = BaselineDto & { title: string; takenAs: string; by: string; when: string; month: string };

/** #635: which baselines the list shows, by whether they have a name; kept in the `show` parameter. */
type BaselineView = 'all' | 'named' | 'unnamed';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** What the name dialog is for. */
type NameDialog = { mode: 'take' } | { mode: 'rename'; baseline: BaselineDto } | { mode: 'restore'; baseline: BaselineDto };

/**
 * #500, redesigned in #635: the history of a project's baselines by month, newest first. Take one,
 * compare one with the project as it is now or two with each other, name, delete, download, restore one
 * as a new project or (#610) over this one. #649: export them all as one archive, or import one.
 *
 * The filter, the view and the two baselines being compared are in the URL, so coming back from a
 * comparison shows the page as it was.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-baseline-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, SubmitErrorComponent, AppTagComponent, RestoreOverDialogComponent,
    BaselineComparePanelComponent, FileUploadButtonComponent, ButtonModule, SelectModule, DialogModule, InputTextModule,
    ConfirmDialogModule, FormsModule, DatePipe, RouterLink],
  providers: [ConfirmationService],
  // The dialog's own handling of Escape can't be turned off while it is open, so a save would be hidden.
  host: { '(document:keydown.escape)': 'closeDialog()' },
  template: `
    <app-list-page title="Baseline history" layout="open" [fill]="true" [showSearch]="false"
                   [description]="'Saved versions of ' + projectName + '.'">
      <a before class="rq-action-link back" [routerLink]="['/projects', projectName]" data-testid="baseline-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Project overview
      </a>
      @if (canEdit()) {
        <app-file-upload-button actions label="Import history" icon="pi pi-upload" accept=".zip,application/zip"
                                [outlined]="true" [loading]="importing()"
                                buttonTestid="baseline-import" inputTestid="baseline-import-file"
                                (fileSelected)="importHistory($event)" />
      }
      <p-button actions label="Export history" icon="pi pi-download" severity="secondary" [outlined]="true"
                data-testid="baseline-export" [disabled]="!baselines().length" [loading]="exporting()"
                (onClick)="exportHistory()" />
      @if (canEdit()) {
        <p-button #takeButton actions label="Take baseline" icon="pi pi-camera" data-testid="baseline-take"
                  (onClick)="openDialog({ mode: 'take' })" />
      }
      <app-submit-error [message]="errorMessage()" testid="baseline-action-error" />
      <div role="status">
        @if (saved(); as b) {
          <div class="outcome" data-testid="baseline-saved">
            <p>{{ b.taken ? 'Took the baseline' : 'Saved the name' }} <strong>{{ b.name }}</strong>.
              @if (savedHidden()) {
                <span data-testid="baseline-saved-hidden">The filter hides it.</span>
                <button type="button" class="rq-action-link show-all" data-testid="baseline-show-all"
                        (click)="showAll()">Show all baselines</button>
              }
            </p>
          </div>
        }
        @if (imported(); as i) {
          <div class="outcome" [class.warn]="i.refused.length" data-testid="baseline-imported">
            <p>{{ importSummary(i) }}</p>
            @if (i.toBePruned) {
              <p data-testid="baseline-imported-pruned">A project keeps {{ i.automaticKept }} automatic baselines, so
                the next one it takes removes the oldest {{ i.toBePruned }}. Name any you want to keep.</p>
            }
            @if (i.refused.length) {
              <p>Not imported:</p>
              <ul data-testid="baseline-imported-refused">
                @for (r of i.refused; track $index) { <li><strong>{{ r.baseline }}</strong>: {{ r.reason }}</li> }
              </ul>
            }
          </div>
        }
        @if (restored(); as r) {
          <div class="outcome" data-testid="baseline-restored">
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

      <app-data-table scrollHeight="flex" [class.with-panel]="comparing()" [list]="list" [noun]="['baseline', 'baselines']"
                      [value]="shown()" [totalRows]="baselines().length" [columns]="columns" [loading]="loading()"
                      [loadError]="loadError()" (retry)="load()"
                      [globalFilterFields]="['title', 'takenAs', 'by', 'when', 'month']"
                      [rowGroup]="monthOf" [rowClass]="rowClass" [rowLabel]="rowLabel" [rowClickable]="false"
                      [rowActions]="rowActions" actionsAriaLabel="Actions" testid="baseline" rowTestid="baseline-row"
                      emptyIcon="pi-history" emptyTitle="No baselines yet"
                      [emptyMessage]="canEdit() ? 'Take one to keep this version of the project.' : 'None have been taken.'"
                      emptyActionLabel="Take baseline" emptyActionIcon="pi pi-camera" [showEmptyAction]="canEdit()"
                      (emptyAction)="openDialog({ mode: 'take' })">
        <div toolbarActions class="views">
          <p-select [options]="views" optionLabel="label" optionValue="value" [ngModel]="view()"
                    (ngModelChange)="showView($event)" ariaLabel="Show baselines" class="view" data-testid="baseline-view" />
          <p-button [label]="comparing() ? 'Close comparison setup' : 'Compare two baselines'"
                    [icon]="comparing() ? 'pi pi-times' : 'pi pi-arrows-h'" severity="secondary" [outlined]="true"
                    [disabled]="!comparing() && baselines().length < 2" data-testid="baseline-compare"
                    [attr.title]="!comparing() && !loading() && baselines().length < 2 ? 'There must be two baselines to compare' : null"
                    (onClick)="toggleComparing()" />
        </div>
        @if (comparing()) {
          <app-baseline-compare-panel filterPanel [choices]="choices()" [from]="chosen('from')" [to]="chosen('to')"
                                      [message]="choiceMessage()" (choose)="choose($event.side, $event.id)"
                                      (compare)="compareChosen()" />
        }
        <p tableNote class="retention" data-testid="baseline-retention"><i class="pi pi-info-circle" aria-hidden="true"></i>
          Named baselines are kept until deleted. Unnamed automatic snapshots expire as newer ones are saved.</p>
      </app-data-table>
    </app-list-page>

    @if (dialog(); as d) {
      <p-dialog [visible]="true" (visibleChange)="!$event && closeDialog()" [modal]="true" [focusOnShow]="true"
                [closable]="!working()" [closeOnEscape]="false"
                [header]="dialogTitle(d)" closeAriaLabel="Close" [style]="{ width: '34rem' }"
                [breakpoints]="{ '640px': '95vw' }">
        <form (ngSubmit)="submitDialog(d)" data-testid="baseline-dialog">
          <app-submit-error [message]="dialogError()" testid="baseline-dialog-error" />
          <div class="field">
            <label for="baseline-name">{{ d.mode === 'restore' ? 'New project name' : 'Baseline name' }}</label>
            <input id="baseline-name" name="baselineName" pInputText [(ngModel)]="dialogName"
                   [attr.placeholder]="d.mode === 'restore' ? restorePlaceholder(d.baseline) : null"
                   [attr.aria-required]="d.mode !== 'restore'" aria-describedby="baseline-name-hint"
                   data-testid="baseline-name" maxlength="255" autocomplete="off" />
            @if (d.mode === 'restore') {
              @if (d.baseline.importedAt) {
                <p class="hint" data-testid="baseline-restore-imported">This baseline was imported from a file on
                  {{ d.baseline.importedAt | date:'mediumDate' }}, not taken on this server.</p>
              }
              <p class="hint" id="baseline-name-hint">Leave empty for "{{ restorePlaceholder(d.baseline) }}". The project itself isn't changed.</p>
            } @else {
              <p class="hint" id="baseline-name-hint">@if (d.mode === 'take') { This saves the current version of
                {{ projectName }}. }A named baseline is kept until it's deleted.</p>
            }
          </div>
          <div class="dialog-actions">
            <p-button label="Cancel" [text]="true" type="button" [disabled]="working()" (onClick)="closeDialog()" />
            <p-button [label]="dialogAction(d)" [icon]="d.mode === 'take' ? 'pi pi-camera' : undefined" type="submit"
                      [loading]="working()" data-testid="baseline-dialog-submit" />
          </div>
        </form>
      </p-dialog>
    }
    @if (restoringOver(); as b) {
      <app-restore-over-dialog [projectName]="projectName" [baseline]="b"
                               (restored)="onRestoredOver(b, $event)" (cancelled)="cancelRestoreOver(b)" />
    }
    @if (confirming()) {
      <p-confirmDialog />
    }

    <ng-template #takenCell let-b>
      <span class="marker" [class.named]="b.name" aria-hidden="true"></span>
      <time class="taken" [attr.datetime]="b.createdAt"><strong>{{ b.createdAt | date:'MMM d' }}</strong>
        <span class="secondary">{{ b.createdAt | date:'shortTime' }}</span></time>
    </ng-template>
    <ng-template #titleCell let-b>
      <div class="title-line">
        <strong [attr.data-testid]="b.name ? 'baseline-name-cell' : 'baseline-unnamed'">{{ b.title }}</strong>
        @if (!b.name) { <span class="rq-visually-hidden">(unnamed)</span> }
        @if (saved()?.taken && saved()?.id === b.id) { <app-tag tone="success" label="New" data-testid="baseline-new" /> }
        @if (comparing() && chosen('from') === b.id) { <app-tag tone="primary" label="From" data-testid="baseline-from-tag" /> }
        @if (comparing() && chosen('to') === b.id) { <app-tag tone="primary" label="To" data-testid="baseline-to-tag" /> }
        @if (b.importedAt) {
          <app-tag tone="info" label="Imported" data-testid="baseline-imported-tag"
                   [title]="'Imported from a file ' + (b.importedAt | date:'medium')" />
        }
      </div>
      <div class="secondary"><span data-testid="baseline-reason">{{ b.takenAs }}</span><span class="narrow-by">, {{ b.by }}</span></div>
    </ng-template>
    <ng-template #compareCell let-b>
      <a class="p-button p-component p-button-outlined p-button-sm compare-current"
         [routerLink]="compareLink" [queryParams]="{ from: b.id, to: 'now' }" [state]="list.linkState()"
         [attr.data-row]="b.id" [attr.aria-label]="compareLabel(b)" [title]="compareLabel(b)" (click)="list.remember(b.id)"
         data-testid="baseline-compare-current">
        <i class="pi pi-arrows-h" aria-hidden="true"></i> <span class="compare-label">Compare with current</span>
      </a>
    </ng-template>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .back { margin-bottom: var(--rq-space-3); }
    .views { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .view { min-width: 11rem; }
    .taken, .title-line + .secondary { display: block; }
    .taken { white-space: nowrap; }
    .taken > * { display: block; }
    .title-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2);
      overflow-wrap: anywhere; }
    .title-line strong { min-width: 0; }
    .secondary { color: var(--p-text-secondary-color); }
    .narrow-by { display: none; }
    .compare-current { white-space: nowrap; border-color: var(--rq-card-border); }
    app-data-table { min-height: 25rem; }
    app-data-table.with-panel { min-height: 32rem; }
    .retention { display: flex; flex: none; align-items: baseline; gap: var(--rq-space-2); margin: var(--rq-space-3) 0 0;
      color: var(--p-text-secondary-color); }
    /* The timeline: a marker for each baseline, filled in when it has a name, joined within a month. */
    :host ::ng-deep td.taken-col { position: relative; width: 9.5rem; padding-left: 3rem; }
    :host ::ng-deep td.taken-col::before { content: ''; position: absolute; left: calc(1.5rem - 1px); top: 0; bottom: 0;
      width: 2px; background: var(--rq-card-border); }
    :host ::ng-deep tr.dt-group + tr > td.taken-col::before { top: 50%; }
    :host ::ng-deep tr:has(+ tr.dt-group) > td.taken-col::before,
    :host ::ng-deep tr:last-child > td.taken-col::before { bottom: 50%; }
    .marker { position: absolute; left: 1.5rem; top: 50%; width: 0.85rem; height: 0.85rem; transform: translate(-50%, -50%);
      border: 2px solid var(--p-text-secondary-color); border-radius: 50%; background: var(--rq-card-bg); }
    .marker.named { border-color: var(--p-primary-color); background: var(--p-primary-color); }
    :host ::ng-deep tr.baseline-chosen > td { background: var(--rq-tint-bg); }
    :host ::ng-deep tr.baseline-chosen > td:first-child { box-shadow: inset 3px 0 0 var(--p-primary-color); }
    :host ::ng-deep .compare-col { width: 1%; }
    .outcome {
      margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4); border-radius: var(--rq-radius-md);
      background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg);
    }
    .outcome.warn { background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg); }
    .outcome p, .outcome ul { margin: 0; overflow-wrap: anywhere; }
    .outcome p + p { margin-top: var(--rq-space-2); }
    .show-all { min-height: 0; color: inherit; text-decoration: underline; }
    .hint { color: var(--p-text-secondary-color); margin: 0; }
    .field { display: flex; flex-direction: column; gap: var(--rq-space-2); margin-bottom: var(--rq-space-4); }
    .field label { font-weight: 600; }
    .dialog-actions { display: flex; justify-content: flex-end; gap: var(--rq-space-2); }
    /* Narrow: who took it moves under the name, and the comparison keeps its icon and its name. */
    @media (max-width: 48rem) {
      :host ::ng-deep .by-col { display: none; }
      :host ::ng-deep td.taken-col { width: auto; padding-left: 2.25rem; padding-right: var(--rq-space-2); }
      :host ::ng-deep td.taken-col::before { left: calc(1.1rem - 1px); }
      .marker { left: 1.1rem; }
      .narrow-by { display: inline; }
      .view { min-width: 9rem; }
      app-data-table { min-height: 30rem; }
      app-data-table.with-panel { min-height: 48rem; }
      .compare-label { display: none; }
    }
  `],
})
export class BaselineListComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(BaselineService);
  private readonly permissionService = inject(PermissionService);
  private readonly projectService = inject(ProjectService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly queryState = inject(QueryStateService);
  private readonly locale = inject(LOCALE_ID);
  private readonly injector = inject(Injector);
  private readonly takeButton = viewChild('takeButton', { read: ElementRef });
  /** How many times the list was asked for: only the answer to the last one counts. */
  private loads = 0;

  /** #632: the filter text, the view and the page, kept in the URL. They stay in time order. */
  readonly list = listState('baselines', { filters: ['show'] });
  projectName = '';
  readonly baselines = signal<BaselineRow[]>([]);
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
  /** #649: what the last history import did. */
  readonly imported = signal<BaselineHistoryImportDto | null>(null);
  readonly importing = signal(false);
  readonly exporting = signal(false);
  /** #610: it deletes what the project holds, so it needs what deleting the project does. */
  readonly canRestoreOver = signal(false);
  dialogName = '';

  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));

  readonly views: { label: string; value: BaselineView }[] = [
    { label: 'All baselines', value: 'all' }, { label: 'Named', value: 'named' }, { label: 'Unnamed', value: 'unnamed' },
  ];
  readonly view = computed<BaselineView>(() => {
    const show = this.list.param('show');
    return show === 'named' || show === 'unnamed' ? show : 'all';
  });
  readonly shown = computed(() => {
    const view = this.view();
    return view === 'all' ? this.baselines() : this.baselines().filter(b => !!b.name === (view === 'named'));
  });

  /** #635: whether the panel that compares two is open (`compare`), and the two it has (`from`, `to`). */
  readonly comparing = computed(() => this.list.param('compare') != null);
  /** Why a chosen baseline was cleared. */
  readonly choiceMessage = signal<string | null>(null);
  readonly choices = computed<BaselineChoice[]>(() =>
    this.baselines().map(b => ({ id: b.id, title: b.title, when: b.when, text: `${b.title}, ${b.when}` })));

  /** #635: the baseline just taken or named. */
  readonly saved = signal<{ id: number; name: string; taken: boolean } | null>(null);
  private readonly table = viewChild<AppDataTableComponent<BaselineRow>>(AppDataTableComponent);
  readonly savedHidden = computed(() => {
    const id = this.saved()?.id;
    return this.baselines().some(b => b.id === id) && !this.table()?.matches().some(b => b.id === id);
  });

  compareLink: unknown[] = [];

  @ViewChild('takenCell', { static: true }) takenCell!: TemplateRef<{ $implicit: BaselineRow }>;
  @ViewChild('titleCell', { static: true }) titleCell!: TemplateRef<{ $implicit: BaselineRow }>;
  @ViewChild('compareCell', { static: true }) compareCell!: TemplateRef<{ $implicit: BaselineRow }>;
  columns: DataTableColumn<BaselineRow>[] = [];

  readonly rowActions: RowAction<BaselineRow>[] = [
    { label: 'Download XML', icon: 'pi pi-download', command: b => void this.download(b) },
    { label: 'Name', icon: 'pi pi-pencil', command: b => this.openDialog({ mode: 'rename', baseline: b }),
      visible: b => this.canEdit() && !b.name },
    { label: 'Rename', icon: 'pi pi-pencil', command: b => this.openDialog({ mode: 'rename', baseline: b }),
      visible: b => this.canEdit() && !!b.name },
    { label: 'Restore as a new project', icon: 'pi pi-history',
      command: b => this.openDialog({ mode: 'restore', baseline: b }),
      visible: () => this.permissionService.canCreateProjects },
    { label: 'Restore over this project', icon: 'pi pi-replay', command: b => this.openRestoreOver(b),
      visible: () => this.canRestoreOver() },
    { label: 'Delete', icon: 'pi pi-trash', command: b => this.confirmDelete(b), visible: () => this.canEdit() },
  ];

  /** Its title and when it was taken: names repeat, and most automatic ones have none. */
  readonly rowLabel = (b: BaselineRow): string => `${b.title}, ${b.when}`;
  /** The row's own link says which baseline it compares, as every row has one. */
  readonly compareLabel = (b: BaselineRow): string => `Compare with current: ${this.rowLabel(b)}`;
  readonly monthOf = (b: BaselineRow): string => b.month;
  readonly rowClass = (b: BaselineRow): string =>
    this.comparing() && (this.chosen('from') === b.id || this.chosen('to') === b.id) ? 'baseline-chosen' : '';

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.compareLink = ['/projects', this.projectName, 'baselines', 'compare'];
    this.columns = [
      { field: 'createdAt', header: 'Taken', ordered: 'descending', cellTemplate: this.takenCell, class: 'taken-col' },
      { field: 'title', header: 'Baseline', cellTemplate: this.titleCell },
      { field: 'by', header: 'Taken by', class: 'by-col' },
      { field: 'id', header: 'Compare', headerHidden: true, cellTemplate: this.compareCell, class: 'compare-col' },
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
    const load = ++this.loads;
    this.loading.set(true);
    this.loadError.set(null);
    this.errorMessage.set(null);
    try {
      const rows = this.rows(await this.service.list(this.projectName));
      if (load !== this.loads) return;
      this.baselines.set(rows);
      this.dropMissingChoices();
    } catch {
      if (load === this.loads) this.loadError.set('Failed to load the baseline history.');
    } finally {
      if (load === this.loads) this.loading.set(false);
    }
  }

  /** Newest first, the later one of two taken at the same time first too. */
  private rows(baselines: BaselineDto[]): BaselineRow[] {
    const rows = baselines.map(b => ({ ...b, title: baselineTitle(b), takenAs: BASELINE_TRIGGER_LABELS[b.trigger] ?? b.trigger,
      by: b.createdBy ?? b.createdByName ?? 'Requel', when: this.when(b),
      // The month of the time the row shows, so both are in the reader's time zone.
      month: this.format(b.createdAt, 'MMMM y') }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
    // Two that would read the same are told apart by the second.
    const alike = new Map<string, number>();
    rows.forEach(b => alike.set(`${b.title} ${b.when}`, (alike.get(`${b.title} ${b.when}`) ?? 0) + 1));
    return rows.map(b => alike.get(`${b.title} ${b.when}`)! > 1 ? { ...b, when: this.format(b.createdAt, 'MMM d, y, h:mm:ss a') } : b);
  }

  private when(b: BaselineDto): string {
    return this.format(b.createdAt, 'MMM d, y, h:mm a');
  }

  private format(date: string, format: string): string {
    return formatDate(date, format, this.locale);
  }

  /** The baseline's name, or what it is and when it was taken. */
  label(b: BaselineDto): string {
    return b.name ?? `${baselineTitle(b)}, ${this.when(b)}`;
  }

  restorePlaceholder(b: BaselineDto): string {
    return `${this.projectName} (${b.name ?? 'baseline ' + b.createdAt.slice(0, 10)})`;
  }

  showView(view: BaselineView): void {
    this.list.set({ show: view === 'all' ? null : view });
  }

  /** Every baseline, as after taking one that the filter hides. */
  showAll(): void {
    this.list.set({ q: null, show: null });
    this.focusRow(this.saved()?.id);
  }

  /** The id chosen for a side of the comparison, whether or not the list shows it now. */
  chosen(side: ComparisonSide): number | null {
    return Number(this.list.param(side)) || null;
  }

  choose(side: ComparisonSide, id: number): void {
    this.choiceMessage.set(null);
    this.setComparison({ [side]: String(id) });
  }

  toggleComparing(): void {
    this.choiceMessage.set(null);
    this.setComparison(this.comparing() ? { compare: null, from: null, to: null } : { compare: 'two' });
  }

  compareChosen(): void {
    const [from, to] = [this.chosen('from'), this.chosen('to')];
    if (from == null || to == null || from === to) return;
    this.list.remember(undefined);
    void this.router.navigate(this.compareLink, { queryParams: { from, to }, state: this.list.linkState() });
  }

  /** Changes the comparison in the URL and leaves the list on its page. */
  private setComparison(patch: QueryPatch): void {
    void this.queryState.update(this.route, patch);
  }

  /** A chosen baseline that was deleted or has expired is cleared, and the panel says so. */
  private dropMissingChoices(): void {
    if (!this.comparing()) return;
    const gone = (['from', 'to'] as const).filter(side =>
      this.list.param(side) != null && !this.baselines().some(b => b.id === this.chosen(side)));
    if (!gone.length) return;
    this.choiceMessage.set(gone.length === 2 ? 'Neither baseline is in the history any more. Choose two others.'
      : `The ${gone[0] === 'from' ? 'From' : 'To'} baseline isn't in the history any more. Choose another.`);
    this.setComparison(Object.fromEntries(gone.map(side => [side, null])));
  }

  async download(b: BaselineDto): Promise<void> {
    this.errorMessage.set(null);
    try {
      const blob = await this.service.download(this.projectName, b.id);
      saveBlob(blob, `${safeFileStem(`${this.projectName}-${b.name ?? b.createdAt.slice(0, 16)}`)}.xml`);
    } catch {
      this.errorMessage.set('Failed to download the baseline.');
    }
  }

  async exportHistory(): Promise<void> {
    this.errorMessage.set(null);
    this.exporting.set(true);
    try {
      saveBlob(await this.service.exportHistory(this.projectName), `${safeFileStem(this.projectName)}-baselines.zip`);
    } catch {
      this.errorMessage.set('Failed to export the baseline history.');
    } finally {
      this.exporting.set(false);
    }
  }

  /** #649: another project's archive is asked about, then sent again confirmed. */
  async importHistory(archive: File, confirmed = false): Promise<void> {
    this.confirming.set(false);
    this.errorMessage.set(null);
    this.clearOutcome();
    this.importing.set(true);
    try {
      const result = await this.service.importHistory(this.projectName, archive, confirmed);
      if (result.success && result.entity) {
        await this.load();
        this.imported.set(result.entity);
      } else if (result.code === 'OTHER_PROJECT') {
        this.ask({
          header: 'Import another project\'s history?',
          message: `${result.error} Import it into "${this.projectName}" anyway?`,
          acceptLabel: 'Import',
          accept: () => void this.importHistory(archive, true),
        });
      } else if (!result.status || result.status === 413) {
        this.errorMessage.set('The server didn\'t take the archive. It may be larger than the server accepts.');
      } else {
        this.errorMessage.set(result.error ?? 'Failed to import the baseline history.');
      }
    } finally {
      this.importing.set(false);
    }
  }

  importSummary(i: BaselineHistoryImportDto): string {
    const count = (n: number): string => `${n} ${n === 1 ? 'baseline' : 'baselines'}`;
    if (i.imported) {
      const there = i.alreadyThere ? ` ${i.alreadyThere} ${i.alreadyThere === 1 ? 'was' : 'were'} already here.` : '';
      return `Imported ${count(i.imported)}.${there}`;
    }
    if (i.alreadyThere) return `Nothing to import: ${count(i.alreadyThere)} in the archive, already here.`;
    return i.refused.length ? 'Nothing was imported.' : 'The archive has no baselines in it.';
  }

  openDialog(d: NameDialog): void {
    this.dialogName = d.mode === 'rename' ? (d.baseline.name ?? '') : '';
    this.dialogError.set(null);
    this.dialog.set(d);
  }

  /** What the last action did, once there is another. */
  private clearOutcome(): void {
    this.saved.set(null);
    this.imported.set(null);
    this.restored.set(null);
  }

  openRestoreOver(b: BaselineDto): void {
    this.clearOutcome();
    this.restoringOver.set(b);
  }

  cancelRestoreOver(b: BaselineDto): void {
    this.restoringOver.set(null);
    this.focusRow(b.id);
  }

  async onRestoredOver(b: BaselineDto, result: RestoreBaselineResultDto): Promise<void> {
    this.restoringOver.set(null);
    this.restored.set({ label: this.label(b), result });
    if (result.restoredParts.includes('STAKEHOLDERS')) {
      void this.permissionService.loadForProject(this.projectName);
    }
    await this.load();
    this.focusRow(b.id);
  }

  /** Cancels the name dialog; a save under way keeps it open, to show how it went. */
  closeDialog(): void {
    const d = this.dialog();
    if (!d || this.working()) return;
    this.dialog.set(null);
    this.focusAfter(d);
  }

  /** The focus goes back to what opened the dialog: the button, or the baseline's row. */
  private focusAfter(d: NameDialog): void {
    if (d.mode === 'take') {
      afterNextRender(() => (this.takeButton()?.nativeElement as HTMLElement | undefined)?.querySelector('button')?.focus(),
        { injector: this.injector });
    } else {
      this.focusRow(d.baseline.id);
    }
  }

  /** The baseline's row, or the filter box when it isn't shown. */
  private focusRow(id?: number): void {
    afterNextRender(() => this.table()?.focusRow(id), { injector: this.injector });
  }

  dialogTitle(d: NameDialog): string {
    switch (d.mode) {
      case 'take': return 'Take baseline';
      case 'rename': return d.baseline.name ? 'Rename baseline' : 'Name baseline';
      case 'restore': return 'Restore as a new project';
    }
  }

  dialogAction(d: NameDialog): string {
    return d.mode === 'take' ? 'Take baseline' : d.mode === 'rename' ? 'Save' : 'Restore';
  }

  async submitDialog(d: NameDialog): Promise<void> {
    if (this.working()) return;
    const name = this.dialogName.trim();
    if (d.mode !== 'restore' && !name) {
      this.dialogError.set('Enter a name for the baseline.');
      return;
    }
    this.working.set(true);
    this.dialogError.set(null);
    let result: CommandResult<unknown>;
    try {
      result = d.mode === 'take' ? await this.service.take(this.projectName, name)
        : d.mode === 'rename' ? await this.service.rename(this.projectName, d.baseline.id, name)
          : await this.service.restore(this.projectName, d.baseline.id, name);
    } finally {
      this.working.set(false);
    }
    if (!result.success) {
      this.dialogError.set(result.error ?? 'That did not work.');
      return;
    }
    this.dialog.set(null);
    this.clearOutcome();
    const project = result.entity as { name?: string } | null;
    if (d.mode === 'restore' && project?.name) {
      void this.router.navigate(['/projects', project.name]);
      return;
    }
    await this.load();
    if (d.mode !== 'restore') this.showSaved(d.mode === 'take', result.entity as BaselineDto | null);
    this.focusAfter(d);
  }

  /** Says which baseline was saved. A new one is at the top of the first page. */
  private showSaved(taken: boolean, b: BaselineDto | null): void {
    if (!b?.name) return;
    this.saved.set({ id: b.id, name: b.name, taken });
    if (taken) this.table()?.goToPage(1);
  }

  confirmDelete(b: BaselineDto): void {
    this.ask({
      header: 'Delete baseline?',
      message: `Delete "${this.label(b)}"? The project itself isn't changed. This can't be undone.`,
      acceptLabel: 'Delete',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => void this.delete(b),
      reject: () => {
        this.confirming.set(false);
        this.focusRow(b.id);
      },
    });
  }

  /**
   * The dialog is only rendered while confirming (closed, Optimus UI leaves an unnamed alertdialog
   * host, which axe flags), so ask once it has rendered and subscribed.
   */
  private ask(question: Confirmation): void {
    this.confirming.set(true);
    setTimeout(() => this.confirmationService.confirm({
      rejectLabel: 'Cancel',
      reject: () => this.confirming.set(false),
      ...question,
      // The dialog shows this as HTML, and names can come from a file somebody imported.
      message: escapeHtml(question.message ?? ''),
    }));
  }

  private async delete(b: BaselineDto): Promise<void> {
    this.confirming.set(false);
    this.errorMessage.set(null);
    const result = await this.service.delete(this.projectName, b.id);
    if (!result.success) {
      this.errorMessage.set(result.error ?? 'Failed to delete the baseline.');
      this.focusRow(b.id);
      return;
    }
    this.saved.set(null);
    await this.load();
    this.focusRow();
  }
}
