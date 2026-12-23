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
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ReportGeneratorDto } from '../../models/report';
import { ReportRunError, ReportService } from '../../core/report.service';
import { PermissionService } from '../../core/permission.service';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-report-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, ButtonModule, DialogModule, InputTextModule,
            SubmitErrorComponent],
  template: `
    <app-list-page title="Documents" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New document" icon="pi pi-plus" data-testid="report-list-new" (onClick)="onNew()" />
      }
      <app-submit-error [message]="errorMessage()" testid="report-list-run-error" />

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['document', 'documents']"
                      [value]="reports()" [columns]="columns" [loading]="loading()"
                      [loadError]="loadError()" (retry)="loadReports()"
                      [rowClickable]="false" rowTestid="report-list-row"
                      [globalFilterFields]="['name', 'createdBy', 'entityKey']" testid="report-list"
                      emptyTitle="No documents yet"
                      emptyMessage="Create a document generator to produce reports from this project."
                      emptyIcon="pi-file" emptyActionLabel="New document"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNew()">
        <ng-template #rowActions let-r>
          <div class="action-cell">
            <p-button label="Edit" icon="pi pi-pencil" size="small" [text]="true"
                      data-testid="report-list-edit" (onClick)="onEdit(r)" />
            <p-button label="Run" icon="pi pi-play" size="small" [text]="true"
                      data-testid="report-list-run" severity="success"
                      (onClick)="onRun(r)" [loading]="runningId() === r.id" />
          </div>
        </ng-template>
      </app-data-table>
    </app-list-page>

    <!-- #496: a generator with parameters asks for them before it runs. -->
    <p-dialog [visible]="paramsFor() !== null" (visibleChange)="$event || closeParams()"
              [modal]="true" [focusOnShow]="true" closeAriaLabel="Close"
              [style]="{ width: '28rem' }" appendTo="body"
              [header]="'Run ' + (paramsFor()?.name ?? '')">
      @if (paramsFor(); as r) {
        <!-- The test id is on the form: p-dialog renders its panel elsewhere, not in its host. -->
        <form class="rrd-body" data-testid="report-run-dialog"
              (submit)="$event.preventDefault(); runWithParams()">
          @for (param of r.parameters ?? []; track param) {
            <div class="rrd-field">
              <label [for]="'rrd-' + param">{{ param }}</label>
              <input pInputText [id]="'rrd-' + param" [value]="paramValue(param)"
                     (input)="setParam(param, $any($event.target).value)"
                     [attr.data-testid]="'report-run-param-' + param" maxlength="200" />
              @if (hintFor(param); as hint) {
                <small class="rrd-hint">{{ hint }}</small>
              }
            </div>
          }
          <div class="rrd-actions">
            <p-button label="Cancel" [text]="true" type="button" data-testid="report-run-cancel"
                      (onClick)="closeParams()" />
            <p-button label="Run" icon="pi pi-play" type="submit" severity="success"
                      data-testid="report-run-submit" />
          </div>
        </form>
      }
    </p-dialog>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .action-cell { display: flex; gap: 0.25rem; justify-content: flex-end; }
    .rrd-body { display: flex; flex-direction: column; gap: var(--rq-space-3); }
    .rrd-field { display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .rrd-hint { color: var(--p-text-secondary-color); }
    .rrd-actions { display: flex; justify-content: flex-end; gap: var(--rq-space-2); }
  `]
})
export class ReportListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('reports', { sort: 'name' });
  reports = signal<ReportGeneratorDto[]>([]);
  loading = signal(true);
  loadError = signal<string | null>(null);
  /** Why the last run failed. */
  errorMessage = signal<string | null>(null);
  runningId = signal<number | null>(null);
  /** #496: the generator whose parameters are being asked for, and the values typed so far. */
  paramsFor = signal<ReportGeneratorDto | null>(null);
  paramValues = signal<Record<string, string>>({});
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('ReportGenerator'));

  columns: DataTableColumn<ReportGeneratorDto>[] = [
    { field: 'name', header: 'Document', sortable: true, icon: ENTITY_ICONS['ReportGenerator'], link: r => this.linkTo(r) },
    { field: 'entityKey', header: 'Key', sortable: true }, // #648
    { field: 'createdBy', header: 'Created by', sortable: true }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private reportService: ReportService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        await this.permissionService.loadForProject(name);
        this.loadReports();
      }
    });
  }

  async loadReports(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.reports.set(await this.reportService.listReports(this.projectName));
    } catch {
      this.loadError.set('Failed to load documents.');
    } finally {
      this.loading.set(false);
    }
  }

  onEdit(r: ReportGeneratorDto): void {
    this.list.open(this.linkTo(r), r.id);
  }

  private linkTo(r: ReportGeneratorDto): unknown[] {
    return ['/projects', this.projectName, 'reports', r.entityKey ?? r.id];
  }

  /** #496: a generator with parameters asks for them first; one without runs at once. */
  async onRun(r: ReportGeneratorDto): Promise<void> {
    if (r.parameters && r.parameters.length > 0) {
      this.paramValues.set({});
      this.paramsFor.set(r);
      return;
    }
    await this.run(r, {});
  }

  /**
   * A parameter's value so far, or empty before anything is typed. In TypeScript rather than the
   * template: the record's type says every key has a string, so the template's `?? ''` drew
   * NG8102, but a parameter not yet typed in is undefined.
   */
  paramValue(name: string): string {
    return this.paramValues()[name] ?? '';
  }

  setParam(name: string, value: string): void {
    this.paramValues.update(values => ({ ...values, [name]: value }));
  }

  closeParams(): void {
    this.paramsFor.set(null);
  }

  async runWithParams(): Promise<void> {
    const r = this.paramsFor();
    if (!r) {
      return;
    }
    const params = this.paramValues();
    this.paramsFor.set(null);
    await this.run(r, params);
  }

  /** What a parameter does, for the ones the bundled generators declare. */
  hintFor(param: string): string | null {
    return param === 'tag'
      ? 'Only the use cases with this tag (any case, with or without its category). Leave empty for all.'
      : null;
  }

  private async run(r: ReportGeneratorDto, params: Record<string, string>): Promise<void> {
    this.errorMessage.set(null);
    this.runningId.set(r.id);
    try {
      await this.reportService.downloadReport(this.projectName, r.id, r.name, params);
    } catch (e) {
      // #275: a failed run the server explained names its cause; anything else keeps the
      // generic message.
      this.errorMessage.set(e instanceof ReportRunError && e.serverMessage
        ? e.serverMessage : `Failed to generate report "${r.name}".`);
    } finally {
      this.runningId.set(null);
    }
  }

  onNew(): void {
    this.list.open(['/projects', this.projectName, 'reports', 'new']);
  }
}
