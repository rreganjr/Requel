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
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AccountPageComponent } from './account-page';
import { apiTokensGuard } from '../../core/api-tokens.guard';
import { AuthService } from '../../core/auth.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

describe('My account (#641)', () => {
  function configure(permissions: string[] | undefined, name = 'Nina Patel') {
    const user = signal({ username: 'nina.patel', name, permissions });
    TestBed.configureTestingModule({
      imports: [AccountPageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: { user } }],
    });
    return user;
  }

  function render(tab: 'profile' | 'preferences' | 'api-access') {
    const fixture = TestBed.createComponent(AccountPageComponent);
    fixture.componentRef.setInput('tab', tab);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const tabs = (el: HTMLElement) => Array.from(el.querySelectorAll('nav a')).map(a =>
    `${a.textContent?.trim()} ${a.getAttribute('href')}${a.getAttribute('aria-current') ? ' *' : ''}`);

  it('has a tab for each page, and says which one it is on', async () => {
    configure(['manageApiTokens']);
    const { el } = render('preferences');
    expect(tabs(el)).toEqual(['Profile /account', 'Preferences /settings *', 'API access /account/api-access']);
    expect(el.querySelector('h1')?.textContent).toBe('My account');
    await expectNoAxeViolations(el);
  });

  it('offers API access only to those who may have tokens', () => {
    configure([]);
    expect(tabs(render('profile').el)).toEqual(['Profile /account *', 'Preferences /settings']);
  });

  it('follows a change of the name', () => {
    const user = configure([]);
    const { fixture, el } = render('profile');
    expect(el.querySelector('.rq-display-text')?.textContent).toBe('Nina Patel');
    user.update(u => ({ ...u, name: '' }));
    fixture.detectChanges();
    expect(el.querySelector('.rq-display-text')?.textContent).toBe('nina.patel');
  });

  describe('the way to API access', () => {
    const enter = () => TestBed.runInInjectionContext(() =>
      apiTokensGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

    it('is open with the permission', () => {
      configure(['createProjects', 'manageApiTokens']);
      expect(enter()).toBe(true);
    });

    it.each([[[] as string[]], [['createProjects']], [undefined]])('leads to the profile with %p', permissions => {
      configure(permissions);
      expect((enter() as UrlTree).toString()).toBe('/account');
    });
  });
});
