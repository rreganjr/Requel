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
import { OrganizationsComponent } from './organizations';
import { UserService } from '../../core/user.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

describe('OrganizationsComponent (#370, #641)', () => {
  async function render(list: ReturnType<typeof vi.fn>, query = {}) {
    const route = new FakeListRoute(query, '');
    TestBed.configureTestingModule({
      imports: [OrganizationsComponent],
      providers: [provideRouter([]), route.provider, { provide: UserService, useValue: { listOrganizations: list } }],
    });
    route.follow(TestBed.inject(Router));
    const fixture = TestBed.createComponent(OrganizationsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const TWO = [{ id: 1, name: 'Transit Operations' }, { id: 2, name: 'Acme' }];

  it('links each organization to its AI definitions, one with spaces in its name too', async () => {
    const { el } = await render(vi.fn().mockResolvedValue(TWO));
    expect(Array.from(el.querySelectorAll('tbody .dt-item-name')).map(n => n.textContent)).toEqual(['Acme', 'Transit Operations']);
    expect(el.querySelector('[data-testid="organization-definitions-Transit Operations"]')?.getAttribute('href'))
      .toBe('/organizations/Transit%20Operations/definitions');
    expect(el.textContent).toContain('A project starts from them and can customize its own.');
    expect(el.textContent).toContain('Organizations are created when a user or project names one.');
    await expectNoAxeViolations(el);
  });

  it('filters by name, from the address', async () => {
    const { el } = await render(vi.fn().mockResolvedValue(TWO), { q: 'transit' });
    expect(el.querySelectorAll('[data-testid="organization-row"]')).toHaveLength(1);
    expect(el.querySelector('[data-testid="organizations-count"]')?.textContent).toBe('1 of 2 organizations');
  });

  it('says when there are none, and when they fail to load', async () => {
    let rendered = await render(vi.fn().mockResolvedValue([]));
    expect(rendered.el.querySelector('[data-testid="organizations-empty"]')?.textContent).toContain('created when a user or project names it');
    TestBed.resetTestingModule();
    rendered = await render(vi.fn().mockRejectedValue(new Error('offline')));
    expect(rendered.el.querySelector('[data-testid="organizations-error"]')?.textContent)
      .toContain('Failed to load');
  });
});
