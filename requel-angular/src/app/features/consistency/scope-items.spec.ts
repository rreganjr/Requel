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
import { provideRouter } from '@angular/router';
import { CorpusScopeDto } from '../../models/corpus';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ScopeItemsComponent } from './scope-items';

const items = (entityType: string, prefix: string, ...names: string[]) =>
  ({ entityType, items: names.map((name, i) => ({ entityType, id: i + 1, name, entityKey: `${prefix}-00000${i}` })) });

describe('ScopeItemsComponent (#639)', () => {
  function create(scope: Partial<CorpusScopeDto>, searchable = true) {
    TestBed.configureTestingModule({ imports: [ScopeItemsComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ScopeItemsComponent);
    fixture.componentRef.setInput('projectName', 'Harbor Transit');
    fixture.componentRef.setInput('scope', { set: 'PROJECT', root: { entityType: 'Project', id: 7, name: 'Harbor Transit' }, total: 0, groups: [], ...scope });
    fixture.componentRef.setInput('searchable', searchable);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const at = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const headings = () => [...el.querySelectorAll('h3')].map(h => [...h.querySelectorAll('span')].map(s => s.textContent).join(' '));
    const visible = () => [...el.querySelectorAll('li')].filter(li => !li.closest('[hidden]')).map(li => li.textContent!.trim());
    const search = (text: string) => {
      const box = at('scope-search') as HTMLInputElement;
      box.value = text;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const click = (id: string) => { at(id)!.click(); fixture.detectChanges(); };
    return { fixture, el, at, headings, visible, search, click };
  }
  afterEach(() => { document.body.innerHTML = ''; });

  const PROJECT = { groups: [items('Goal', 'GO', 'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'), items('Story', 'ST', 'Beta story'), items('GlossaryTerm', 'GT', 'Fare')] };

  it('groups the items with their counts, the first type open and the rest closed', async () => {
    const { el, headings, visible, click, at } = create(PROJECT);
    expect(headings()).toEqual(['Goals 7', 'Stories 1', 'Glossary terms 1']);
    expect(visible()).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon']);
    expect(el.querySelector('li a')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/goals/GO-000000');
    click('scope-Story-toggle');
    expect(at('scope-Story-toggle')!.getAttribute('aria-expanded')).toBe('true');
    expect(visible()).toContain('Beta story');
    click('scope-Goal-toggle');
    expect(visible()).toEqual(['Beta story']);
    await expectNoAxeViolations(el);
  });

  it('shows the rest of a type when asked, and moves the focus to the first of them', async () => {
    const { fixture, visible, click, at } = create(PROJECT);
    expect(at('scope-Goal-all')!.textContent!.trim()).toBe('View all 7 goals');
    click('scope-Goal-all');
    await fixture.whenStable();
    expect(visible()).toHaveLength(7);
    expect(at('scope-Goal-all')).toBeNull();
    expect(document.activeElement!.textContent).toBe('Zeta');
  });

  it('finds items in every type, opens the ones with a match, and puts it all back', () => {
    const { headings, visible, search, click, el, at } = create(PROJECT);
    search(' beta ');
    expect(headings()).toEqual(['Goals 1', 'Stories 1']);
    expect(visible()).toEqual(['Beta', 'Beta story']);
    expect(el.querySelector('[role="status"]')!.textContent).toBe('2 items match');
    click('scope-Goal-toggle');
    expect(visible()).toEqual(['Beta story']);
    search('nothing like it');
    expect(at('scope-no-match')!.textContent).toContain('No item in this scope matches');
    search('');
    expect(headings()).toHaveLength(3);
    expect(visible()).toHaveLength(5);
  });

  it('names a use case\'s own parts, and opens the first type with more than one', () => {
    const { headings, visible, at } = create({ set: 'USE_CASE', groups: [items('UseCase', 'UC', 'Tap'), items('Actor', 'AC', 'Rider'),
      items('Scenario', 'SC', 'Accept', 'Decline')] }, false);
    expect(headings()).toEqual(['Use case 1', 'Primary actor 1', 'Scenarios 2']);
    expect(visible()).toEqual(['Accept', 'Decline']);
    expect(at('scope-search')).toBeNull();
  });

  it('says when there is nothing in it', () => {
    expect(create({}).at('scope-no-match')!.textContent).toBe('There are no items yet.');
  });
});
