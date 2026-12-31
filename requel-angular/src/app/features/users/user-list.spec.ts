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
import { provideRouter, Router } from '@angular/router';
import { UserListComponent } from './user-list';
import { UserService } from '../../core/user.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

const user = (id: number, username: string, name: string, organizationName: string | null, ...roles: string[]) => ({
  id, version: 0, username, name, emailAddress: `${username}@example.test`, phoneNumber: null, organizationName, roles,
  permissions: [], permissionsByRole: null });

const MOCK_USERS = [
  user(1, 'maya.chen', 'Maya Chen', 'Harbor Transit', 'SystemAdminUserRole', 'ProjectUserRole'),
  user(2, 'avery.lee', 'Avery Lee', 'Transit Operations', 'ProjectUserRole'),
  user(3, 'jules', '', null, 'ProjectUserRole'),
  user(4, 'assistant', 'Analysis Assistant', 'Requel', 'AssistantUserRole', 'ProjectUserRole'),
  user(5, 'assistant-goals', 'Assistant goals', 'Requel', 'ProjectUserRole', 'AssistantUserRole'),
];

describe('UserListComponent', () => {
  let listUsers: ReturnType<typeof vi.fn>;
  let route: FakeListRoute;
  let navigate: ReturnType<FakeListRoute['follow']>;

  beforeEach(() => {
    listUsers = vi.fn().mockResolvedValue(MOCK_USERS);
  });

  async function render(query = {}) {
    route = new FakeListRoute(query, '');
    TestBed.configureTestingModule({
      imports: [UserListComponent],
      providers: [provideRouter([]), route.provider, { provide: UserService, useValue: { listUsers } }],
    });
    navigate = route.follow(TestBed.inject(Router));
    const fixture = TestBed.createComponent(UserListComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, settle, comp: fixture.componentInstance,
      names: () => Array.from(el.querySelectorAll('a.rq-item-link')).map(a => a.textContent?.trim()) };
  }

  it('lists people by name, with their username, organization, email and roles', async () => {
    const { el, names } = await render();
    expect(names()).toEqual(['jules', 'Avery Lee', 'Maya Chen']);
    const maya = Array.from(el.querySelectorAll('tbody tr')).find(r => r.textContent?.includes('Maya Chen'))!;
    expect(maya.querySelector('.initials')?.textContent).toBe('MC');
    expect(maya.textContent).toContain('maya.chen');
    expect(maya.textContent).toContain('Harbor Transit');
    expect(Array.from(maya.querySelectorAll('app-tag')).map(t => t.textContent?.trim())).toEqual(['Project user', 'System administrator']);
    expect(el.querySelector('[data-testid="user-list-count"]')?.textContent).toBe('3 users');
    await expectNoAxeViolations(el);
  });

  it('leaves the assistants out until they are asked for (#641)', async () => {
    const { el, settle, names } = await render();
    const note = () => el.querySelector('[data-testid="user-list-assistants"]');
    expect(note()?.textContent).toContain('2 assistant accounts are not shown.');
    note()!.querySelector('button')!.click();
    await settle();
    expect(route.query).toEqual({ role: 'AssistantUserRole' });
    expect(names()).toEqual(['Analysis Assistant', 'Assistant goals']);
    expect(note()).toBeNull();
  });

  it('filters by organization and role, from the address', async () => {
    const { comp, names, settle } = await render({ organization: 'Harbor Transit' });
    expect(names()).toEqual(['Maya Chen']);
    comp.list.set({ organization: null, role: 'ProjectUserRole' });
    await settle();
    expect(names()).toEqual(['jules', 'Avery Lee', 'Maya Chen']);
    comp.list.set({ role: 'SystemAdminUserRole' });
    await settle();
    expect(names()).toEqual(['Maya Chen']);
    expect(comp.organizations().map(o => o.label)).toEqual(['All organizations', 'Harbor Transit', 'Requel', 'Transit Operations']);
    expect(comp.roles().map(r => r.label)).toEqual(['All roles', 'Project user', 'System administrator', 'Assistant']);
  });

  it('ignores a filter it does not know', async () => {
    const { names } = await render({ organization: 'Nowhere', role: 'x' });
    expect(names()).toHaveLength(3);
  });

  it('searches the username, name, email and organization', async () => {
    const { comp, names, settle } = await render();
    for (const [text, found] of [['AVERY.LEE@', 'Avery Lee'], ['operations', 'Avery Lee'], ['maya.c', 'Maya Chen']]) {
      comp.list.setQuery(text);
      await settle();
      expect(names(), text).toEqual([found]);
    }
  });

  it('opens a user by the name or the row, and takes the list along', async () => {
    const { el } = await render({ q: 'maya' });
    const link = el.querySelector<HTMLAnchorElement>('a.rq-item-link')!;
    expect(link.getAttribute('href')).toBe('/users/maya.chen');
    el.querySelector<HTMLElement>('tbody tr.dt-row')!.click();
    expect(navigate).toHaveBeenCalledWith(['/users', 'maya.chen'], { state: { listUrl: '/users?q=maya' } });
  });

  it('starts a new user from the button on the page', async () => {
    const { el } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="user-list-new"] button')!.click();
    expect(navigate).toHaveBeenCalledWith(['/users', 'new'], expect.anything());
  });

  it('says when the users fail to load, and tries again', async () => {
    listUsers.mockRejectedValueOnce(new Error('offline'));
    const { el, settle, names } = await render();
    expect(el.querySelector('[data-testid="user-list-error"]')?.textContent).toContain('Failed to load the users.');
    el.querySelector<HTMLButtonElement>('[data-testid="user-list-error"] button')!.click();
    await settle();
    expect(names()).toHaveLength(3);
  });
});
