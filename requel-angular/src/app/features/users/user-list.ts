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
import { Component, OnInit, TemplateRef, ViewChild, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { UserService } from '../../core/user.service';
import { ASSISTANT_ROLE, compareRoles, roleLabel } from '../../models/role';
import { UserDto } from '../../models/user';
import { ListPageComponent } from '../../shared/list-page';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { AppTagComponent } from '../../shared/app-tag';
import { listState } from '../../shared/list-state';

/** A user as the list shows it, with the roles in the order and the words the pages use. */
type UserRow = UserDto & { initials: string; systemRoles: { name: string; label: string }[] };

/**
 * The Users list at /users. #641: laid out as the project lists are (#632), with the filters in the URL, so
 * that coming back from a user's page shows the same ones.
 *
 * The accounts the assistants act as are left out until the Assistant role is picked, since a server has
 * more of them than it does people; a line under the list says how many there are.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-user-list',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, AppTagComponent, ButtonModule, SelectModule, FormsModule, RouterLink],
  template: `
    <app-list-page title="Users" layout="open" [fill]="true" [showSearch]="false">
      <p-button actions label="New user" icon="pi pi-plus" data-testid="user-list-new" (onClick)="onNewUser()" />

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['user', 'users']" [value]="shown()" [totalRows]="total()"
                      [columns]="columns" [loading]="loading()" [loadError]="loadError()" (retry)="load()"
                      [globalFilterFields]="['username', 'name', 'emailAddress', 'organizationName']"
                      [defaultActions]="false" testid="user-list" rowTestid="user-list-row" (rowClick)="onRowSelect({ data: $event })"
                      emptyTitle="No users yet"
                      emptyMessage="Add the people who can sign in to Requel."
                      emptyIcon="pi-users" emptyActionLabel="New user"
                      [showEmptyAction]="true" (emptyAction)="onNewUser()">
        <div toolbarActions class="filters">
          <p-select [options]="organizations()" optionLabel="label" optionValue="value" [ngModel]="organization()"
                    (ngModelChange)="list.set({ organization: $event || null })" ariaLabel="Organization"
                    data-testid="user-list-organization" />
          <p-select [options]="roles()" optionLabel="label" optionValue="value" [ngModel]="role()"
                    (ngModelChange)="list.set({ role: $event || null })" ariaLabel="System role"
                    data-testid="user-list-role" />
        </div>
        @if (hiddenAssistants(); as count) {
          <p tableNote class="note" data-testid="user-list-assistants">
            {{ count === 1 ? '1 assistant account is' : count + ' assistant accounts are' }} not shown.
            <button type="button" class="rq-action-link" (click)="list.set({ role: assistantRole })">Show assistants</button>
          </p>
        }
      </app-data-table>
    </app-list-page>

    <ng-template #nameCell let-user>
      <div class="person">
        <span class="initials" aria-hidden="true">{{ user.initials }}</span>
        <div class="who">
          <a class="rq-item-link" [routerLink]="['/users', user.username]" [state]="list.linkState()"
             [attr.data-row]="user.id" (click)="$event.stopPropagation(); list.remember(user.id)">{{ user.name || user.username }}</a>
          <span class="username">{{ user.username }}</span>
        </div>
      </div>
    </ng-template>
    <ng-template #rolesCell let-user>
      <span class="roles">
        @for (r of user.systemRoles; track r.name) {
          <app-tag [tone]="r.name === 'SystemAdminUserRole' ? 'primary' : 'neutral'" [label]="r.label" />
        }
      </span>
    </ng-template>
  `,
  styles: [`
    /* Fill mode (#221): claim main-content's height so the data-table body
       scrolls between a pinned header and the paginator. */
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .filters { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .person { display: flex; align-items: center; gap: var(--rq-space-3); min-width: 14rem; }
    .initials { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 2.5rem; height: 2.5rem;
      border-radius: 50%; background: var(--rq-tint-bg); color: var(--p-primary-color); font-weight: var(--rq-font-weight-bold); }
    .who { min-width: 0; overflow-wrap: anywhere; }
    .username { display: block; color: var(--p-text-secondary-color); }
    .roles { display: flex; flex-wrap: wrap; gap: var(--rq-space-1); }
    .note { margin: var(--rq-space-3) 0 0; color: var(--p-text-secondary-color); }
  `]
})
export class UserListComponent implements OnInit {

  /** #641: the filter text, the two filters, the sort and the page, kept in the URL. */
  readonly list = listState('users', { base: '', sort: 'name', filters: ['organization', 'role'] });
  readonly users = signal<UserRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  protected readonly assistantRole = ASSISTANT_ROLE;

  /** The organizations and roles there are users in; blank for all of them. */
  readonly organizations = computed(() => [{ label: 'All organizations', value: '' },
    ...distinct(this.users().map(u => u.organizationName ?? '')).sort((a, b) => a.localeCompare(b))
      .map(name => ({ label: name, value: name }))]);
  readonly roles = computed(() => [{ label: 'All roles', value: '' },
    ...distinct(this.users().flatMap(u => u.roles)).sort(compareRoles).map(name => ({ label: roleLabel(name), value: name }))]);
  readonly organization = computed(() => known(this.list.param('organization'), this.organizations()));
  readonly role = computed(() => known(this.list.param('role'), this.roles()));

  private readonly people = computed(() => this.users().filter(u => !u.roles.includes(ASSISTANT_ROLE)));
  /** The users the filters choose from, for the count and for "No users yet". */
  readonly total = computed(() => (this.role() === ASSISTANT_ROLE ? this.users() : this.people()).length);
  readonly hiddenAssistants = computed(() => this.role() === ASSISTANT_ROLE ? 0 : this.users().length - this.people().length);
  readonly shown = computed(() => (this.role() === ASSISTANT_ROLE ? this.users() : this.people())
    .filter(u => !this.organization() || u.organizationName === this.organization())
    .filter(u => !this.role() || u.roles.includes(this.role())));

  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<{ $implicit: UserRow }>;
  @ViewChild('rolesCell', { static: true }) rolesCell!: TemplateRef<{ $implicit: UserRow }>;
  columns: DataTableColumn<UserRow>[] = [];

  constructor(private userService: UserService) {}

  async ngOnInit(): Promise<void> {
    this.columns = [
      { field: 'name', header: 'Name', sortable: true, cellTemplate: this.nameCell },
      { field: 'organizationName', header: 'Organization', sortable: true },
      { field: 'emailAddress', header: 'Email', sortable: true },
      { field: 'roles', header: 'System roles', cellTemplate: this.rolesCell }
    ];
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.users.set((await this.userService.listUsers()).map(toRow));
    } catch {
      this.loadError.set('Failed to load the users.');
    } finally {
      this.loading.set(false);
    }
  }

  onNewUser(): void {
    this.list.open(['/users', 'new']);
  }

  onRowSelect(event: { data?: UserDto | UserDto[] }): void {
    const user = Array.isArray(event.data) ? event.data[0] : event.data;
    if (user) {
      this.list.open(['/users', user.username], user.id);
    }
  }
}

function toRow(user: UserDto): UserRow {
  return { ...user, initials: initialsOf(user.name || user.username),
    systemRoles: [...user.roles].sort(compareRoles).map(name => ({ name, label: roleLabel(name) })) };
}

/** "Maya Chen" → "MC", "project" → "P". */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  return [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map(w => [...w][0] ?? '').join('').toUpperCase();
}

function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/** A filter's value from the URL, or blank when it isn't one of the choices. */
function known(value: string | null, options: { value: string }[]): string {
  return options.find(o => o.value === value)?.value ?? '';
}
