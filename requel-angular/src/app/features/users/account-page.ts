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
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { canManageApiTokens } from '../../core/api-tokens.guard';
import { AuthService } from '../../core/auth.service';
import { ListPageComponent } from '../../shared/list-page';

export type AccountTab = 'profile' | 'preferences' | 'api-access';

/**
 * #641: the frame of My account: the title, who is signed in, and the tabs. Each tab is a page at its own
 * address that puts its content in this. API access is offered to those who have the permission for it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-account-page',
  standalone: true,
  imports: [ListPageComponent, RouterLink],
  template: `
    <app-list-page title="My account" layout="open" [showSearch]="false" [description]="name()">
      <nav class="rq-tabs" aria-label="My account views" data-testid="account-tabs">
        @for (t of tabs(); track t.key) {
          <a [routerLink]="t.link" [attr.aria-current]="tab() === t.key ? 'page' : null"
             [attr.data-testid]="'account-tab-' + t.key">{{ t.label }}</a>
        }
      </nav>
      <ng-content />
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .rq-tabs { margin-top: 0; }
  `],
})
export class AccountPageComponent {
  private readonly authService = inject(AuthService);

  readonly tab = input.required<AccountTab>();
  readonly name = computed(() => this.authService.user()?.name || this.authService.user()?.username || '');
  readonly tabs = computed(() => [
    { key: 'profile', label: 'Profile', link: '/account' },
    { key: 'preferences', label: 'Preferences', link: '/settings' },
    ...(canManageApiTokens(this.authService) ? [{ key: 'api-access', label: 'API access', link: '/account/api-access' }] : []),
  ]);
}
