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
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SelectModule } from '@openng/optimus-ui/select';
import { ProvenanceService } from '../../core/provenance.service';
import { QueryStateService } from '../../core/query-state.service';
import {
  ProjectSourcesDto, SourceAuthorityDto, SourceComparisonDto, SourceRefDto, sameSource, sourceLabel, sourceRoute, sourceTitle,
  toSegment,
} from '../../models/provenance';
import { ErrorStateComponent } from '../../shared/error-state';
import { carriedListState } from '../../shared/list-return';
import { LoadingStateComponent } from '../../shared/loading-state';

/** A recorded precedence of the source, from its side. */
interface Relation {
  other: SourceRefDto;
  defers: boolean;
  note: string | null;
}

/** One step of the chain between two sources. */
interface Step {
  from: SourceRefDto;
  to: SourceRefDto;
  note: string | null;
}

/**
 * #640: the Precedence tab of a source: which other source to follow where the two disagree, worked out by
 * the server through any sources between them, and the precedence recorded for this source. The other source
 * is in the URL (`with`); without one, it is the first this source has a precedence with.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-source-precedence',
  standalone: true,
  imports: [RouterLink, FormsModule, SelectModule, ErrorStateComponent, LoadingStateComponent],
  template: `
    @if (loadFailed()) {
      <app-error-state message="Failed to load the project's sources." testid="precedence-load-error" (retry)="load()" />
    } @else if (!sources()) {
      <app-loading-state label="Loading precedence…" testid="precedence-loading" [lines]="4" />
    } @else {
      <section class="rq-panel" aria-labelledby="compare-title" data-testid="source-precedence">
        <header>
          <h2 id="compare-title" class="rq-heading">Compare sources</h2>
          <p>See which source to follow where the two disagree.</p>
        </header>
        <div class="body">
          @if (others().length === 0) {
            <p data-testid="precedence-only-source">This is the project's only source, so there is nothing to compare it with.</p>
          } @else {
            <div>
            <div class="choice">
              <label id="compare-label" for="compare-with">Compare this source with</label>
              <p-select inputId="compare-with" ariaLabelledBy="compare-label" [options]="others()" optionLabel="label" optionValue="value" [ngModel]="chosen()"
                        (ngModelChange)="choose($event)" placeholder="Choose a source" [filter]="others().length > 8" filterBy="label"
                        ariaFilterLabel="Filter sources" data-testid="precedence-with" />
            </div>
            <div role="status">
              @if (comparison(); as c) {
                @if (winner(); as winner) {
                  <div class="result rq-strip" data-testid="precedence-result">
                    <p class="verdict"><i class="pi pi-check-circle" aria-hidden="true"></i>
                      <span>Follow {{ titleOf(winner) }} where the two disagree.</span></p>
                    @if (steps().length === 1) {
                      @if (steps()[0].note; as note) { <p data-testid="precedence-note">{{ note }}</p> }
                    } @else {
                      <ol data-testid="precedence-chain">
                        @for (s of steps(); track $index) {
                          <li>{{ titleOf(s.from) }} defers to {{ titleOf(s.to) }}.@if (s.note) { &ngsp;<span class="note">{{ s.note }}</span> }</li>
                        }
                      </ol>
                    }
                  </div>
                } @else {
                  <p class="result rq-strip" data-testid="precedence-none">No precedence is recorded between these sources.</p>
                }
              }
            </div>
            </div>
            @if (compareFailed()) {
              <app-error-state message="Couldn't compare the two sources." testid="precedence-compare-error" (retry)="compare()" />
            }
          }
          @if (relations().length > 0) {
            <ul aria-label="Precedence recorded for this source" data-testid="precedence-relations">
              @for (r of relations(); track $index) {
                <li><i class="pi pi-arrow-right" aria-hidden="true"></i>
                  <span>{{ r.defers ? 'This source defers to' : 'This source takes precedence over' }}
                    <a class="rq-item-link" [routerLink]="routeOf(r.other)" [queryParams]="{ tab: 'precedence' }" [state]="listState"
                       data-testid="precedence-relation-link">{{ titleOf(r.other) }}</a>
                    @if (r.note && !saidAbove(r)) { &ngsp;<span class="note">{{ r.note }}</span> }</span></li>
              }
            </ul>
          } @else if (others().length > 0) {
            <p data-testid="precedence-relations-empty">No precedence is recorded for this source.</p>
          }
        </div>
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    p, ol, ul { margin: 0; }
    p { color: var(--p-text-secondary-color); }
    .rq-panel { max-width: 60rem; }
    header { padding: var(--rq-space-4); border-bottom: 1px solid var(--rq-card-border); }
    header p { margin-top: var(--rq-space-1); }
    .body { display: flex; flex-direction: column; gap: var(--rq-space-4); padding: var(--rq-space-4); }
    .choice { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3); }
    .choice label { font-weight: var(--rq-font-weight-semibold); }
    .choice p-select { flex: 0 1 24rem; min-width: 0; max-width: 100%; }
    .result { margin-top: var(--rq-space-4); overflow-wrap: anywhere; }
    .verdict { display: flex; align-items: baseline; gap: var(--rq-space-2); font-size: var(--rq-text-subheading-size);
      font-weight: var(--rq-font-weight-bold); color: var(--p-text-color); }
    .verdict .pi { color: var(--p-primary-color); }
    .verdict + * { margin-top: var(--rq-space-2); }
    ol { padding-left: var(--rq-space-6); }
    ol li + li { margin-top: var(--rq-space-1); }
    .note { display: block; color: var(--p-text-secondary-color); }
    ul { padding: 0; list-style: none; overflow-wrap: anywhere; }
    ul li { display: flex; align-items: baseline; gap: var(--rq-space-3); padding: var(--rq-space-3) 0; border-top: 1px solid var(--rq-card-border); }
    ul li:last-child { padding-bottom: 0; }
    ul .pi { flex: none; color: var(--p-primary-color); font-size: 0.85em; }
  `],
})
export class SourcePrecedenceComponent {
  private readonly service = inject(ProvenanceService);
  private readonly route = inject(ActivatedRoute);
  private readonly queryState = inject(QueryStateService);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly projectName = input.required<string>();
  readonly source = input.required<SourceRefDto>();

  /** The list this source was opened from, passed on to the sources linked here. */
  protected readonly listState = carriedListState();
  protected readonly titleOf = sourceTitle;

  readonly sources = signal<ProjectSourcesDto | null>(null);
  readonly loadFailed = signal(false);
  readonly comparison = signal<SourceComparisonDto | null>(null);
  readonly compareFailed = signal(false);
  /** Only the answer to the last read of each kind counts. */
  private latestLoad = 0;
  private latestCompare = 0;

  readonly relations = computed<Relation[]>(() => {
    const [source, edges] = [this.source(), this.sources()?.authority ?? []];
    return [
      ...edges.filter(e => sameSource(e.subordinate, source)).map(e => ({ other: e.superior, defers: true, note: e.note })),
      ...edges.filter(e => sameSource(e.superior, source)).map(e => ({ other: e.subordinate, defers: false, note: e.note })),
    ];
  });
  /** The project's other sources, by how the URL names them. */
  readonly others = computed(() => (this.sources()?.sources ?? []).map(s => s.source).filter(s => !sameSource(s, this.source()))
    .map((s, _, all) => ({ label: sourceLabel(s, all), value: refOf(s), source: s as SourceRefDto }))
    .sort((a, b) => a.label.localeCompare(b.label)));
  readonly chosen = computed(() => {
    const asked = this.query().get('with');
    const first = this.relations()[0]?.other;
    return this.others().find(o => o.value === asked)?.value ?? (first ? refOf(first) : null);
  });
  readonly winner = computed(() => {
    const c = this.comparison();
    return !c || c.winner === 'NONE' ? null : c.winner === 'A' ? c.a : c.b;
  });
  readonly steps = computed<Step[]>(() => {
    const chain = this.comparison()?.chain ?? [];
    return chain.slice(1).map((to, i) => ({ from: chain[i], to, note: this.noteOf(chain[i], to) }));
  });

  constructor() {
    effect(() => {
      this.projectName();
      this.source();
      untracked(() => void this.load());
    });
    effect(() => {
      this.chosen();
      untracked(() => void this.compare());
    });
  }

  async load(): Promise<void> {
    const read = ++this.latestLoad;
    this.sources.set(null);
    this.loadFailed.set(false);
    try {
      const sources = await this.service.getProjectSources(this.projectName());
      if (read === this.latestLoad) this.sources.set(sources);
    } catch {
      if (read === this.latestLoad) this.loadFailed.set(true);
    }
  }

  async compare(): Promise<void> {
    const read = ++this.latestCompare;
    const other = this.others().find(o => o.value === this.chosen())?.source;
    this.comparison.set(null);
    this.compareFailed.set(false);
    if (!other) return;
    try {
      const comparison = await this.service.compareSources(this.projectName(), this.source(), other);
      if (read === this.latestCompare) this.comparison.set(comparison);
    } catch {
      if (read === this.latestCompare) this.compareFailed.set(true);
    }
  }

  /** The result of comparing with this very source already gives the note. */
  protected saidAbove(relation: Relation): boolean {
    const [step] = this.steps();
    return this.steps().length === 1 && sameSource(relation.other, relation.defers ? step.to : step.from);
  }

  choose(value: string): void {
    void this.queryState.update(this.route, { with: value });
  }

  routeOf(other: SourceRefDto): string[] {
    return sourceRoute(this.projectName(), other);
  }

  private noteOf(from: SourceRefDto, to: SourceRefDto): string | null {
    return this.sources()?.authority.find((e: SourceAuthorityDto) => sameSource(e.subordinate, from) && sameSource(e.superior, to))?.note ?? null;
  }
}

/** A source as the `with` parameter names it. */
function refOf(source: SourceRefDto): string {
  return `${toSegment(source.system)}/${toSegment(source.externalId)}`;
}
