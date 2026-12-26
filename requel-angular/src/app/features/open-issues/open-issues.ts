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
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, TemplateRef, ViewChild, afterNextRender, afterRenderEffect, computed, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ConfirmationService, MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { MenuModule } from '@openng/optimus-ui/menu';
import { SelectModule } from '@openng/optimus-ui/select';
import { projectApiUrl } from '../../core/api-url';
import { CommandService } from '../../core/command.service';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { QueryPatch, QueryStateService } from '../../core/query-state.service';
import { ISSUE_SEVERITY_OPTIONS, IssueSeverity, STALE_LABEL, STALE_TOOLTIP, severityLabel, severityRank } from '../../models/annotation';
import { BULK_ACTIONS, BULK_OUTCOME_LABELS, BulkAction, BulkResolveIssuesResult } from '../../models/bulk-issues';
import { OpenIssueDto } from '../../models/open-issue';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { entityFragment, entityNotesParams, entityRoute, entityTypeLabel } from '../../shared/entity-routes';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { RqTone, issueSeverityIcon, issueSeverityTone } from '../../shared/severity';
import { IssueDiscussionComponent } from './issue-discussion';

/**
 * A row with its item's type in words, who raised it, its severity's numeric rank (#271) and the
 * Severity column's sort key (#270). The table sorts on the key, not the name (alphabetically
 * HIGH < LOW < MEDIUM): severity first, then fresh before stale, so sorting descending lists a fresh
 * HIGH, a stale HIGH, a fresh MEDIUM...
 */
type OpenIssueRow = OpenIssueDto & { typeLabel: string; raisedBy: string; severityRank: number; sortRank: number };

/** #622: which issues the table shows by whether they have to be resolved, in the `scope` parameter. */
type Scope = 'required' | 'advisory';

/** #338: the severity filter's choices, a minimum: everything, MEDIUM and HIGH, or HIGH alone. */
type SeverityFilter = 'ALL' | 'MEDIUM' | 'HIGH';
const SEVERITY_FILTER_OPTIONS: { label: string; value: SeverityFilter }[] = [
  { label: 'All severities', value: 'ALL' },
  { label: 'Medium and up', value: 'MEDIUM' },
  { label: 'High only', value: 'HIGH' },
];

/**
 * A project's open issues: filtered by whether they have to be resolved, severity, item type and text,
 * all kept in the URL (#622), with bulk actions on the ticked ones (#507). An issue opens in place, its
 * discussion in a row under its own; `issue=<id>` in the URL is the open one, so a link can open it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-open-issues',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, IssueDiscussionComponent, RouterLink, ButtonModule,
    MenuModule, SelectModule, FormsModule, SubmitErrorComponent, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Open issues" layout="open" [fill]="true" [showSearch]="false">
      @if (counted()) {
        <p summary class="counts" data-testid="open-issues-counts">
          <span data-testid="open-issues-total"><strong>{{ allIssues().length }}</strong> open</span>
          @if (requiredCount(); as required) {
            <span class="required" data-testid="open-issues-required-count"><strong>{{ required }}</strong>
              {{ required === 1 ? 'requires' : 'require' }} resolution</span>
          }
        </p>
      }
      <app-submit-error [message]="bulkError()" testid="bulk-error" />
      @if (selected().length || bulkRunning()) {
        <!-- Only while it can open: closed, Optimus UI still renders an unnamed alertdialog host (axe). -->
        <p-confirmDialog />
      }
      <div role="status">
        @if (notice(); as text) { <p class="notice" data-testid="open-issues-notice">{{ text }}</p> }
      </div>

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

      @if (counted() && allIssues().length) {
        <div class="scopes" role="group" aria-label="Issues to show">
          @for (s of scopes(); track s.label) {
            <button type="button" class="scope" [attr.aria-pressed]="scope() === s.value"
                    [attr.data-testid]="'open-issues-scope-' + (s.value ?? 'all')" (click)="list.set({ scope: s.value })">
              {{ s.label }} <span class="scope-count">{{ s.count }}</span>
            </button>
          }
        </div>
      }

      <app-data-table #table scrollHeight="flex" [list]="list" [noun]="['issue', 'issues']"
                      [value]="issues()" [totalRows]="allIssues().length" [columns]="columns"
                      [loading]="loading()" [loadError]="loadError()" (retry)="loadIssues()"
                      [rowClickable]="false" [rows]="25" [expandedRow]="expandedRow()"
                      [selectable]="true" [selectionPageOnly]="true" dataKey="issueId"
                      selectAllLabel="Select every issue on this page" [rowSelectLabel]="selectLabel"
                      (selectionChange)="selected.set($event)"
                      [globalFilterFields]="['severity', 'typeLabel', 'entityName', 'issueText', 'raisedBy']"
                      testid="open-issues" emptyTitle="No open issues" emptyIcon="pi-check-circle"
                      emptyMessage="All clear — everything in this project is resolved.">
        <div toolbarActions class="filters">
          <p-select [options]="severityFilterOptions" [ngModel]="minSeverity()" (ngModelChange)="chooseSeverity($event)"
                    optionLabel="label" optionValue="value" ariaLabel="Minimum severity"
                    data-testid="open-issues-min-severity" class="filter" />
          <p-select [options]="typeOptions()" [ngModel]="itemType()" (ngModelChange)="list.set({ type: $event })"
                    optionLabel="label" optionValue="value" ariaLabel="Item type"
                    data-testid="open-issues-item-type" class="filter" />
          @if (staleCount() > 0) {
            <p-button [label]="hideStale() ? 'Show stale' : 'Hide stale'"
                      [icon]="hideStale() ? 'pi pi-eye' : 'pi pi-eye-slash'"
                      size="small" severity="secondary" [text]="true"
                      data-testid="open-issues-hide-stale"
                      [ariaLabel]="hideStale() ? 'Show stale issues, which may no longer apply' : 'Hide stale issues, which may no longer apply'"
                      (onClick)="list.set({ stale: hideStale() ? null : 'hide' })" />
          }
        </div>
        @if (selected().length) {
          <div filterPanel class="bulk-bar rq-strip" role="toolbar" aria-label="Act on the selected issues" data-testid="bulk-toolbar">
            <span class="bulk-count" data-testid="bulk-count">{{ selected().length }} selected</span>
            <p-button label="Clear selection" icon="pi pi-times" iconPos="right" size="small" [text]="true"
                      [disabled]="bulkRunning()" data-testid="bulk-clear" (onClick)="clearSelection()" />
            <span class="bulk-actions">
              <p-button label="Apply suggested fix" icon="pi pi-check" size="small"
                        [disabled]="bulkRunning()" data-testid="bulk-apply-fix" (onClick)="confirmBulk('APPLY_FIX')" />
              <p-button label="Set severity" icon="pi pi-chevron-down" iconPos="right" size="small" severity="secondary"
                        [outlined]="true" [disabled]="bulkRunning()" data-testid="bulk-set-severity"
                        (onClick)="severityMenu.toggle($event)" />
              <p-button label="More actions" icon="pi pi-chevron-down" iconPos="right" size="small" severity="secondary"
                        [outlined]="true" [disabled]="bulkRunning()" data-testid="bulk-more"
                        (onClick)="moreMenu.toggle($event)" />
            </span>
          </div>
        }
        <ng-template #rowActions let-issue>
          <button type="button" class="rq-action-link disclosure" [attr.data-toggle]="rowName(issue)"
                  data-testid="open-issue-toggle" [attr.aria-expanded]="issue === expandedRow()"
                  [attr.aria-controls]="issue === expandedRow() ? panelId(issue) : null"
                  [attr.aria-label]="(issue === expandedRow() ? 'Hide issue: ' : 'Open issue: ') + issue.issueText"
                  (click)="toggle(issue)">
            <span class="disclosure-text">{{ issue === expandedRow() ? 'Hide issue' : 'Open issue' }}</span>
            <i [class]="issue === expandedRow() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
          </button>
        </ng-template>
        <ng-template #rowExpansion let-issue>
          <app-issue-discussion [projectName]="list.projectName()" [issue]="issue" [panelId]="panelId(issue)"
                                [linkState]="list.linkState()" (followed)="list.remember(rowName(issue))"
                                (settled)="onSettled(issue)" (gone)="onGone(issue, $event)" (answered)="onGone(issue, $event)" />
        </ng-template>
      </app-data-table>
    </app-list-page>

    <p-menu #severityMenu [popup]="true" [model]="severityItems" appendTo="body" />
    <p-menu #moreMenu [popup]="true" [model]="moreItems" appendTo="body" />

    <ng-template #issueCell let-issue>
      <span class="issue-text" [class.clamped]="issue !== expandedRow()" [class.stale]="issue.stale"
            [attr.data-stale]="issue.stale ? 'true' : null" data-testid="open-issue-text">{{ issue.issueText }}</span>
      @if (issue.raisedBy) { <span class="under" data-testid="open-issue-raised-by">{{ issue.raisedBy }}</span> }
    </ng-template>
    <ng-template #entityCell let-issue>
      <span class="item">
      @if (routeFor(issue); as route) {
        <a class="rq-item-link" data-testid="open-issue-entity-link" [routerLink]="route" [state]="list.linkState()"
           [fragment]="fragmentFor(issue)" [queryParams]="notesParamsFor(issue)" [attr.data-row]="rowName(issue)"
           (click)="list.remember(rowName(issue))">{{ issue.entityName }}</a>
      } @else {
        <span data-testid="open-issue-entity-name">{{ issue.entityName }}</span>
      }
      <span class="under">{{ issue.typeLabel }}</span>
      </span>
    </ng-template>
    <ng-template #severityCell let-issue>
      <app-tag data-testid="open-issue-severity" [attr.data-severity]="issue.severity"
               [tone]="severityTone(issue.severity)" [icon]="severityIcon(issue.severity)"
               [label]="formatSeverity(issue.severity)" />
    </ng-template>
    <ng-template #resolutionCell let-issue>
      <span class="resolution">
        @if (issue.mustBeResolved) {
          <app-tag data-testid="open-issue-required" [tone]="'danger'" label="Required" />
        } @else {
          <app-tag data-testid="open-issue-optional" [tone]="'neutral'" label="Advisory" />
        }
        @if (issue.stale) {
          <app-tag data-testid="open-issue-stale" [tone]="'neutral'" icon="pi pi-history" [label]="staleLabel"
                   [attr.title]="staleTooltip" />
        }
      </span>
    </ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .counts { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-3); margin: var(--rq-space-2) 0 0;
      letter-spacing: normal; color: var(--p-text-secondary-color); }
    .counts strong { color: var(--p-text-color); }
    .counts .required { padding-left: var(--rq-space-3); border-left: 1px solid var(--rq-card-border); }
    .counts .required, .counts .required strong { color: var(--rq-tag-danger-fg); }
    .notice { margin: 0 0 var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4); border-radius: var(--rq-radius-md);
      background: var(--rq-tag-info-bg); color: var(--rq-tag-info-fg); overflow-wrap: anywhere; }
    .scopes { display: flex; flex: none; flex-wrap: wrap; gap: var(--rq-space-2); margin-bottom: var(--rq-space-3); }
    .scope { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: 2.5rem; padding: 0 var(--rq-space-3);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md); background: var(--rq-card-bg);
      font: inherit; font-weight: var(--rq-font-weight-semibold); color: var(--p-text-color); cursor: pointer; }
    .scope:hover { background: var(--rq-tint-bg); }
    .scope[aria-pressed='true'] { border-color: currentColor; background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg); }
    .scope-count { padding: 0 var(--rq-space-2); border-radius: var(--rq-radius-md); font-size: var(--rq-font-size-sm);
      background: var(--rq-tag-neutral-bg); color: var(--rq-tag-neutral-fg); }
    .scope[aria-pressed='true'] .scope-count { background: var(--rq-card-bg); color: inherit; }
    .filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .filter { min-width: 10rem; }
    .issue-text { display: block; min-width: 14rem; font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    /* All of it shows once the issue is open. */
    .issue-text.clamped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    /* #270: muted; the "May no longer apply" tag carries the meaning, not the colour. */
    .issue-text.stale { color: var(--p-text-secondary-color); }
    .under { display: block; color: var(--p-text-secondary-color); }
    .resolution { display: inline-flex; flex-wrap: wrap; gap: var(--rq-space-1); }
    .item { display: block; min-width: 13rem; }
    .disclosure { white-space: nowrap; }
    /* On a phone the button is the arrow alone, which leaves the room to the issue. */
    @container (max-width: 47.99rem) {
      .disclosure-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .disclosure { justify-content: center; min-width: 2rem; min-height: 2rem; }
    }
    /* #507: the bulk toolbar and the result of a run. */
    .bulk-bar, .bulk-summary { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); margin-bottom: var(--rq-space-3); }
    .bulk-actions { display: inline-flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-left: auto;
      /* The default grey is under AA on the strip. */
      --p-button-outlined-secondary-color: var(--p-text-color); }
    .bulk-count { font-weight: 600; }
    .bulk-summary { flex-direction: column; align-items: stretch; padding: var(--rq-space-2) var(--rq-space-3);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md); background: var(--rq-card-bg); }
    .bulk-summary-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); }
    .bulk-summary-title { font-size: var(--rq-font-size-base, 1rem); margin: 0; }
    .bulk-summary-head p-button { margin-left: auto; }
    .bulk-outcomes { max-height: 12rem; overflow: auto; margin: var(--rq-space-2) 0 0; padding-left: var(--rq-space-4); }
    .bulk-reason { color: var(--p-text-secondary-color); }
  `]
})
export class OpenIssuesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly commandService = inject(CommandService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly assistantsService = inject(ProjectAssistantsService);
  private readonly queryState = inject(QueryStateService);

  /** #622: the filters, the text, the sort and the page, kept in the URL. */
  readonly list = listState('open-issues', { sort: '-sortRank', filters: ['scope', 'severity', 'type', 'stale'] });
  readonly table = viewChild.required<AppDataTableComponent<OpenIssueRow>>('table');

  private readonly loaded = signal<OpenIssueDto[]>([]);
  /** The assistants' names by `source`; without them a row says only that an assistant raised it. */
  private readonly assistantNames = signal<ReadonlyMap<string, string>>(new Map());
  /** The read of those names. The list waits for it, since the rows, and an open discussion, are made again when they change. */
  private namesRead: Promise<void> = Promise.resolve();
  /** Every open issue in the project, whatever the filters. */
  readonly allIssues = computed<OpenIssueRow[]>(() => this.loaded().map(i => {
    const rank = severityRank(i.severity);
    return { ...i, typeLabel: entityTypeLabel(i.entityType), severityRank: rank, sortRank: rank * 2 + (i.stale ? 0 : 1),
      raisedBy: i.source ? this.assistantNames().get(i.source) ?? 'Raised by an assistant' : '' };
  }));
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** The counts are for the whole project, so they wait for the list and go when it can't be read. */
  readonly counted = computed(() => !this.loadError() && (!this.loading() || this.allIssues().length > 0));
  readonly requiredCount = computed(() => this.allIssues().filter(i => i.mustBeResolved).length);
  readonly staleCount = computed(() => this.allIssues().filter(i => i.stale).length);

  readonly scope = computed<Scope | null>(() => {
    const scope = this.list.param('scope');
    return scope === 'required' || scope === 'advisory' ? scope : null;
  });
  readonly scopes = computed<{ label: string; value: Scope | null; count: number }[]>(() => [
    { label: 'All issues', value: null, count: this.allIssues().length },
    { label: 'Requires resolution', value: 'required', count: this.requiredCount() },
    { label: 'Advisory', value: 'advisory', count: this.allIssues().length - this.requiredCount() },
  ]);
  /** #338: the lowest severity shown. */
  readonly minSeverity = computed<SeverityFilter>(() =>
    SEVERITY_FILTER_OPTIONS.find(o => o.value === this.list.param('severity'))?.value ?? 'ALL');
  readonly severityFilterOptions = SEVERITY_FILTER_OPTIONS;
  /** The item type shown, by its label: both kinds of stakeholder are one choice. */
  readonly itemType = computed(() => this.list.param('type'));
  /** The types that have an open issue, and the one in the URL even when it has none now. */
  readonly typeOptions = computed<{ label: string; value: string | null }[]>(() => {
    const types = new Set(this.allIssues().map(i => i.typeLabel));
    const chosen = this.itemType();
    if (chosen) types.add(chosen);
    return [{ label: 'All item types', value: null }, ...[...types].sort().map(t => ({ label: t, value: t }))];
  });
  /** #270: hide issues that may no longer apply. */
  readonly hideStale = computed(() => this.list.param('stale') === 'hide');

  /** What each of the page's own filters leaves, by its query parameter. */
  private readonly filters: Record<string, (row: OpenIssueRow) => boolean> = {
    scope: row => this.scope() === null || row.mustBeResolved === (this.scope() === 'required'),
    severity: row => this.minSeverity() === 'ALL' || row.severityRank >= severityRank(this.minSeverity()),
    type: row => !this.itemType() || row.typeLabel === this.itemType(),
    stale: row => !this.hideStale() || !row.stale,
  };
  /** The rows the table gets, which it then filters by the text. */
  readonly issues = computed(() => this.allIssues().filter(row => Object.values(this.filters).every(keeps => keeps(row))));

  /** #622: the open issue's id, from the URL. */
  private readonly openId = computed(() => Number(this.list.param('issue')) || null);
  /** The row it is open under. An issue on two items has two, and the URL doesn't say which. */
  private readonly openedFrom = signal<string | null>(null);
  readonly expandedRow = computed<OpenIssueRow | null>(() =>
    this.allIssues().find(r => r.issueId === this.openId() && this.rowName(r) === this.openedFrom()) ?? null);
  /** The issue already shown open. One that isn't was asked for by a link, and is brought into view. */
  private shownId: number | null = null;
  /** The issue filters were last cleared for, so that it is done once. */
  private clearedFor: number | null = null;
  /** The row to scroll to its discussion, once that has loaded. */
  private scrollTo: string | null = null;
  /** #622: why an issue that was asked for isn't there. */
  readonly notice = signal<string | null>(null);

  readonly staleLabel = STALE_LABEL;
  readonly staleTooltip = STALE_TOOLTIP;

  @ViewChild('entityCell', { static: true }) entityCell!: TemplateRef<{ $implicit: OpenIssueRow }>;
  @ViewChild('resolutionCell', { static: true }) resolutionCell!: TemplateRef<{ $implicit: OpenIssueRow }>;
  @ViewChild('severityCell', { static: true }) severityCell!: TemplateRef<{ $implicit: OpenIssueRow }>;
  @ViewChild('issueCell', { static: true }) issueCell!: TemplateRef<{ $implicit: OpenIssueRow }>;
  columns: DataTableColumn<OpenIssueRow>[] = [];

  private projectName = '';
  /** The latest load of the list; an earlier one's answer is dropped. */
  private latestLoad = 0;

  /** #507: the issues ticked for a bulk action. */
  readonly selected = signal<OpenIssueDto[]>([]);
  readonly severityItems: MenuItem[] = ISSUE_SEVERITY_OPTIONS.map(o =>
    ({ label: o.label, command: () => this.confirmBulk('SET_SEVERITY', o.value) }));
  readonly moreItems: MenuItem[] = [
    { label: 'Ignore', icon: 'pi pi-eye-slash', command: () => this.confirmBulk('IGNORE') },
    { label: 'Mark advisory', icon: 'pi pi-info-circle', command: () => this.confirmBulk('MARK_ADVISORY') },
  ];
  readonly bulkRunning = signal(false);
  readonly bulkError = signal<string | null>(null);
  /** #507: the last run's counts and each issue's outcome, with its text, until dismissed. */
  readonly bulkResult = signal<{ label: string; done: number; skipped: number; refused: number; failed: number;
    outcomes: { issueId: number; label: string; outcome: string; reason?: string | null; text: string }[] } | null>(null);
  readonly selectLabel = (row: OpenIssueDto): string => `Select issue: ${row.issueText}`;

  constructor() {
    // After the render, when the table has worked out its page from the same filters.
    afterRenderEffect(() => {
      const id = this.openId();
      if (id === null) {
        this.shownId = this.clearedFor = null;
        this.openedFrom.set(null);
        return;
      }
      if (this.loading() || this.loadError()) return;
      const [page, matches] = [this.table().pageRows(), this.table().matches()];
      // Of an issue's rows, one the filters leave comes before one they would have to be cleared for.
      const rows = this.allIssues().filter(r => r.issueId === id);
      const row = this.expandedRow() ?? rows.find(r => page.includes(r)) ?? rows.find(r => matches.includes(r)) ?? rows[0] ?? null;
      const onPage = row !== null && page.includes(row);
      const inList = row !== null && matches.includes(row);
      untracked(() => this.placeOpenIssue(id, row, onPage, inList));
    });
  }

  ngOnInit(): void {
    this.columns = [
      { field: 'issueText', header: 'Issue', sortable: true, cellTemplate: this.issueCell },
      { field: 'entityName', header: 'Project item', sortable: true, cellTemplate: this.entityCell },
      { field: 'sortRank', header: 'Severity', sortable: true, cellTemplate: this.severityCell },
      { field: 'mustBeResolved', header: 'Resolution', cellTemplate: this.resolutionCell },
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        // The last project's rows, ticks and results are nothing to this one.
        this.loaded.set([]);
        this.assistantNames.set(new Map());
        this.table().clearSelection();
        this.bulkResult.set(null);
        this.bulkError.set(null);
        this.notice.set(null);
        this.shownId = this.clearedFor = null;
        this.namesRead = this.loadAssistantNames();
        void this.loadIssues();
      }
    });
  }

  async loadIssues(): Promise<void> {
    const load = ++this.latestLoad;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      // The server orders by severity, then fresh before stale (#270), then type and name; the
      // table's sort keeps that order between equals.
      const issues = await firstValueFrom(
        this.http.get<OpenIssueDto[]>(projectApiUrl(this.projectName, 'open-issues')));
      await this.namesRead;
      if (load !== this.latestLoad) return;
      this.loaded.set(issues);
      // An issue that is no longer open can't stay ticked for a bulk action.
      const open = new Set(issues.map(i => i.issueId));
      if (this.selected().some(i => !open.has(i.issueId))) {
        this.table().onSelectionChange(this.allIssues().filter(r => this.selected().some(i => i.issueId === r.issueId)));
      }
    } catch {
      if (load === this.latestLoad) this.loadError.set('Failed to load open issues.');
    } finally {
      if (load === this.latestLoad) this.loading.set(false);
    }
  }

  private async loadAssistantNames(): Promise<void> {
    const project = this.projectName;
    try {
      const assistants = await this.assistantsService.list(project);
      if (project === this.projectName) {
        this.assistantNames.set(new Map(assistants.map(a => [`ASSISTANT:${a.assistantId}`, `${a.displayName} assistant`])));
      }
    } catch {
      // The rows say "Raised by an assistant" instead.
    }
  }

  chooseSeverity(severity: SeverityFilter): void {
    this.list.set({ severity: severity === 'ALL' ? null : severity });
  }

  /** Names a row: an issue on two items has a row for each. */
  rowName(row: OpenIssueDto): string {
    return `${row.issueId}-${row.entityType}-${row.entityId}`;
  }

  panelId(row: OpenIssueDto): string {
    return `issue-discussion-${this.rowName(row)}`;
  }

  /** #622: opens an issue under its row, closing the one that was open, or closes it. */
  toggle(row: OpenIssueRow): void {
    this.notice.set(null);
    if (row === this.expandedRow()) {
      this.setOpen(null);
      return;
    }
    this.openedFrom.set(this.rowName(row));
    this.scrollTo = this.rowName(row);
    this.shownId = row.issueId;
    this.setOpen(row.issueId);
  }

  /** Not through the list state: opening an issue stays on the page. */
  private setOpen(id: number | null): void {
    void this.queryState.update(this.route, { issue: id === null ? null : String(id) });
  }

  /**
   * #622: the open issue against what the table shows. One that a filter, a sort, another page or a
   * bulk action took away is closed. One a link asked for is brought into view instead, clearing only
   * the filters that hide it.
   */
  private placeOpenIssue(id: number, row: OpenIssueRow | null, onPage: boolean, inList: boolean): void {
    if (onPage) {
      if (this.shownId !== id) this.scrollTo = this.rowName(row!);
      this.shownId = id;
      this.openedFrom.set(this.rowName(row!));
    } else if (row === null || this.shownId === id || (!inList && this.clearedFor === id)) {
      if (row === null && this.shownId !== id) this.notice.set('That issue is no longer open.');
      this.setOpen(null);
    } else if (inList) {
      this.table().showRow(row);
    } else {
      this.clearedFor = id;
      const hiding: QueryPatch = Object.fromEntries(
        Object.entries(this.filters).filter(([, keeps]) => !keeps(row)).map(([name]) => [name, null]));
      this.list.set(this.table().matchesText(row) ? hiding : { ...hiding, q: null });
    }
  }

  /** The first time an issue's discussion shows, scrolls so that it and its row can be read. */
  onSettled(row: OpenIssueRow): void {
    if (this.scrollTo !== this.rowName(row)) return;
    this.scrollTo = null;
    afterNextRender(() => {
      this.host.nativeElement.querySelector('.dt-expansion')?.scrollIntoView?.({ block: 'nearest' });
      this.toggleOf(row)?.closest('tr')?.scrollIntoView?.({ block: 'nearest' });
    }, { injector: this.injector });
  }

  /** The issue was resolved or removed elsewhere since the list was loaded, or answered here (#647). */
  async onGone(row: OpenIssueRow, why: string | null): Promise<void> {
    this.notice.set(why ?? `“${row.issueText}” is no longer open.`);
    this.setOpen(null);
    await this.loadIssues();
    this.keepFocus();
  }

  private toggleOf(row: OpenIssueRow): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[data-toggle="${this.rowName(row)}"]`);
  }

  /** Puts the focus on the filter box when what had it went away with the rows or the toolbar. */
  private keepFocus(): void {
    // The page may have been left while a bulk action or the list was on its way.
    if (this.destroyRef.destroyed) return;
    afterNextRender(() => {
      const focused = document.activeElement;
      if (!focused || focused === document.body || !focused.isConnected || focused.closest('[role="alertdialog"]')) {
        this.table().focusFilter();
      }
    }, { injector: this.injector });
  }

  /** #507: asks before running a bulk action, naming it and how many issues it applies to. */
  confirmBulk(action: BulkAction, severity?: IssueSeverity): void {
    const count = this.selected().length;
    const meta = BULK_ACTIONS[action];
    const what = severity ? `${meta.verb} ${severityLabel(severity)}` : meta.verb;
    this.confirmationService.confirm({
      header: `${what}: ${count} ${count === 1 ? 'issue' : 'issues'}?`,
      message: `${meta.explain} Issues it doesn't fit are skipped and listed afterwards.`,
      acceptLabel: what,
      rejectLabel: 'Cancel',
      accept: () => void this.runBulk(action, severity),
    });
  }

  async runBulk(action: BulkAction, severity?: IssueSeverity): Promise<void> {
    const rows = this.selected();
    const project = this.projectName;
    const texts = new Map(rows.map(r => [r.issueId, r.issueText]));
    this.bulkRunning.set(true);
    this.bulkError.set(null);
    this.notice.set(null);
    try {
      const result = await this.commandService.execute<BulkResolveIssuesResult>('BulkResolveIssues',
        { projectName: project, issueIds: rows.map(r => r.issueId), action, ...(severity ? { severity } : {}) });
      if (project !== this.projectName) return;
      if (!result.success || !result.entity) {
        this.bulkError.set(result.error ?? 'The bulk action failed.');
        return;
      }
      const r = result.entity;
      this.bulkResult.set({
        label: r.done > 0 ? BULK_ACTIONS[action].done : BULK_ACTIONS[action].none, done: r.done, skipped: r.skipped, refused: r.refused, failed: r.failed,
        outcomes: r.outcomes.map(o => ({ issueId: o.issueId, outcome: o.outcome, reason: o.reason,
          label: BULK_OUTCOME_LABELS[o.outcome] ?? o.outcome, text: texts.get(o.issueId) ?? `Issue ${o.issueId}` })),
      });
      if (this.destroyRef.destroyed) return;
      this.table().clearSelection();
      await this.loadIssues();
    } finally {
      this.bulkRunning.set(false);
      this.keepFocus();
    }
  }

  clearSelection(): void {
    this.table().clearSelection();
    this.keepFocus();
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
