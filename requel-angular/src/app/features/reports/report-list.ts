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
  ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, TemplateRef, ViewChild, computed, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Menu, MenuModule } from '@openng/optimus-ui/menu';
import { ReportGeneratorDto, bundledReport, hasParameters, reportIcon } from '../../models/report';
import { ReportService, isInProject, runFailure } from '../../core/report.service';
import { PermissionService } from '../../core/permission.service';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { returnFocus } from '../../shared/return-focus';
import { ReportRunDrawerComponent } from './report-run-drawer';

/** A report as the list shows, filters and sorts it. */
interface ReportRow extends ReportGeneratorDto {
  icon: string;
  description: string;
  /** The extension of what a bundled report produces; blank for a template of the project's own. */
  fileType: string;
  configurable: boolean;
}

/**
 * The project's reports (#636): what each one is and the file it gives, with one button to run it. A report
 * without parameters is generated and downloaded at once; one with them asks for them in a drawer
 * ({@link ReportRunDrawerComponent}). Anyone who can read the project can run them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-report-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, ButtonModule, MenuModule, RouterLink, ReportRunDrawerComponent],
  template: `
    <app-list-page title="Reports" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New report template" icon="pi pi-plus" [outlined]="true" data-testid="report-list-new" (onClick)="onNew()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['report', 'reports']"
                      [value]="rows()" [columns]="columns" [loading]="loading()"
                      [loadError]="loadError()" (retry)="loadReports()"
                      [rowClickable]="false" rowTestid="report-list-row"
                      [globalFilterFields]="['name', 'description', 'fileType', 'createdBy', 'entityKey']" testid="report-list"
                      emptyTitle="No reports yet"
                      emptyMessage="Add a report template to generate files from this project."
                      emptyIcon="pi-file" emptyActionLabel="New report template"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNew()">
        <ng-template #rowActions let-r>
          <div class="action-cell">
            @if (r.configurable) {
              <p-button label="Configure run" icon="pi pi-sliders-h" size="small" [ariaLabel]="'Configure run: ' + r.name"
                        data-testid="report-list-run" (onClick)="configure(r)" />
            } @else {
              <p-button label="Run & download" icon="pi pi-download" size="small" [outlined]="true" [ariaLabel]="'Run & download: ' + r.name"
                        data-testid="report-list-run" [loading]="running().has(r.id)" (onClick)="run(r, $event)" />
            }
            <p-button icon="pi pi-ellipsis-h" size="small" severity="secondary" [text]="true" [rounded]="true"
                      [ariaLabel]="'More actions for ' + r.name" data-testid="report-list-menu" (onClick)="openMenu(r, $event)" />
          </div>
        </ng-template>
      </app-data-table>
    </app-list-page>

    <p-menu #rowMenu [popup]="true" [model]="menu()" appendTo="body" />

    @if (configuring(); as r) {
      <app-report-run-drawer [projectName]="projectName" [report]="r" (closed)="configuring.set(null)" />
    }

    <ng-template #nameCell let-r>
      <div class="report">
        <span class="rq-icon-tile" aria-hidden="true"><i [class]="r.icon"></i></span>
        <div class="report-text">
          <a class="rq-item-link" [routerLink]="templateOf(r)" [state]="list.linkState()" [attr.data-row]="r.id"
             (click)="list.remember(r.id)" data-testid="report-list-name">{{ r.name }}</a>
          @if (r.description) { <p>{{ r.description }}</p> }
          @if (failures()[r.id]; as reason) {
            <p class="failed" role="alert" data-testid="report-list-run-error"><strong>Report generation failed.</strong> {{ reason }}</p>
          }
        </div>
      </div>
    </ng-template>
    <ng-template #typeCell let-r>
      @if (r.fileType) { <app-tag tone="neutral" [label]="r.fileType" data-testid="report-list-type" /> }
      @else { <span class="quiet" data-testid="report-list-type">Template-defined</span> }
    </ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    p { margin: 2px 0 0; color: var(--p-text-secondary-color); }
    .action-cell { display: flex; align-items: center; justify-content: flex-end; gap: var(--rq-space-1); white-space: nowrap; }
    .report { display: flex; align-items: center; gap: var(--rq-space-3); min-width: 14rem; }
    .report-text { min-width: 0; overflow-wrap: anywhere; }
    .failed { color: var(--rq-tag-danger-fg); }
    .quiet { color: var(--p-text-secondary-color); }
    /* What a report is and the buttons that run it fit side by side: the buttons keep their icons, and the key goes. */
    app-data-table { container-type: inline-size; }
    @container (max-width: 44rem) {
      .report { min-width: 0; }
      .report .rq-icon-tile { display: none; }
      .action-cell ::ng-deep .p-button-label:not(:only-child), :host ::ng-deep .report-key { display: none; }
    }
  `]
})
export class ReportListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('reports', { sort: 'name' });
  readonly reports = signal<ReportGeneratorDto[]>([]);
  readonly rows = computed<ReportRow[]>(() => this.reports().map(r => {
    const bundled = bundledReport(r);
    return { ...r, icon: reportIcon(r), description: bundled?.description ?? '', fileType: bundled?.extension ?? '',
      configurable: hasParameters(r) };
  }));
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** The reports being generated from their row, and why the last run of each failed. */
  readonly running = signal<ReadonlySet<number>>(new Set());
  readonly failures = signal<Readonly<Record<number, string>>>({});
  /** The report whose run is being configured in the drawer. */
  readonly configuring = signal<ReportGeneratorDto | null>(null);
  readonly menu = signal<MenuItem[]>([]);
  // #276: derived from the service signal rather than snapshotted after the load.
  readonly canEdit = computed(() => this.permissionService.canEdit('ReportGenerator'));

  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<{ $implicit: ReportRow }>;
  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<{ $implicit: ReportRow }>;
  @ViewChild('rowMenu', { static: true }) private rowMenu!: Menu;
  columns: DataTableColumn<ReportRow>[] = [];

  protected projectName = '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);

  constructor(
    private route: ActivatedRoute,
    private reportService: ReportService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Report', sortable: true, cellTemplate: this.nameCell },
      { field: 'entityKey', header: 'Key', sortable: true, class: 'report-key' }, // #648
      { field: 'fileType', header: 'File type', sortable: true, cellTemplate: this.typeCell },
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        this.reports.set([]);
        this.loading.set(true);
        this.loadError.set(null);
        this.running.set(new Set());
        this.failures.set({});
        this.configuring.set(null);
        await this.permissionService.loadForProject(name);
        void this.loadReports();
      }
    });
  }

  async loadReports(): Promise<void> {
    const project = this.projectName;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const reports = await this.reportService.listReports(project);
      if (project !== this.projectName) return;
      this.reports.set(reports);
    } catch {
      if (project !== this.projectName) return;
      this.loadError.set('Failed to load the reports.');
    }
    this.loading.set(false);
  }

  openMenu(r: ReportGeneratorDto, event: Event): void {
    this.menu.set([{
      ...(this.canEdit() ? { label: 'Edit template', icon: 'pi pi-pencil' } : { label: 'View template', icon: 'pi pi-eye' }),
      routerLink: this.templateOf(r), state: this.list.linkState(),
      command: () => this.list.remember(r.id),
    }]);
    this.rowMenu.toggle(event);
  }

  /** Its template's page, by its key (#648). */
  templateOf(r: ReportGeneratorDto): unknown[] {
    return ['/projects', this.projectName, 'reports', r.entityKey ?? r.id];
  }

  configure(r: ReportGeneratorDto): void {
    this.configuring.set(r);
  }

  /**
   * Generates a report without parameters and downloads it. The file still comes when another page of the project
   * is open by then, and not when the project was left.
   */
  async run(r: ReportGeneratorDto, event?: Event): Promise<void> {
    if (this.running().has(r.id)) return;
    const project = this.projectName;
    const button = (event?.target as HTMLElement | undefined)?.closest('button');
    this.running.update(ids => new Set(ids).add(r.id));
    this.failures.update(({ [r.id]: _, ...others }) => others);
    try {
      const report = await this.reportService.generate(project, r);
      if (this.destroyRef.destroyed ? isInProject(this.router, project) : project === this.projectName) this.reportService.save(report);
    } catch (e) {
      if (project === this.projectName) this.failures.update(all => ({ ...all, [r.id]: runFailure(e, r.name) }));
    }
    if (project !== this.projectName || this.destroyRef.destroyed) return;
    this.running.update(ids => new Set([...ids].filter(id => id !== r.id)));
    returnFocus(() => button, this.injector);
  }

  onNew(): void {
    this.list.open(['/projects', this.projectName, 'reports', 'new']);
  }
}
