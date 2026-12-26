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
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ListNoMatchComponent } from './list-no-match';
import { listState } from './list-state';

@Component({ selector: 'app-project-list-page', template: '' })
class ProjectListPage { readonly list = listState('goals', { filters: ['tag'] }); }
@Component({ selector: 'app-organization-list-page', template: '' })
class OrganizationListPage { readonly list = listState('definitions', { base: '/organizations', filters: ['kind'] }); }

@Component({ selector: 'app-user-list-page', template: '' })
class UserListPage { readonly list = listState('users', { base: '', filters: ['role'] }); }

describe('ListState (#632)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([
    { path: 'projects/:name/goals', component: ProjectListPage },
    { path: 'organizations/:name/definitions', component: OrganizationListPage },
    { path: 'users', component: UserListPage },
  ])] }));

  it('knows its project and its own address', async () => {
    const harness = await RouterTestingHarness.create();
    const { list } = await harness.navigateByUrl('/projects/Harbor%20Transit/goals?q=fare&tag=7', ProjectListPage);
    expect(list.projectName()).toBe('Harbor Transit');
    expect(list.url()).toBe('/projects/Harbor%20Transit/goals?q=fare&tag=7');
  });

  it('can be outside the projects, with no project of its own (#638)', async () => {
    const harness = await RouterTestingHarness.create();
    const { list } = await harness.navigateByUrl('/organizations/Acme/definitions?kind=POLICY', OrganizationListPage);
    expect(list.projectName()).toBe('');
    expect(list.param('kind')).toBe('POLICY');
    expect(list.url()).toBe('/organizations/Acme/definitions?kind=POLICY');
  });

  it('can have no owner at all (#641)', async () => {
    const harness = await RouterTestingHarness.create();
    const { list } = await harness.navigateByUrl('/users?role=x&q=nina', UserListPage);
    expect(list.projectName()).toBe('');
    expect(list.url()).toBe('/users?role=x&q=nina');
  });

  it('offers no project search where there is no project (#638)', () => {
    TestBed.configureTestingModule({ imports: [ListNoMatchComponent] });
    const fixture = TestBed.createComponent(ListNoMatchComponent);
    fixture.componentRef.setInput('query', 'fare rules');
    fixture.componentRef.setInput('noun', ['definition', 'definitions']);
    fixture.componentRef.setInput('projectName', '');
    fixture.componentRef.setInput('from', '/organizations/Acme/definitions');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="list-search-project"]')).toBeNull();
    expect(el.textContent).toContain('Clear the filter to see the definition list.');
  });
});
