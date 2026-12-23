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
import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TraceabilityService } from '../../core/traceability.service';
import { TraceabilityCoverageDto } from '../../models/traceability';

/** One type's coverage: counted, none of the type yet, or missing from the response. */
interface CoverageRow {
  entityType: string;
  label: string;
  state: 'counted' | 'none' | 'unknown';
  eligible: number;
  gaps: number;
}

/** #615: the types coverage is shown for, in the page's order; the response's order doesn't matter. */
const COVERAGE_TYPES = [
  { entityType: 'Goal', label: 'Goals' },
  { entityType: 'Story', label: 'Stories' },
  { entityType: 'UseCase', label: 'Use cases' },
  { entityType: 'Actor', label: 'Actors' },
  { entityType: 'Scenario', label: 'Scenarios' },
  { entityType: 'Stakeholder', label: 'Stakeholders' },
  { entityType: 'SolutionElement', label: 'Solution elements' },
];

/**
 * Traceability coverage on the project overview (#615): per type, how many entities have a gap. It
 * loads on its own, so a slow or failed read leaves the rest of the overview usable.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-coverage',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="ws-strip" aria-labelledby="coverage-title" data-testid="workspace-coverage">
      <div class="strip-head">
        <h2 id="coverage-title" class="ws-title">Traceability coverage</h2>
        @if (counted()) {
          <p class="coverage-legend">
            <span><i class="swatch seg-ok" aria-hidden="true"></i> No reported gaps</span>
            <span><i class="swatch seg-gap" aria-hidden="true"></i> With gaps</span>
          </p>
        }
        <a class="ws-link view-link" [routerLink]="['/projects', projectName(), 'traceability']"
           data-testid="workspace-traceability">
          View traceability <i class="pi pi-arrow-right" aria-hidden="true"></i>
        </a>
      </div>
      <div role="status">
        @switch (state()) {
          @case ('loading') {
            <p class="ws-quiet" data-testid="workspace-coverage-loading">Loading coverage…</p>
          }
          @case ('failed') {
            <p class="ws-quiet" data-testid="workspace-coverage-failed">
              Coverage isn't available right now.
              <button type="button" class="ws-link" data-testid="workspace-coverage-retry"
                      (click)="load()">Try again</button>
            </p>
          }
        }
      </div>
      @if (state() === 'ready') {
        <ul class="coverage-grid">
          @for (c of rows(); track c.entityType) {
            <li [attr.data-testid]="'workspace-coverage-' + c.entityType">
              <h3 class="coverage-label">{{ c.label }}</h3>
              @switch (c.state) {
                @case ('counted') {
                  <span class="bar" aria-hidden="true">
                    @if (c.eligible > c.gaps) {
                      <span class="seg-ok" [style.flex-grow]="c.eligible - c.gaps"></span>
                    }
                    @if (c.gaps > 0) {
                      <span class="seg-gap" [style.flex-grow]="c.gaps"></span>
                    }
                  </span>
                  <p class="coverage-count"><strong>{{ c.gaps }}</strong> of {{ c.eligible }} with gaps</p>
                }
                @case ('none') { <p class="coverage-count">None to check</p> }
                @default { <p class="coverage-count">Not available</p> }
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; }
    .ws-strip { margin-bottom: var(--rq-space-6); padding: var(--rq-space-3) var(--rq-space-4);
      border-radius: var(--rq-radius-lg);
      background: color-mix(in srgb, var(--p-primary-color) 7%, var(--rq-card-bg)); }
    .strip-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-4); }
    .ws-title { margin: 0; font-size: var(--rq-text-section-title-size);
      font-weight: var(--rq-text-section-title-weight); line-height: var(--rq-text-section-title-line);
      color: var(--rq-text-heading-color); }
    .ws-quiet { color: var(--p-text-secondary-color); }
    .ws-link { display: inline-flex; align-items: center; gap: var(--rq-space-2); padding: 0; border: 0;
      background: none; font: inherit; font-weight: var(--rq-font-weight-semibold); text-decoration: none;
      min-height: var(--rq-target-min); color: var(--p-primary-color); cursor: pointer; }
    .ws-link:hover { text-decoration: underline; }
    .ws-link .pi { font-size: 0.85em; }
    .view-link { margin-left: auto; }
    strong { font-weight: var(--rq-font-weight-semibold); color: var(--p-text-color); }
    .bar { display: flex; gap: 2px; height: 6px; }
    .bar > span { flex: 1 1 0; min-width: 4px; border-radius: 2px; }
    .seg-ok { background: var(--rq-coverage-ok); }
    .seg-gap { background: var(--rq-coverage-gap); }
    .coverage-legend { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-3);
      color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .swatch { display: inline-block; width: 0.65em; height: 0.65em; border-radius: 2px; }
    /* Seven across when there is room, fewer as it narrows. */
    .coverage-grid { margin-top: var(--rq-space-2); display: grid; gap: var(--rq-space-3) var(--rq-space-4);
      grid-template-columns: repeat(auto-fill, minmax(max(7.5rem, (100% - 6 * var(--rq-space-4)) / 7), 1fr)); }
    .coverage-label { margin: 0 0 var(--rq-space-1); font-size: var(--rq-font-size-sm);
      font-weight: var(--rq-font-weight-semibold); color: var(--rq-text-heading-color); }
    .coverage-count { margin-top: var(--rq-space-1); color: var(--p-text-secondary-color);
      font-size: var(--rq-font-size-sm); }
  `],
})
export class ProjectCoverageComponent implements OnChanges {
  readonly projectName = input.required<string>();

  private readonly traceability = inject(TraceabilityService);
  /** How many reads were started: only the latest one's answer is used. */
  private reads = 0;

  /** #615: what the coverage read answered; null while loading or when it failed. */
  readonly coverage = signal<TraceabilityCoverageDto[] | null>(null);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  /** Each type in the page's order. Solution elements only when the project has a solution model. */
  readonly rows = computed<CoverageRow[]>(() => {
    const byType = new Map((this.coverage() ?? []).map(c => [c.entityType, c]));
    return COVERAGE_TYPES
      .map(({ entityType, label }): CoverageRow => {
        const c = byType.get(entityType);
        return { entityType, label, eligible: c?.eligibleCount ?? 0, gaps: c?.withGapsCount ?? 0,
          state: !c ? 'unknown' : c.eligibleCount > 0 ? 'counted' : 'none' };
      })
      .filter(r => !(r.entityType === 'SolutionElement' && r.state === 'none'));
  });
  readonly counted = computed(() => this.state() === 'ready'
    && this.rows().some(r => r.state === 'counted'));

  ngOnChanges(): void {
    void this.load();
  }

  /**
   * #615: the coverage counts. A response for a project that is no longer the one open, or that a
   * later read overtook, is dropped. A failure is shown as one, never as no gaps.
   *
   * @param quietly leave the present counts up until the new ones are in
   */
  async load(quietly = false): Promise<void> {
    const read = ++this.reads;
    if (!quietly) this.state.set('loading');
    let counts: TraceabilityCoverageDto[] | null = null;
    try {
      const answer = await this.traceability.getCoverage(this.projectName());
      if (Array.isArray(answer) && answer.length > 0) counts = answer;
    } catch {
      // counts stays null
    }
    if (read !== this.reads) return;
    this.coverage.set(counts);
    this.state.set(counts ? 'ready' : 'failed');
  }
}
