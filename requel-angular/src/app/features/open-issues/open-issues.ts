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
import { Component, OnInit, TemplateRef, ViewChild, signal, computed, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { projectApiUrl } from '../../core/api-url';
import { ButtonModule } from '@openng/optimus-ui/button';
import { BadgeModule } from '@openng/optimus-ui/badge';
import { SelectModule } from '@openng/optimus-ui/select';
import { FormsModule } from '@angular/forms';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { entityFragment, entityNotesParams, entityRoute } from '../../shared/entity-routes';
import { IssueSeverity, STALE_LABEL, STALE_TOOLTIP, severityLabel, severityRank } from '../../models/annotation';
import { issueSeverityIcon, issueSeverityTone, RqTone } from '../../shared/severity';
import { CommandService } from '../../core/command.service';
import { BULK_ACTIONS, BULK_OUTCOME_LABELS, BulkAction, BulkResolveIssuesResult } from '../../models/bulk-issues';

interface OpenIssueDto {
  issueId: number;
  issueText: string;
  mustBeResolved: boolean;
  severity: IssueSeverity;
  entityType: string;
  entityId: number;
  entityName: string;
  /** #648: the entity's key, for the link to it. */
  entityKey?: string | null;
  /** `ASSISTANT:<id>` when an assistant raised it, otherwise null (#270). */
  source?: string | null;
  /** An assistant raised it against text that has since changed: it may no longer apply (#270). */
  stale?: boolean;
}

/**
 * A row with its severity's numeric rank (#271) and the Severity column's sort key (#270). The
 * table sorts on the key, not the name (alphabetically HIGH < LOW < MEDIUM): severity first, then
 * fresh before stale, so sorting descending lists a fresh HIGH, a stale HIGH, a fresh MEDIUM...
 */
type OpenIssueRow = OpenIssueDto & { severityRank: number; sortRank: number };

/** #338: the severity filter's choices, a minimum: everything, MEDIUM and HIGH, or HIGH alone. */
type SeverityFilter = 'ALL' | 'MEDIUM' | 'HIGH';
const SEVERITY_FILTER_OPTIONS: { label: string; value: SeverityFilter }[] = [
  { label: 'All severities', value: 'ALL' },
  { label: 'Medium and up', value: 'MEDIUM' },
  { label: 'High only', value: 'HIGH' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-open-issues',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, RouterLink, ButtonModule, BadgeModule, SelectModule, FormsModule, SubmitErrorComponent, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Open Issues" [fill]="true" [showSearch]="false">
      <app-submit-error [message]="errorMessage()" testid="open-issues-error" [retryable]="true" (retry)="loadIssues()" />
      @if (selected().length || bulkRunning()) {
        <!-- Only while it can open: closed, Optimus UI still renders an unnamed alertdialog host (axe). -->
        <p-confirmDialog />
      }

      @if (bulkResult(); as result) {
        <section class="bulk-summary" aria-labelledby="bulk-summary-title" data-testid="bulk-summary">
          <div class="bulk-summary-head">
            <h2 id="bulk-summary-title" class="bulk-summary-title">{{ result.label }}</h2>
            <span data-testid="bulk-summary-counts">
              {{ result.done }} done, {{ result.skipped }} skipped, {{ result.refused }} refused, {{ result.failed }} failed
            </span>
            <p-button icon="pi pi-times" [text]="true" severity="secondary" size="small" ariaLabel="Dismiss the summary"
                      data-testid="bulk-summary-dismiss" (onClick)="bulkResult.set(null)" />
          </div>
          <details data-testid="bulk-summary-details" [open]="result.done === 0">
            <summary>Show each issue</summary>
            <ul class="bulk-outcomes">
              @for (o of result.outcomes; track o.issueId) {
                <li data-testid="bulk-outcome" [attr.data-outcome]="o.outcome">
                  <strong>{{ o.label }}</strong>: {{ o.text }}@if (o.reason) { <span class="bulk-reason"> ({{ o.reason }})</span> }
                </li>
              }
            </ul>
          </details>
        </section>
      }

      @if (selected().length) {
        <div class="bulk-bar" role="toolbar" aria-label="Act on the selected issues" data-testid="bulk-toolbar">
          <span class="bulk-count" data-testid="bulk-count">{{ selected().length }} selected</span>
          <p-button label="Ignore" icon="pi pi-eye-slash" size="small" severity="secondary" [outlined]="true"
                    [disabled]="bulkRunning()" data-testid="bulk-ignore" (onClick)="confirmBulk('IGNORE')" />
          <p-button label="Apply suggested fix" icon="pi pi-check" size="small" severity="secondary" [outlined]="true"
                    [disabled]="bulkRunning()" data-testid="bulk-apply-fix" (onClick)="confirmBulk('APPLY_FIX')" />
          <span class="bulk-severity">
            <p-select [options]="bulkSeverityOptions" [ngModel]="bulkSeverity()" (ngModelChange)="bulkSeverity.set($event)"
                      optionLabel="label" optionValue="value" placeholder="Severity" ariaLabel="Severity to set"
                      size="small" data-testid="bulk-severity" />
            <p-button label="Set severity" size="small" severity="secondary" [outlined]="true"
                      [disabled]="bulkRunning() || !bulkSeverity()" data-testid="bulk-set-severity"
                      (onClick)="confirmBulk('SET_SEVERITY')" />
          </span>
          <p-button label="Mark advisory" icon="pi pi-info-circle" size="small" severity="secondary" [outlined]="true"
                    [disabled]="bulkRunning()" data-testid="bulk-mark-advisory" (onClick)="confirmBulk('MARK_ADVISORY')" />
          <p-button label="Clear selection" size="small" severity="secondary" [text]="true"
                    [disabled]="bulkRunning()" data-testid="bulk-clear" (onClick)="clearSelection()" />
        </div>
      }

      <app-data-table #table scrollHeight="flex" [value]="issues()" [columns]="columns" [loading]="loading()"
                      [rowClickable]="false" [defaultActions]="false" [rows]="25"
                      [selectable]="true" [selectionPageOnly]="true" dataKey="issueId"
                      selectAllLabel="Select every issue on this page" [rowSelectLabel]="selectLabel"
                      (selectionChange)="selected.set($event)"
                      sortField="sortRank" [sortOrder]="-1" searchPlaceholder="Search issues..."
                      [globalFilterFields]="['severity', 'entityType', 'entityName', 'issueText']"
                      testid="open-issues" [emptyTitle]="emptyState().title"
                      [emptyMessage]="emptyState().message" [emptyIcon]="emptyState().icon">
        <div toolbarActions class="open-issues-toolbar-actions">
          <p-select [options]="severityFilterOptions" [ngModel]="minSeverity()"
                    (ngModelChange)="minSeverity.set($event)"
                    optionLabel="label" optionValue="value" ariaLabel="Minimum severity"
                    data-testid="open-issues-min-severity" class="severity-filter" />
          @if (staleCount() > 0) {
            <p-button [label]="hideStale() ? 'Show stale' : 'Hide stale'"
                      [icon]="hideStale() ? 'pi pi-eye' : 'pi pi-eye-slash'"
                      size="small" severity="secondary" [text]="true"
                      data-testid="open-issues-hide-stale"
                      [ariaLabel]="hideStale() ? 'Show issues that may no longer apply' : 'Hide issues that may no longer apply'"
                      [attr.aria-pressed]="hideStale()"
                      (onClick)="hideStale.set(!hideStale())" />
          }
          @if (mustResolveCount() > 0) {
            <p-badge [value]="mustResolveCount().toString()" severity="danger" data-testid="open-issues-badge" />
          }
        </div>
      </app-data-table>
    </app-list-page>

    <ng-template #entityCell let-issue>
      @if (routeFor(issue); as route) {
        <a class="entity-link" data-testid="open-issue-entity-link" [routerLink]="route"
           [fragment]="fragmentFor(issue)" [queryParams]="notesParamsFor(issue)">{{ issue.entityName }}</a>
      } @else {
        <span data-testid="open-issue-entity-name">{{ issue.entityName }}</span>
      }
    </ng-template>
    <ng-template #severityCell let-issue>
      <app-tag data-testid="open-issue-severity" [attr.data-severity]="issue.severity"
               [tone]="severityTone(issue.severity)" [icon]="severityIcon(issue.severity)"
               [label]="formatSeverity(issue.severity)" />
    </ng-template>
    <ng-template #issueCell let-issue>
      <span class="issue-text" [class.stale]="issue.stale" [attr.data-stale]="issue.stale ? 'true' : null"
            data-testid="open-issue-text">{{ issue.issueText }}</span>
      @if (issue.stale) {
        <span [attr.title]="staleTooltip">
          <app-tag data-testid="open-issue-stale" [tone]="'neutral'" icon="pi pi-history" [label]="staleLabel" />
        </span>
      }
    </ng-template>
    <ng-template #requiredCell let-issue>
      @if (issue.mustBeResolved) {
        <span class="must-resolve" data-testid="open-issue-required">Yes</span>
      } @else {
        <span class="optional" data-testid="open-issue-optional">No</span>
      }
    </ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .entity-link { color: var(--p-primary-color); cursor: pointer; text-decoration: underline; }
    .entity-link:hover { opacity: 0.8; }
    /* red-700 (not red-500) so the small bold text clears WCAG AA 4.5:1 on the
       white table cell (issue #141: red-500 on white is only 3.76:1). */
    .must-resolve { color: var(--rq-tag-danger-fg); font-weight: 600; }
    .optional { color: var(--p-text-secondary-color); }
    /* #270: muted; the "May no longer apply" tag carries the meaning, not the colour. */
    .issue-text.stale { opacity: 0.7; }
    .issue-text + span { margin-left: 0.5rem; }
    .open-issues-toolbar-actions { display: flex; align-items: center; gap: var(--rq-space-2); }
    .severity-filter { min-width: 160px; }
    /* #507: the bulk toolbar and the result of a run. */
    .bulk-bar, .bulk-summary {
      display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2);
      padding: var(--rq-space-2) var(--rq-space-3); margin-bottom: var(--rq-space-2);
      border: 1px solid var(--rq-card-border); border-radius: var(--p-border-radius-md, 6px);
    }
    .bulk-summary { flex-direction: column; align-items: stretch; }
    .bulk-summary-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); }
    .bulk-summary-title { font-size: var(--rq-font-size-base, 1rem); margin: 0; }
    .bulk-summary-head p-button { margin-left: auto; }
    .bulk-count { font-weight: 600; margin-right: var(--rq-space-2); }
    .bulk-severity { display: inline-flex; align-items: center; gap: var(--rq-space-1); }
    .bulk-outcomes { margin: var(--rq-space-2) 0 0; padding-left: var(--rq-space-4); }
    .bulk-reason { color: var(--p-text-secondary-color); }
  `]
})
export class OpenIssuesComponent implements OnInit {
  private readonly allIssues = signal<OpenIssueRow[]>([]);
  /** #270: hide issues that may no longer apply. Off by default, not persisted. */
  readonly hideStale = signal(false);
  readonly staleCount = computed(() => this.allIssues().filter(i => i.stale).length);
  /**
   * #338: the lowest severity shown. Filters the rows already loaded; not persisted, and the
   * must-resolve badge still counts every open issue, as it does when stale ones are hidden.
   */
  readonly minSeverity = signal<SeverityFilter>('ALL');
  readonly severityFilterOptions = SEVERITY_FILTER_OPTIONS;
  /** The rows the table shows: every open issue, less those below the minimum and, when hidden, the stale ones. */
  readonly issues = computed(() => {
    const minRank = this.minSeverity() === 'ALL' ? 0 : severityRank(this.minSeverity());
    return this.allIssues().filter(i =>
      i.severityRank >= minRank && !(this.hideStale() && i.stale));
  });
  /** #338: "nothing open" and "nothing at these filters" are different empty pages. */
  readonly emptyState = computed(() => {
    if (this.allIssues().length === 0) {
      return { title: 'No open issues', message: 'All clear — everything in this project is resolved.',
        icon: 'pi-check-circle' };
    }
    const bySeverity = this.minSeverity() !== 'ALL';
    const message = bySeverity && this.hideStale()
      ? 'Lower the severity filter or show stale issues to see the rest.'
      : bySeverity ? 'Lower the severity filter to see the rest.' : 'Show stale issues to see the rest.';
    return { title: 'No issues match the filters', message, icon: 'pi-filter-slash' };
  });
  readonly staleLabel = STALE_LABEL;
  readonly staleTooltip = STALE_TOOLTIP;
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  mustResolveCount = signal(0);

  @ViewChild('entityCell', { static: true }) entityCell!: TemplateRef<{ $implicit: OpenIssueDto }>;
  @ViewChild('requiredCell', { static: true }) requiredCell!: TemplateRef<{ $implicit: OpenIssueDto }>;
  @ViewChild('severityCell', { static: true }) severityCell!: TemplateRef<{ $implicit: OpenIssueDto }>;
  @ViewChild('issueCell', { static: true }) issueCell!: TemplateRef<{ $implicit: OpenIssueDto }>;
  columns: DataTableColumn<OpenIssueDto>[] = [];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly commandService = inject(CommandService);
  private readonly confirmationService = inject(ConfirmationService);

  @ViewChild('table') table?: AppDataTableComponent<OpenIssueDto>;
  /** #507: the rows ticked for a bulk action. */
  readonly selected = signal<OpenIssueDto[]>([]);
  readonly bulkSeverity = signal<IssueSeverity | null>(null);
  readonly bulkSeverityOptions = [
    { label: 'Low', value: 'LOW' }, { label: 'Medium', value: 'MEDIUM' }, { label: 'High', value: 'HIGH' },
  ];
  readonly bulkRunning = signal(false);
  /** #507: the last run's counts and each issue's outcome, with its text, until dismissed. */
  readonly bulkResult = signal<{ label: string; done: number; skipped: number; refused: number; failed: number;
    outcomes: { issueId: number; label: string; outcome: string; reason?: string | null; text: string }[] } | null>(null);
  readonly selectLabel = (row: OpenIssueDto): string => `Select issue: ${row.issueText}`;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'sortRank', header: 'Severity', sortable: true, cellTemplate: this.severityCell },
      { field: 'entityType', header: 'Type', sortable: true },
      { field: 'entityName', header: 'Entity', sortable: true, cellTemplate: this.entityCell },
      { field: 'issueText', header: 'Issue', sortable: true, cellTemplate: this.issueCell },
      { field: 'mustBeResolved', header: 'Required', cellTemplate: this.requiredCell }
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        this.loadIssues();
      }
    });
  }

  async loadIssues(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await firstValueFrom(
        this.http.get<OpenIssueDto[]>(projectApiUrl(this.projectName, 'open-issues'))
      );
      // The server already orders by severity, then fresh before stale (#270); the sort key
      // keeps a client-side re-sort consistent.
      this.allIssues.set(data.map(i => {
        const rank = severityRank(i.severity);
        return { ...i, severityRank: rank, sortRank: rank * 2 + (i.stale ? 0 : 1) };
      }));
      this.mustResolveCount.set(data.filter(i => i.mustBeResolved).length);
    } catch {
      this.errorMessage.set('Failed to load open issues.');
    } finally {
      this.loading.set(false);
    }
  }

  /** #507: asks before running a bulk action, naming it and how many issues it applies to. */
  confirmBulk(action: BulkAction): void {
    const count = this.selected().length;
    const meta = BULK_ACTIONS[action];
    const what = action === 'SET_SEVERITY'
      ? `${meta.verb} ${severityLabel(this.bulkSeverity() ?? '')}`
      : meta.verb;
    this.confirmationService.confirm({
      header: `${what}: ${count} ${count === 1 ? 'issue' : 'issues'}?`,
      message: `${meta.explain} Issues it doesn't fit are skipped and listed afterwards.`,
      acceptLabel: what,
      rejectLabel: 'Cancel',
      accept: () => void this.runBulk(action),
    });
  }

  async runBulk(action: BulkAction): Promise<void> {
    const rows = this.selected();
    const texts = new Map(rows.map(r => [r.issueId, r.issueText]));
    const input: Record<string, unknown> = {
      projectName: this.projectName, issueIds: rows.map(r => r.issueId), action,
    };
    if (action === 'SET_SEVERITY') {
      input['severity'] = this.bulkSeverity();
    }
    this.bulkRunning.set(true);
    this.errorMessage.set(null);
    try {
      const result = await this.commandService.execute<BulkResolveIssuesResult>('BulkResolveIssues', input);
      if (!result.success || !result.entity) {
        this.errorMessage.set(result.error ?? 'The bulk action failed.');
        return;
      }
      const r = result.entity;
      this.bulkResult.set({
        label: r.done > 0 ? BULK_ACTIONS[action].done : BULK_ACTIONS[action].none, done: r.done, skipped: r.skipped, refused: r.refused, failed: r.failed,
        outcomes: r.outcomes.map(o => ({ issueId: o.issueId, outcome: o.outcome, reason: o.reason,
          label: BULK_OUTCOME_LABELS[o.outcome] ?? o.outcome, text: texts.get(o.issueId) ?? `Issue ${o.issueId}` })),
      });
      this.clearSelection();
      await this.loadIssues();
    } finally {
      this.bulkRunning.set(false);
    }
  }

  clearSelection(): void {
    this.table?.clearSelection();
    this.selected.set([]);
  }

  severityTone(severity: string): RqTone {
    return issueSeverityTone(severity);
  }

  severityIcon(severity: string): string {
    return issueSeverityIcon(severity);
  }

  formatSeverity(severity: string): string {
    return severityLabel(severity);
  }

  /** Router link array for the issue's entity, or null when the type has no route. */
  routeFor(issue: OpenIssueDto): (string | number)[] | null {
    return entityRoute(this.projectName, issue.entityType, issue.entityId, issue.entityKey);
  }

  /** #609: a project's issue opens the overview at its notes and issues. */
  fragmentFor(issue: OpenIssueDto): string | undefined {
    return entityFragment(issue.entityType);
  }

  /** #625: a use case's issue opens its Notes & issues tab. */
  notesParamsFor(issue: OpenIssueDto): Params | undefined {
    return entityNotesParams(issue.entityType);
  }
}
