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
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ArtifactNameService } from '../../core/artifact-name.service';
import { DomainService } from '../../core/domain.service';
import { isNotFound } from '../../core/http-errors';
import { ProvenanceService } from '../../core/provenance.service';
import { DomainDto } from '../../models/domain';
import { DOMAIN_SOURCE_SYSTEM, SourceEntitiesDto, fromSegment, kindLabel, sourceIdentity, sourceTitle, systemLabel } from '../../models/provenance';
import { AppTagComponent } from '../../shared/app-tag';
import { ErrorStateComponent } from '../../shared/error-state';
import { ListPageComponent } from '../../shared/list-page';
import { carriedListState, listCommands, openedFromList } from '../../shared/list-return';
import { LoadingStateComponent } from '../../shared/loading-state';
import { SourceItemsComponent, sourceItems } from './source-items';
import { SourcePrecedenceComponent } from './source-precedence';

/** The page's tabs, by the `tab` query parameter; the first one leaves it off. */
type SourceTab = 'derived' | 'cites' | 'precedence';

/**
 * #640: one of a project's sources, at /projects/:name/references/:system/:externalId: where it is kept, the
 * items derived from it, the items that cite it, and which source to follow where it disagrees with another.
 * Its address has its system and external id, which an export carries, so a link to it survives an import and
 * a restore. Read-only, as the list is.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-reference-detail',
  standalone: true,
  imports: [ListPageComponent, RouterLink, AppTagComponent, ErrorStateComponent, LoadingStateComponent, SourceItemsComponent,
    SourcePrecedenceComponent],
  template: `
    <app-list-page [title]="title()" layout="open" [showSearch]="false" data-testid="reference-page">
      <a before class="rq-action-link back" [routerLink]="back().commands" [queryParams]="back().queryParams"
         [state]="{ returning: true }" data-testid="reference-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> References
      </a>
      @if (source(); as s) {
        <div summary class="about">
          <div class="rq-item-summary">
            @if (s.kind) { <app-tag tone="neutral" [label]="kindOf(s.kind)" data-testid="reference-kind" /> }
            <span class="rq-item-fact" data-testid="reference-identity">{{ identityOf(s) }}</span>
          </div>
          @if (s.locatorType === 'PATH' && s.locator && s.locator !== s.externalId) {
            <p class="rq-display-text" data-testid="reference-path">Recorded at <code>{{ s.locator }}</code></p>
          }
          @if (s.note) { <p class="rq-display-text" data-testid="reference-note">{{ s.note }}</p> }
        </div>
      }
      <!-- On its own: a block goes into one slot, and only with a single element in it. -->
      @if (url(); as url) {
        <a actions class="p-button p-button-outlined" [href]="url" target="_blank" rel="noopener noreferrer"
           [attr.aria-label]="'Open source: ' + title() + ' (opens in a new tab)'" data-testid="reference-open">
          Open source <i class="pi pi-external-link" aria-hidden="true"></i>
        </a>
      } @else if (domain(); as d) {
        <a actions class="p-button p-button-outlined" [routerLink]="['/domains', d.key]"
           data-testid="reference-open-domain">Open domain <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
      }

      @switch (state()) {
        @case ('loading') { <app-loading-state label="Loading the source…" testid="reference-loading" [lines]="6" /> }
        @case ('failed') { <app-error-state message="Failed to load the source." testid="reference-load-error" (retry)="load()" /> }
        @case ('missing') {
          <p class="rq-panel missing" data-testid="reference-missing">
            {{ projectName() }} has no {{ systemOf(ref().system) }} source “{{ ref().externalId }}”. It may have been removed.</p>
        }
        @default {
          <nav class="rq-tabs" aria-label="Source views" data-testid="reference-tabs">
            @for (t of tabs(); track t.key) {
              <a [routerLink]="[]" [queryParams]="t.params" [state]="listState" [attr.aria-current]="tab() === t.key ? 'page' : null"
                 [attr.data-testid]="'reference-tab-' + t.key">{{ t.label }}
                @if (t.count !== undefined) { <span class="rq-tab-count">{{ t.count }}</span> }</a>
            }
          </nav>
          @switch (tab()) {
            @case ('derived') { <app-source-items [projectName]="projectName()" [items]="derived()" [derived]="true" [domain]="domain()" /> }
            @case ('cites') { <app-source-items [projectName]="projectName()" [items]="citing()" [domain]="domain()" /> }
            @case ('precedence') { <app-source-precedence [projectName]="projectName()" [source]="source()!" /> }
          }
        }
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .back { margin-bottom: var(--rq-space-3); }
    .rq-tabs { margin-top: 0; margin-bottom: var(--rq-space-4); }
    .about { margin-top: var(--rq-space-2); letter-spacing: normal; }
    code { font-size: 0.95em; }
    .missing { margin: 0; padding: var(--rq-space-6) var(--rq-space-4); color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
  `],
})
export class ReferenceDetailComponent {
  private readonly service = inject(ProvenanceService);
  private readonly domains = inject(DomainService);
  private readonly artifactName = inject(ArtifactNameService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly systemOf = systemLabel;
  protected readonly identityOf = sourceIdentity;
  protected readonly kindOf = kindLabel;
  /** The list this was opened from, kept through the tabs for the way back. */
  protected readonly listState = carriedListState();

  readonly projectName = signal('');
  /** The source the address names. */
  readonly ref = signal({ system: '', externalId: '', title: null });
  private readonly loaded = signal<SourceEntitiesDto | null>(null);
  readonly state = signal<'loading' | 'ready' | 'failed' | 'missing'>('loading');
  /** The domain the source is, when it is one this server has. */
  readonly domain = signal<DomainDto | null>(null);
  /** Only the answer to the last read counts. */
  private latest = 0;

  readonly source = computed(() => this.loaded()?.source ?? null);
  /** Where it can be opened; a path isn't, since Requel never reads it. */
  readonly url = computed(() => this.source()?.locatorType === 'URL' ? this.source()!.locator : null);
  readonly title = computed(() => {
    const source = this.source();
    return source ? sourceTitle(source) : this.state() === 'missing' ? 'Source not found' : this.ref().externalId;
  });
  readonly derived = computed(() => sourceItems(this.projectName(), this.loaded()?.links ?? [], 'DERIVED_FROM'));
  readonly citing = computed(() => sourceItems(this.projectName(), this.loaded()?.links ?? [], 'CITES'));
  readonly tab = computed<SourceTab>(() => {
    const tab = this.query().get('tab');
    return tab === 'cites' || tab === 'precedence' ? tab : 'derived';
  });
  readonly tabs = computed(() => [
    { key: 'derived' as const, label: 'Derived from this source', params: {}, count: this.derived().length },
    { key: 'cites' as const, label: 'Cites this source', params: { tab: 'cites' }, count: this.citing().length },
    { key: 'precedence' as const, label: 'Precedence', params: { tab: 'precedence' }, count: undefined },
  ]);
  readonly back = computed(() => openedFromList(this.router, this.projectName(), 'references')
    ?? { commands: listCommands(this.projectName(), 'references'), queryParams: {} });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      this.ref.set({ system: fromSegment(params.get('system') ?? ''), externalId: fromSegment(params.get('externalId') ?? ''), title: null });
      void this.load();
    });
  }

  async load(): Promise<void> {
    const read = ++this.latest;
    const { system, externalId } = this.ref();
    this.loaded.set(null);
    this.domain.set(null);
    this.state.set('loading');
    this.artifactName.set(externalId); // not as the address has it, until the title is in
    try {
      const loaded = await this.service.getSourceItems(this.projectName(), system, externalId);
      if (read !== this.latest) return;
      this.loaded.set(loaded);
      this.state.set('ready');
      this.artifactName.set(this.title());
      if (loaded.source.system === DOMAIN_SOURCE_SYSTEM) void this.loadDomain(read, loaded.source.externalId);
    } catch (error) {
      if (read === this.latest) this.state.set(isNotFound(error) ? 'missing' : 'failed');
    }
  }

  /** Without it, as when this server has no such domain, the sections show as they were recorded. */
  private async loadDomain(read: number, key: string): Promise<void> {
    try {
      const domain = await this.domains.get(key);
      if (read === this.latest) this.domain.set(domain);
    } catch {
      // nothing to add
    }
  }
}
