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
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoverageBarComponent, CoverageLegendComponent } from '../../shared/coverage-bar';
import { CoverageRow, TraceabilityCoverageDto, coverageRows } from '../../models/traceability';
import { applicableKinds, gapsParams, traceRoute } from './trace-links';

/**
 * Coverage (#617): how many of the checked items have a gap, for all of them and then per type, each
 * with a link to its gaps. An item with several gaps counts once here; Gaps lists each finding.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability-coverage-view',
  standalone: true,
  imports: [RouterLink, CoverageBarComponent, CoverageLegendComponent],
  template: `
    <section aria-labelledby="trace-coverage-title">
      <h2 id="trace-coverage-title" class="rq-heading">Project coverage</h2>
      <p class="intro">Each item is counted once, even if it has several gaps.</p>
      <!-- The roles keep it a table to assistive technology when a narrow screen lays the rows out as blocks. -->
      <table class="rq-panel coverage" role="table" aria-labelledby="trace-coverage-title" data-testid="trace-coverage">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Item type</th>
            <th role="columnheader" scope="col" class="legend"><app-coverage-legend /></th>
            <th role="columnheader" scope="col">Count</th>
            <th role="columnheader" scope="col"><span class="rq-visually-hidden">Gaps</span></th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" class="total" data-testid="trace-coverage-all">
            <th role="rowheader" scope="row">
              <span class="name">All checked items</span>
              <span class="checks">Across all traceability checks</span>
            </th>
            @if (total().eligible > 0) {
              <td role="cell" class="bar"><app-coverage-bar [eligible]="total().eligible" [gaps]="total().gaps" /></td>
              <td role="cell" class="count"><strong>{{ total().gaps }}</strong> of {{ total().eligible }} with gaps</td>
              <td role="cell" class="action">
                @if (total().gaps > 0) {
                  <a class="rq-action-link" [routerLink]="route()" [queryParams]="allGaps"
                     data-testid="trace-view-all-gaps" (click)="viewGaps.emit()">
                    View all gaps <i class="pi pi-arrow-right" aria-hidden="true"></i>
                  </a>
                } @else {
                  <span class="clear"><i class="pi pi-check-circle" aria-hidden="true"></i> No gaps</span>
                }
              </td>
            } @else {
              <td role="cell" colspan="3" class="none">No items to check yet</td>
            }
          </tr>
          @for (row of rows(); track row.type.entityType) {
            <tr role="row" [attr.data-testid]="'trace-coverage-' + row.type.entityType">
              <th role="rowheader" scope="row">
                <span class="name">{{ row.type.label }}</span>
                <span class="checks">{{ checks(row) }}</span>
              </th>
              @if (row.state === 'counted') {
                <td role="cell" class="bar"><app-coverage-bar [eligible]="row.eligible" [gaps]="row.gaps" /></td>
                <td role="cell" class="count"><strong>{{ row.gaps }}</strong> of {{ row.eligible }} with gaps</td>
                <td role="cell" class="action">
                  @if (row.gaps > 0) {
                    <a class="rq-action-link" [routerLink]="route()" [queryParams]="gapsOf(row)"
                       [attr.aria-label]="'View gaps: ' + row.type.label" data-testid="trace-view-gaps"
                       (click)="viewGaps.emit()">
                      View gaps <i class="pi pi-arrow-right" aria-hidden="true"></i>
                    </a>
                  } @else {
                    <span class="clear"><i class="pi pi-check-circle" aria-hidden="true"></i> No gaps</span>
                  }
                </td>
              } @else {
                <td role="cell" colspan="3" class="none">
                  {{ row.state === 'none' ? 'No items to check' : 'Not available' }}
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .intro { margin: var(--rq-space-1) 0 var(--rq-space-4); color: var(--p-text-secondary-color); }
    .coverage { width: 100%; border-collapse: separate; border-spacing: 0; }
    th, td { padding: var(--rq-space-3) var(--rq-space-4); text-align: left; vertical-align: middle; }
    tbody > tr > * { border-top: 1px solid var(--rq-card-border); }
    thead { background: var(--rq-tint-bg); }
    thead th { font-size: var(--rq-text-label-size); font-weight: var(--rq-text-label-weight); }
    .total { background: var(--rq-tint-bg); }
    .bar { width: 36%; }
    .bar app-coverage-bar { height: 8px; }
    .count, .action { white-space: nowrap; }
    .name { display: block; font-weight: var(--rq-font-weight-bold); }
    .checks { display: block; font-weight: var(--rq-font-weight-normal); font-size: var(--rq-text-helper-size); }
    .checks, .count, .none { color: var(--p-text-secondary-color); }
    .total .name, .total strong { font-size: var(--rq-text-subheading-size); }
    strong { color: var(--p-text-color); }
    .clear { display: inline-flex; align-items: center; gap: var(--rq-space-2); color: var(--rq-tag-success-fg); }

    @media (max-width: 48rem) {
      thead tr { display: block; }
      thead th:not(.legend) { display: none; }
      thead .legend { display: block; }
      tbody tr { display: grid; grid-template-columns: 1fr auto; align-items: center;
        gap: var(--rq-space-2) var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
        border-top: 1px solid var(--rq-card-border); }
      tbody tr > * { padding: 0; border: 0; }
      tbody th, .bar, .none { grid-column: 1 / -1; width: auto; }
    }
  `],
})
export class TraceabilityCoverageViewComponent {
  readonly projectName = input.required<string>();
  readonly coverage = input.required<readonly TraceabilityCoverageDto[]>();
  /** One of the links to Gaps was followed, so Gaps should take the focus. */
  readonly viewGaps = output<void>();

  readonly route = computed(() => traceRoute(this.projectName()));
  readonly rows = computed(() => coverageRows(this.coverage()));
  readonly total = computed(() => this.rows().reduce(
    (sum, r) => ({ eligible: sum.eligible + r.eligible, gaps: sum.gaps + r.gaps }), { eligible: 0, gaps: 0 }));
  private readonly modeled = computed(() => this.rows().some(r => r.type.entityType === 'SolutionElement'));
  readonly allGaps = gapsParams();

  gapsOf(row: CoverageRow) {
    return gapsParams(applicableKinds(row.type, this.modeled()));
  }

  /** What is checked: without a solution model, a use case is only checked for its goals. */
  checks(row: CoverageRow): string {
    return row.type.entityType === 'UseCase' && !this.modeled() ? 'Goal links' : row.type.checks;
  }
}
