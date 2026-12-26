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
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../core/user.service';
import { definitionsPath } from '../../models/assistant-definition';
import { OrganizationDto } from '../../models/user';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';

/**
 * #370: the organizations, at /organizations, each linking to its AI definitions: the ones every
 * project in it starts from. SystemAdmin only. #641: laid out as the project lists are (#632).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-organizations',
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, RouterLink],
  template: `
    <app-list-page title="Organizations" layout="open" [fill]="true" [showSearch]="false" data-testid="organizations"
                   description="Manage the AI definitions projects inherit from their organization. A project starts from them and can customize its own.">
      <app-data-table scrollHeight="flex" [list]="list" [noun]="['organization', 'organizations']" [value]="organizations()"
                      [columns]="columns" [loading]="loading()" [loadError]="errorMessage()" (retry)="load()" [rowClickable]="false"
                      testid="organizations" rowTestid="organization-row" emptyIcon="pi-building"
                      emptyTitle="No organizations yet" emptyMessage="One is created when a user or project names it.">
        <ng-template #rowActions let-o>
          <a class="p-button p-button-outlined p-button-sm" [routerLink]="definitions(o)" [state]="list.linkState()"
             [attr.data-row]="o.id" [attr.aria-label]="'AI definitions of ' + o.name" (click)="list.remember(o.id)"
             [attr.data-testid]="'organization-definitions-' + o.name">AI definitions <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
        </ng-template>
        <p tableNote class="note"><i class="pi pi-info-circle" aria-hidden="true"></i> Organizations are created when a user or project
          names one.</p>
      </app-data-table>
    </app-list-page>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .note { margin: var(--rq-space-3) 0 0; color: var(--p-text-secondary-color); }
    .note i { margin-right: var(--rq-space-1); }
    a.p-button { white-space: nowrap; }
    /* So that the button beside the name stays in a narrow window. */
    :host ::ng-deep .dt-item { min-width: 7rem; }
  `]
})
export class OrganizationsComponent implements OnInit {
  readonly list = listState('organizations', { base: '', sort: 'name' });
  readonly organizations = signal<OrganizationDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly columns: DataTableColumn<OrganizationDto>[] = [
    { field: 'name', header: 'Organization', sortable: true, icon: 'pi pi-building' },
  ];
  private readonly userService = inject(UserService);

  ngOnInit(): void {
    void this.load();
  }

  protected definitions(organization: OrganizationDto): string[] {
    return definitionsPath({ kind: 'organization', name: organization.name });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.organizations.set(await this.userService.listOrganizations());
    } catch {
      this.errorMessage.set('Failed to load the organizations.');
    } finally {
      this.loading.set(false);
    }
  }
}
