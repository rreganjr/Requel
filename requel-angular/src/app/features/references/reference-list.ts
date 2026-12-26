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
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SelectModule } from '@openng/optimus-ui/select';
import { ProvenanceService } from '../../core/provenance.service';
import {
  ExternalSourceDto, ProjectSourceDto, SourceRefDto, kindLabel, sharesTitle, sourceIcon, sourceIdentity, sourceRoute, sourceTitle, systemLabel,
} from '../../models/provenance';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';

/** A source as the list shows, filters and sorts it. */
interface ReferenceRow extends SourceRefDto {
  id: number;
  name: string;
  kind: string | null;
  kindName: string;
  systemName: string;
  icon: string;
  about: string;
  derived: number;
  citing: number;
}

/**
 * #640: a project's references at /projects/:name/references, opened from Project tools: every source
 * recorded in the project, whether or not anything is linked to it, with how many items were derived from
 * it and how many cite it. Read-only: sources are recorded by an import, a domain or the gateway.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-reference-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, SelectModule, FormsModule, RouterLink],
  template: `
    <app-list-page title="References" layout="open" [fill]="true" [showSearch]="false" data-testid="references-page"
                   description="Find project sources and see how their requirements are used.">
      <a before class="rq-action-link back" [routerLink]="['/projects', projectName()]" data-testid="references-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Project brief
      </a>
      <app-data-table scrollHeight="flex" [list]="list" [noun]="['source', 'sources']" [value]="shown()"
                      [totalRows]="rows().length" [columns]="columns" [loading]="loading()" [loadError]="loadError()"
                      (retry)="load()" [globalFilterFields]="['name', 'externalId', 'system', 'systemName']"
                      [defaultActions]="false" testid="references" rowTestid="reference-row" (rowClick)="open($event)"
                      emptyIcon="pi-link" emptyTitle="No references yet"
                      emptyMessage="A source is recorded when requirements are imported from a document, a domain is added, or an AI client records one.">
        @if (kinds().length > 1) {
          <p-select toolbarActions class="kinds" [options]="kinds()" optionLabel="label" optionValue="value" [ngModel]="kind()"
                    (ngModelChange)="list.set({ type: $event || null })" ariaLabel="Source type" data-testid="references-kind" />
        }
      </app-data-table>
    </app-list-page>

    <ng-template #kindCell let-s>
      @if (s.kindName) { <app-tag tone="neutral" [label]="s.kindName" data-testid="reference-kind" /> } @else { — }
    </ng-template>
    <ng-template #derivedCell let-s>
      @if (s.derived > 0) {
        <a class="count" [routerLink]="linkTo(s)" [state]="list.linkState()" (click)="$event.stopPropagation(); list.remember(s.id)"
           [attr.aria-label]="s.derived + (s.derived === 1 ? ' item' : ' items') + ' derived from ' + s.name"
           data-testid="reference-derived">{{ s.derived }} <i class="pi pi-chevron-right" aria-hidden="true"></i></a>
      } @else { <span class="none">0</span> }
    </ng-template>
    <ng-template #citingCell let-s>
      @if (s.citing > 0) {
        <a class="count" [routerLink]="linkTo(s)" [queryParams]="{ tab: 'cites' }" [state]="list.linkState()"
           (click)="$event.stopPropagation(); list.remember(s.id)"
           [attr.aria-label]="s.citing + (s.citing === 1 ? ' item cites ' : ' items cite ') + s.name"
           data-testid="reference-citing">{{ s.citing }} <i class="pi pi-chevron-right" aria-hidden="true"></i></a>
      } @else { <span class="none">0</span> }
    </ng-template>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .back { margin-bottom: var(--rq-space-3); }
    .kinds { min-width: 11rem; }
    .count { display: inline-flex; align-items: center; justify-content: center; gap: var(--rq-space-2); min-width: 2.5rem;
      min-height: var(--rq-target-min); padding: 2px var(--rq-space-3); border-radius: var(--rq-radius-md); background: var(--rq-tint-bg);
      color: var(--p-primary-color); font-weight: var(--rq-font-weight-semibold); text-decoration: none; }
    .count:hover { text-decoration: underline; }
    .count .pi { font-size: 0.7em; }
    .none { display: inline-block; min-width: 2.5rem; text-align: center; color: var(--p-text-secondary-color); }
  `],
})
export class ReferenceListComponent implements OnInit {
  private readonly service = inject(ProvenanceService);

  /** The filter text, source type, sort and page, kept in the URL (#632). */
  readonly list = listState('references', { sort: 'name', filters: ['type'] });
  readonly projectName = signal('');
  private readonly loaded = signal<ProjectSourceDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Only the answer to the last read counts. */
  private latest = 0;

  readonly rows = computed<ReferenceRow[]>(() => this.loaded().map(({ source, derivedItemCount, citingItemCount }, _, all) => ({
    id: source.id, system: source.system, externalId: source.externalId, title: source.title,
    name: sourceTitle(source), kind: source.kind, kindName: kindLabel(source.kind), systemName: systemLabel(source.system),
    icon: sourceIcon(source), about: this.describe(source, all.map(s => s.source)),
    derived: derivedItemCount, citing: citingItemCount,
  })));
  /** The types there are, for the filter; blank for all of them. */
  readonly kinds = computed(() => [{ label: 'All source types', value: '' },
    ...[...new Set(this.rows().map(r => r.kind).filter(kind => kind !== null))].sort()
      .map(kind => ({ label: kindLabel(kind), value: kind }))]);
  readonly kind = computed(() => {
    const kind = this.list.param('type');
    return this.kinds().find(k => k.value === kind)?.value ?? '';
  });
  readonly shown = computed(() => this.kind() ? this.rows().filter(r => r.kind === this.kind()) : this.rows());

  @ViewChild('kindCell', { static: true }) kindCell!: TemplateRef<{ $implicit: ReferenceRow }>;
  @ViewChild('derivedCell', { static: true }) derivedCell!: TemplateRef<{ $implicit: ReferenceRow }>;
  @ViewChild('citingCell', { static: true }) citingCell!: TemplateRef<{ $implicit: ReferenceRow }>;
  columns: DataTableColumn<ReferenceRow>[] = [];

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      this.loaded.set([]);
      void this.load();
    });
  }

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Source', sortable: true, icon: s => s.icon, link: s => this.linkTo(s), description: s => s.about },
      { field: 'kindName', header: 'Type', sortable: true, cellTemplate: this.kindCell },
      { field: 'derived', header: 'Derived items', sortable: true, cellTemplate: this.derivedCell },
      { field: 'citing', header: 'Citing items', sortable: true, cellTemplate: this.citingCell },
    ];
  }

  async load(): Promise<void> {
    const read = ++this.latest;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const { sources } = await this.service.getProjectSources(this.projectName());
      if (read === this.latest) this.loaded.set(sources);
    } catch {
      if (read === this.latest) this.loadError.set('Failed to load the references.');
    }
    if (read === this.latest) this.loading.set(false);
  }

  /** Its note, and what identifies it when it has none or another source has its title. */
  private describe(source: ExternalSourceDto, all: ExternalSourceDto[]): string {
    return [!source.note || sharesTitle(source, all) ? sourceIdentity(source) : '', source.note].filter(Boolean).join('. ');
  }

  linkTo(source: SourceRefDto): string[] {
    return sourceRoute(this.projectName(), source);
  }

  open(row: ReferenceRow): void {
    this.list.open(this.linkTo(row), row.id);
  }
}
