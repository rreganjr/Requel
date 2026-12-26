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
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { GlossaryTermDto, TERM_TYPE_LABELS, TermType, termTypeOf } from '../../models/term';
import { TermService } from '../../core/term.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';

/** A row: the term, with the type its column shows and sorts by. */
interface TermRow extends GlossaryTermDto { type: TermType; typeLabel: string }

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-term-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, AppTagComponent, ButtonModule, FormsModule, SelectModule],
  template: `
    <app-list-page title="Glossary" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New term" icon="pi pi-plus" data-testid="term-list-new" (onClick)="onNewTerm()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['term', 'terms']"
                      [value]="shown()" [totalRows]="terms().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadTerms()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'text', 'canonicalTermName', 'createdBy', 'entityKey']"
                      testid="term-list" (rowClick)="onRowSelect($event)"
                      emptyTitle="No glossary terms yet"
                      emptyMessage="Define the shared vocabulary this project relies on."
                      emptyIcon="pi-list" emptyActionLabel="New term"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewTerm()">
        <div toolbarActions class="filters">
          <p-select [options]="typeOptions" [ngModel]="type()" (ngModelChange)="chooseType($event)"
                    optionLabel="label" optionValue="value" placeholder="All term types" [showClear]="true"
                    ariaLabel="Filter by term type" data-testid="term-type-filter" class="type-filter" />
          <app-review-filter [(value)]="reviewFilter" />
        </div>
      </app-data-table>
    </app-list-page>

    <ng-template #typeCell let-t><app-tag [tone]="t.type === 'preferred' ? 'primary' : 'neutral'" [label]="t.typeLabel" /></ng-template>
    <ng-template #reviewCell let-t><app-review-cell [review]="t.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .type-filter { min-width: 11rem; }
  `]
})
export class TermListComponent implements OnInit {
  /** #632: the filter text, term type, sort and page, kept in the URL. */
  readonly list = listState('terms', { sort: 'name', filters: ['review', 'type'] });
  private readonly loaded = signal<GlossaryTermDto[]>([]);
  readonly terms = computed<TermRow[]>(() => this.loaded().map(t => {
    const type = termTypeOf(t);
    return { ...t, type, typeLabel: TERM_TYPE_LABELS[type] };
  }));
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('GlossaryTerm'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  readonly typeOptions: { label: string; value: TermType }[] = [
    { label: 'Preferred terms', value: 'preferred' },
    { label: 'Alternate names', value: 'alternate' },
  ];
  /** #633: the type in the `type` query parameter; null for every term. */
  readonly type = computed<TermType | null>(() => this.typeOptions.find(o => o.value === this.list.param('type'))?.value ?? null);
  /** The terms the page's own filters leave; the table applies the text, the sort and the page. */
  readonly shown = computed(() => this.terms().filter(t => (this.type() == null || t.type === this.type())
    && matchesReviewFilter(t.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: TermRow }>;
  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<{ $implicit: TermRow }>;
  columns: DataTableColumn<TermRow>[] = [];
  rowActions: RowAction<TermRow>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: t => this.onRowSelect(t) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private termService: TermService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Term', sortable: true, description: t => t.text, link: t => this.linkTo(t),
        icon: t => t.type === 'preferred' ? ENTITY_ICONS['GlossaryTerm'] : 'pi pi-link',
        related: t => t.canonicalTermId == null ? null : { label: 'Preferred term', text: t.canonicalTermName ?? '',
          link: ['/projects', this.projectName, 'terms', t.canonicalTermKey ?? t.canonicalTermId] } },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'typeLabel', header: 'Term type', sortable: true, cellTemplate: this.typeCell }, // #633
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        await this.permissionService.loadForProject(name);
        this.loadTerms();
      }
    });
  }

  async loadTerms(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.loaded.set(await this.termService.listTerms(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load glossary terms.');
    } finally {
      this.loading.set(false);
    }
  }

  chooseType(type: TermType | null): void {
    this.list.set({ type });
  }

  onRowSelect(t: TermRow): void {
    this.list.open(this.linkTo(t), t.id);
  }

  onNewTerm(): void {
    this.list.open(['/projects', this.projectName, 'terms', 'new']);
  }

  private linkTo(t: GlossaryTermDto): unknown[] {
    return ['/projects', this.projectName, 'terms', t.entityKey ?? t.id];
  }
}
