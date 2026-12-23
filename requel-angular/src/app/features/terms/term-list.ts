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
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { GlossaryTermDto } from '../../models/term';
import { TermService } from '../../core/term.service';
import { PermissionService } from '../../core/permission.service';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ReviewFilter, ReviewFilterComponent, matchesReviewFilter } from '../../shared/review-filter';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-term-list',
  standalone: true,
  imports: [ListPageComponent, ReviewCellComponent, ReviewFilterComponent, AppDataTableComponent, ButtonModule],
  template: `
    <app-list-page title="Terms" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="New term" icon="pi pi-plus" data-testid="term-list-new" (onClick)="onNewTerm()" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['term', 'terms']"
                      [value]="reviewFiltered()" [totalRows]="terms().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadTerms()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'text', 'canonicalTermName', 'createdBy', 'entityKey']"
                      testid="term-list" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No glossary terms yet"
                      emptyMessage="Define the shared vocabulary this project relies on."
                      emptyIcon="pi-list" emptyActionLabel="New term"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewTerm()">
        <app-review-filter toolbarActions [(value)]="reviewFilter" />
      </app-data-table>
    </app-list-page>

    <ng-template #canonicalCell let-t>{{ t.canonicalTermName ?? '—' }}</ng-template>
    <ng-template #reviewCell let-t><app-review-cell [review]="t.review" /></ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  `]
})
export class TermListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('terms', { sort: 'name', filters: ['review'] });
  terms = signal<GlossaryTermDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('GlossaryTerm'));
  /** #501: the review-status filter, kept in the `review` query parameter. */
  reviewFilter = signal<ReviewFilter | null>(null);
  reviewFiltered = computed(() => this.terms().filter(r => matchesReviewFilter(r.review, this.reviewFilter())));
  @ViewChild('reviewCell', { static: true }) reviewCell!: TemplateRef<{ $implicit: GlossaryTermDto }>;

  @ViewChild('canonicalCell', { static: true }) canonicalCell!: TemplateRef<{ $implicit: GlossaryTermDto }>;
  columns: DataTableColumn<GlossaryTermDto>[] = [];
  rowActions: RowAction<GlossaryTermDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: t => this.onRowSelect({ data: t }) }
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
      { field: 'name', header: 'Term', sortable: true, icon: ENTITY_ICONS['GlossaryTerm'], description: t => t.text,
        link: t => this.linkTo(t) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #542
      { field: 'canonicalTermName', header: 'Canonical term', sortable: true, cellTemplate: this.canonicalCell },
      { field: 'review', header: 'Review status', cellTemplate: this.reviewCell }, // #501
      { field: 'createdBy', header: 'Created by', sortable: true }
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
      this.terms.set(await this.termService.listTerms(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load glossary terms.');
    } finally {
      this.loading.set(false);
    }
  }

  onRowSelect(event: { data?: GlossaryTermDto | GlossaryTermDto[] }): void {
    const t = Array.isArray(event.data) ? event.data[0] : event.data;
    if (!t) return;
    this.list.open(this.linkTo(t), t.id);
  }

  onNewTerm(): void {
    this.list.open(['/projects', this.projectName, 'terms', 'new']);
  }

  private linkTo(t: GlossaryTermDto): unknown[] {
    return ['/projects', this.projectName, 'terms', t.entityKey ?? t.id];
  }
}
