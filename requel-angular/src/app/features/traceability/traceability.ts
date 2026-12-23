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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../../shared/page-header';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { TraceabilityService } from '../../core/traceability.service';
import { TRACE_GAP_KINDS, TraceGapKind, TraceabilityCoverageDto, TraceabilityDto, isTraceGapKind } from '../../models/traceability';
import { TraceView, gapsParams, goalsParams, traceRoute } from './trace-links';
import { TraceabilityCoverageViewComponent } from './traceability-coverage-view';
import { TraceabilityGapsViewComponent } from './traceability-gaps-view';
import { TraceabilityGoalsViewComponent } from './traceability-goals-view';
import { TraceabilityMatrixComponent } from './traceability-matrix';

type LoadState = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * A project's traceability (#497), in three views since #617: Coverage, Gaps and Goal links. The view
 * and what it shows are in the URL (`view`, `kinds`, `goal`, `matrix`), so a reload, Back and a copied
 * link agree. A link with only `kinds`, from before the views, opens Gaps.
 *
 * Coverage comes from the light summary read. The goals and the gaps are read when a view first needs
 * them, then kept, so each can fail, and be tried again, without the other.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-traceability',
  standalone: true,
  imports: [RouterLink, PageHeaderComponent, ErrorStateComponent, LoadingStateComponent, TraceabilityCoverageViewComponent,
    TraceabilityGapsViewComponent, TraceabilityGoalsViewComponent, TraceabilityMatrixComponent],
  template: `
    <div class="traceability" data-testid="traceability">
      <header class="rq-display">
        <app-page-header title="Traceability" />
        <p class="rq-display-text">See where requirements connect and where links are missing.</p>
      </header>

      <nav class="views" aria-label="Traceability views">
        @for (v of views(); track v.view) {
          <a [routerLink]="route()" [queryParams]="v.params" [attr.aria-current]="view() === v.view ? 'page' : null"
             [attr.data-testid]="'trace-view-' + v.view">
            {{ v.label }}
            @if (v.count !== null) { <span class="badge" [attr.data-testid]="'trace-badge-' + v.view">{{ v.count }}</span> }
          </a>
        }
      </nav>

      @if (view() === 'coverage') {
        @switch (coverageState()) {
          @case ('ready') {
            <app-traceability-coverage-view [projectName]="projectName()" [coverage]="coverage()"
                                            (viewGaps)="focusGaps.set(true)" />
          }
          @case ('failed') {
            <app-error-state message="Coverage isn't available right now." testid="trace-coverage-error"
                             detail="Gaps and Goal links may still open." (retry)="loadCoverage()" />
          }
          @default { <app-loading-state label="Loading coverage…" testid="trace-coverage-loading" /> }
        }
      } @else {
        @switch (detailState()) {
          @case ('ready') {
            @if (view() === 'gaps') {
              <app-traceability-gaps-view [projectName]="projectName()" [gaps]="detail()!.gaps" [kinds]="kinds()"
                                          [modeled]="!!detail()!.modeled" [checked]="checked()" [takeFocus]="focusGaps()"
                                          (focused)="focusGaps.set(false)" />
            } @else if (matrix() && detail()!.goals.length) {
              <app-traceability-matrix [projectName]="projectName()" [goals]="detail()!.goals"
                                       [modeled]="!!detail()!.modeled" [goalParam]="goalParam()" />
            } @else {
              <app-traceability-goals-view [projectName]="projectName()" [goals]="detail()!.goals"
                                           [modeled]="!!detail()!.modeled" [goalParam]="goalParam()" />
            }
          }
          @case ('failed') {
            <app-error-state message="Failed to load traceability." testid="traceability-error" (retry)="loadDetail()" />
          }
          @default { <app-loading-state label="Loading traceability…" testid="traceability-loading" [lines]="6" /> }
        }
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .views { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-6); margin: var(--rq-space-6) 0;
      border-bottom: 1px solid var(--rq-card-border); }
    .views a { display: inline-flex; align-items: center; gap: var(--rq-space-2); margin-bottom: -1px;
      padding: var(--rq-space-2) 2px var(--rq-space-3); border-bottom: 3px solid transparent; text-decoration: none;
      color: var(--p-text-secondary-color); font-weight: var(--rq-font-weight-bold); }
    .views a:hover { color: var(--p-text-color); }
    .views a[aria-current] { color: var(--p-primary-color); border-bottom-color: var(--p-primary-color); }
    .badge { padding: 0 var(--rq-space-2); border-radius: var(--rq-radius-md); background: var(--rq-tag-neutral-bg);
      color: var(--rq-tag-neutral-fg); font-size: var(--rq-font-size-sm); }
    [aria-current] .badge { background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg); }
  `],
})
export class TraceabilityComponent implements OnInit {
  private readonly activeRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(TraceabilityService);

  readonly projectName = signal('');
  readonly view = signal<TraceView>('coverage');
  /** #586: the gap kinds to show, in kind order; none shows every kind. */
  readonly kinds = signal<TraceGapKind[]>([]);
  readonly goalParam = signal<string | null>(null);
  readonly matrix = signal(false);

  readonly coverage = signal<TraceabilityCoverageDto[]>([]);
  readonly coverageState = signal<LoadState>('idle');
  readonly detail = signal<TraceabilityDto | null>(null);
  readonly detailState = signal<LoadState>('idle');
  /** A Coverage link was followed: Gaps takes the focus when it shows. */
  readonly focusGaps = signal(false);

  readonly route = computed(() => traceRoute(this.projectName()));
  readonly views = computed(() => [
    { view: 'coverage' as const, label: 'Coverage', params: {}, count: null },
    { view: 'gaps' as const, label: 'Gaps', params: gapsParams(), count: this.detail()?.gaps.length ?? null },
    { view: 'goals' as const, label: 'Goal links', params: goalsParams(), count: this.detail()?.goals.length ?? null },
  ]);
  /** How many items the checks looked at, or null when the summary isn't in. */
  readonly checked = computed(() => this.coverageState() === 'ready'
    ? this.coverage().reduce((sum, c) => sum + c.eligibleCount, 0) : null);

  ngOnInit(): void {
    this.activeRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      this.detail.set(null);
      this.detailState.set('idle');
      void this.loadCoverage();
      this.ensureDetail();
    });
    this.activeRoute.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const asked = (params.get('kinds') ?? '').split(',').map(k => k.trim()).filter(isTraceGapKind);
      this.kinds.set(TRACE_GAP_KINDS.map(k => k.kind).filter(k => asked.includes(k)));
      this.goalParam.set(params.get('goal'));
      this.matrix.set(params.get('matrix') === '1');
      const view = params.get('view');
      this.view.set(view === 'coverage' || view === 'gaps' || view === 'goals' ? view
        : this.kinds().length ? 'gaps' : this.goalParam() || this.matrix() ? 'goals' : 'coverage');
      this.ensureDetail();
    });
  }

  async loadCoverage(): Promise<void> {
    const name = this.projectName();
    this.coverageState.set('loading');
    let counts: TraceabilityCoverageDto[] | null = null;
    try {
      const answer = await this.service.getCoverage(name);
      if (Array.isArray(answer) && answer.length > 0) counts = answer;
    } catch {
      // counts stays null
    }
    if (name !== this.projectName()) return; // another project was opened meanwhile
    this.coverage.set(counts ?? []);
    this.coverageState.set(counts ? 'ready' : 'failed');
  }

  /** Reads the goals and gaps for the views that show them, once per project. */
  private ensureDetail(): void {
    if (this.view() !== 'coverage' && this.detailState() === 'idle' && this.projectName()) {
      void this.loadDetail();
    }
  }

  async loadDetail(): Promise<void> {
    const name = this.projectName();
    this.detailState.set('loading');
    let detail: TraceabilityDto | null = null;
    try {
      detail = await this.service.getTraceability(name);
    } catch {
      // detail stays null
    }
    if (name !== this.projectName()) return;
    this.detail.set(detail);
    this.detailState.set(detail ? 'ready' : 'failed');
  }
}
