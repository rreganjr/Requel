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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { STAKEHOLDER_TYPE_LABELS, StakeholderDto, userLabel } from '../../models/stakeholder';
import { StakeholderService } from '../../core/stakeholder.service';
import { PermissionService } from '../../core/permission.service';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';

/** A row: the stakeholder by the name people use, with what the columns sort and search by. */
interface StakeholderRow extends StakeholderDto { username: string; typeLabel: string; team: string; goalCount: number }

/** #631: which stakeholders the list shows, in the `type` parameter. */
type TypeFilter = 'all' | 'user' | 'no-account';

/**
 * The project's stakeholders (#631): the people with a linked account and those without one in one list,
 * and the choice between the two when one is added.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stakeholder-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, ButtonModule, DialogModule, SelectButtonModule, FormsModule, RouterLink],
  template: `
    <app-list-page title="Stakeholders" layout="open" [fill]="true" [showSearch]="false">
      @if (canEdit()) {
        <p-button actions label="Add stakeholder" icon="pi pi-plus" data-testid="stakeholder-add" (onClick)="adding.set(true)" />
      }

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['stakeholder', 'stakeholders']"
                      [value]="shown()" [totalRows]="stakeholders().length" [columns]="columns" [loading]="loading()"
                      [loadError]="errorMessage()" (retry)="loadStakeholders()"
                      [globalFilterFields]="['name', 'username', 'typeLabel', 'team', 'nonUserDetails.text', 'userDetails.emailAddress', 'entityKey']"
                      testid="stakeholder-list" (rowClick)="onRowSelect($event)"
                      emptyTitle="No stakeholders yet"
                      emptyMessage="Add the people and groups with a stake in this project to capture their perspectives."
                      emptyIcon="pi-users" emptyActionLabel="Add stakeholder"
                      [showEmptyAction]="canEdit()" (emptyAction)="adding.set(true)">
        <p-selectbutton toolbarActions class="types" [options]="types" optionLabel="label" optionValue="value" [allowEmpty]="false"
                        [ngModel]="type()" (ngModelChange)="showType($event)" aria-label="Stakeholders to show"
                        data-testid="stakeholder-type-filter" />
        <ng-template #rowActions let-s>
          <a class="rq-action-link open" [routerLink]="linkTo(s)" [state]="list.linkState()" (click)="list.remember(s.id)"
             [attr.aria-label]="'Open stakeholder: ' + s.name" data-testid="stakeholder-open">
            <span class="open-text">Open stakeholder</span> <i class="pi pi-arrow-right" aria-hidden="true"></i>
          </a>
        </ng-template>
      </app-data-table>
    </app-list-page>

    <p-dialog header="Add stakeholder" [visible]="adding()" (visibleChange)="adding.set($event)" [modal]="true" [focusOnShow]="true"
              [dismissableMask]="true" closeAriaLabel="Close" [style]="{ width: '40rem' }" [breakpoints]="{ '720px': '95vw' }"
              data-testid="stakeholder-add-dialog">
      <div class="choices">
        <button type="button" class="choice" data-testid="stakeholder-add-user" (click)="add('new-user')">
          <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-user-plus"></i></span>
          <span class="choice-text"><span class="choice-name">Add a project user</span>
            <span class="choice-hint">Choose an existing Requel user and set their team and project permissions.</span></span>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </button>
        <button type="button" class="choice" data-testid="stakeholder-add-no-account" (click)="add('new-nonuser')">
          <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-users"></i></span>
          <span class="choice-text"><span class="choice-name">Add without a linked account</span>
            <span class="choice-hint">Record the interests and goals of a person or group.</span></span>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </button>
      </div>
    </p-dialog>

    <ng-template #typeCell let-s><app-tag [tone]="s.type === 'user' ? 'primary' : 'neutral'" [label]="s.typeLabel" /></ng-template>
    <ng-template #teamCell let-s>{{ s.team || '—' }}</ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    /* The default grey is under AA on the filter's own background. */
    .types { --p-togglebutton-color: var(--p-text-secondary-color); }
    app-data-table { container-type: inline-size; }
    .open { white-space: nowrap; }
    /* The arrow alone, once the words would be cut off. */
    @container (max-width: 64rem) {
      .open { justify-content: center; min-width: var(--rq-target-comfortable); min-height: var(--rq-target-comfortable); }
      .open-text { display: none; }
    }
    .choices { display: grid; gap: var(--rq-space-3); }
    .choice { display: flex; align-items: center; gap: var(--rq-space-3); width: 100%; padding: var(--rq-space-3) var(--rq-space-4);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-lg); background: var(--rq-card-bg);
      font: inherit; text-align: left; color: inherit; cursor: pointer; }
    .choice:hover { background: var(--rq-tint-bg); }
    .choice > .pi { color: var(--p-primary-color); }
    .choice-text { flex: 1; min-width: 0; }
    .choice-name, .choice-hint { display: block; }
    .choice-name { font-size: var(--rq-font-size-lg); font-weight: var(--rq-font-weight-bold); }
    .choice-hint { color: var(--p-text-secondary-color); }
  `]
})
export class StakeholderListComponent implements OnInit {
  /** #632: the filter text, type, sort and page, kept in the URL. */
  readonly list = listState('stakeholders', { sort: 'name', filters: ['type'] });
  private readonly loaded = signal<StakeholderDto[]>([]);
  readonly stakeholders = computed<StakeholderRow[]>(() => this.loaded().map(s => ({
    ...s,
    name: s.userDetails ? userLabel(s.name, s.userDetails.username) : s.name,
    username: s.userDetails?.username ?? '',
    typeLabel: STAKEHOLDER_TYPE_LABELS[s.type],
    team: s.userDetails?.teamName ?? '',
    goalCount: s.goalCount ?? 0,
  })));
  readonly types: { label: string; value: TypeFilter }[] = [
    { label: 'All', value: 'all' },
    { label: 'Project users', value: 'user' },
    { label: STAKEHOLDER_TYPE_LABELS['non-user'], value: 'no-account' },
  ];
  readonly type = computed<TypeFilter>(() => this.types.find(t => t.value === this.list.param('type'))?.value ?? 'all');
  /** The stakeholders of the type shown; the table applies the text, the sort and the page. */
  readonly shown = computed(() => {
    const type = this.type();
    return type === 'all' ? this.stakeholders() : this.stakeholders().filter(s => (s.type === 'user') === (type === 'user'));
  });
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** The choice of what to add is open. */
  readonly adding = signal(false);
  // #276: derived from the service signal rather than snapshotted after the load.
  readonly canEdit = computed(() => this.permissionService.canEdit('Stakeholder'));

  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<{ $implicit: StakeholderRow }>;
  @ViewChild('teamCell', { static: true }) teamCell!: TemplateRef<{ $implicit: StakeholderRow }>;
  columns: DataTableColumn<StakeholderRow>[] = [];

  private projectName = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private stakeholderService: StakeholderService,
    private permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Stakeholder', sortable: true, icon: s => s.type === 'user' ? 'pi pi-user' : 'pi pi-users',
        description: s => s.username, link: s => this.linkTo(s) },
      { field: 'entityKey', header: 'Key', sortable: true }, // #648
      { field: 'typeLabel', header: 'Type', sortable: true, cellTemplate: this.typeCell },
      { field: 'team', header: 'Team', sortable: true, cellTemplate: this.teamCell },
      { field: 'goalCount', header: 'Goals', sortable: true },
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
      this.loaded.set(await this.stakeholderService.listStakeholders(this.projectName));
    } catch {
      this.errorMessage.set('Failed to load stakeholders.');
    } finally {
      this.loading.set(false);
    }
  }

  showType(type: TypeFilter): void {
    this.list.set({ type: type === 'all' ? null : type });
  }

  onRowSelect(s: StakeholderRow): void {
    this.list.open(this.linkTo(s), s.id);
  }

  /** Opens the wizard for what was chosen; it comes back to this list as it is. */
  add(route: 'new-user' | 'new-nonuser'): void {
    this.adding.set(false);
    this.list.open(['/projects', this.projectName, 'stakeholders', route]);
  }

  linkTo(s: StakeholderDto): unknown[] {
    return ['/projects', this.projectName, 'stakeholders', s.entityKey ?? s.id];
  }
}
