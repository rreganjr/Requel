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
import { StakeholderDto } from '../../models/stakeholder';
import { StakeholderService } from '../../core/stakeholder.service';
import { PermissionService } from '../../core/permission.service';
import { ListPageComponent } from '../../shared/list-page';
import { ENTITY_ICONS } from '../../shared/entity-routes';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stakeholder-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, ButtonModule],
  template: `
    <app-list-page title="Stakeholders" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <ng-container ngProjectAs="[actions]">
          <p-button label="Add non-user" icon="pi pi-building" severity="secondary" [outlined]="true"
                    (onClick)="onNewNonUserStakeholder()" />
          <p-button label="Add user" icon="pi pi-user-plus" (onClick)="onNewUserStakeholder()" />
        </ng-container>
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['stakeholder', 'stakeholders']"
                      [value]="stakeholders()" [totalRows]="stakeholders().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadStakeholders()" [rowActions]="rowActions"
                      [globalFilterFields]="['name', 'type', 'nonUserDetails.text', 'userDetails.emailAddress', 'userDetails.teamName', 'entityKey']"
                      testid="stakeholder-list" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No stakeholders yet"
                      emptyMessage="Add the people and groups with a stake in this project to capture their perspectives."
                      emptyIcon="pi-users" emptyActionLabel="Add user"
                      [showEmptyAction]="canEdit()" (emptyAction)="onNewUserStakeholder()" />
    </app-list-page>

    <ng-template #typeCell let-s>{{ s.type === 'user' ? 'User' : 'Non-User' }}</ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  `]
})
export class StakeholderListComponent implements OnInit {
  /** #632: the filter text, sort and page, kept in the URL. */
  readonly list = listState('stakeholders', { sort: 'name' });
  stakeholders = signal<StakeholderDto[]>([]);
  loading = signal(true);
  errorMessage = signal<string | null>(null);
  // #276: derived from the service signal rather than snapshotted after the load.
  canEdit = computed(() => this.permissionService.canEdit('Stakeholder'));

  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<{ $implicit: StakeholderDto }>;
  columns: DataTableColumn<StakeholderDto>[] = [];
  rowActions: RowAction<StakeholderDto>[] = [
    { label: 'Open', icon: 'pi pi-eye', command: s => this.onRowSelect({ data: s }) }
  ];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private stakeholderService: StakeholderService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Stakeholder', sortable: true, icon: ENTITY_ICONS['Stakeholder'],
        description: s => s.nonUserDetails?.text, link: s => this.linkTo(s) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #648
      { field: 'type', header: 'Type', sortable: true, cellTemplate: this.typeCell },
      { field: 'userDetails.teamName', header: 'Team' },
      { field: 'userDetails.emailAddress', header: 'Email' },
      { field: 'userDetails.phoneNumber', header: 'Phone' },
      { field: 'createdBy', header: 'Created by' }
    ];
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        await this.permissionService.loadForProject(name);
        this.loadStakeholders();
      }
    });
  }

  async loadStakeholders(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const list = await this.stakeholderService.listStakeholders(this.projectName);
      this.stakeholders.set(list);
    } catch {
      this.errorMessage.set('Failed to load stakeholders.');
    } finally {
      this.loading.set(false);
    }
  }

  onRowSelect(event: { data?: StakeholderDto | StakeholderDto[] }): void {
    const s = Array.isArray(event.data) ? event.data[0] : event.data;
    if (!s) return;
    this.list.open(this.linkTo(s), s.id);
  }

  onNewUserStakeholder(): void {
    this.list.open(['/projects', this.projectName, 'stakeholders', 'new-user']);
  }

  onNewNonUserStakeholder(): void {
    this.list.open(['/projects', this.projectName, 'stakeholders', 'new-nonuser']);
  }

  private linkTo(s: StakeholderDto): unknown[] {
    return ['/projects', this.projectName, 'stakeholders', s.entityKey ?? s.id];
  }
}
