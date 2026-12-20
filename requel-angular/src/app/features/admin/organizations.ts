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
import { OrganizationDto } from '../../models/user';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';

/**
 * #370: the organizations, at /organizations, each linking to its AI definitions: the ones every
 * project in it starts from. SystemAdmin only.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-organizations',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, RouterLink],
  template: `
    <app-list-page title="Organizations" [showSearch]="false" data-testid="organizations">
      <p class="intro">An organization's AI definitions are what each of its projects starts from,
        between the bundled definitions and the project's own.</p>
      <app-submit-error [message]="errorMessage()" testid="organizations-error"
                        [retryable]="errorMessage() != null" (retry)="load()" />
      @if (!loading() && organizations().length === 0 && errorMessage() == null) {
        <p class="ws-empty" data-testid="organizations-empty">No organizations yet. One is created
          when a project or user names it.</p>
      }
      <ul class="organization-list">
        @for (o of organizations(); track o.id) {
          <li [attr.data-testid]="'organization-' + o.name">
            <span class="name">{{ o.name }}</span>
            <a [routerLink]="['/organizations', o.name, 'definitions']"
               [attr.data-testid]="'organization-definitions-' + o.name">AI definitions</a>
          </li>
        }
      </ul>
    </app-list-page>
  `,
  styles: [`
    .intro { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .ws-empty { color: var(--p-text-secondary-color); }
    .organization-list { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 0.5rem; }
    .organization-list li { display: flex; gap: 1rem; align-items: baseline; }
    .name { min-width: 12rem; }
  `]
})
export class OrganizationsComponent implements OnInit {
  readonly organizations = signal<OrganizationDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private readonly userService = inject(UserService);

  ngOnInit(): void {
    void this.load();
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
