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
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { IssueDiscussionComponent } from './issue-discussion';
import { OpenIssuesComponent } from './open-issues';
import { FakeListRoute } from '../../shared/testing/list-route';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { OpenIssueDto } from '../../models/open-issue';

const flush = () => new Promise(r => setTimeout(r, 0));

function row(issueId: number, change: Partial<OpenIssueDto> = {}): OpenIssueDto {
  return { issueId, issueText: `Issue ${issueId}`, mustBeResolved: false, severity: 'MEDIUM',
    entityType: 'Goal', entityId: issueId * 10, entityName: `Item ${issueId}`, source: null, stale: false, ...change };
}

const discussion = (issueId: number, change: object = {}) => ({ notes: [], issues: [{
  id: issueId, version: 0, text: `Issue ${issueId}`, mustBeResolved: false, severity: 'MEDIUM', resolved: false,
  resolvedBy: null, resolvedByPosition: null, createdBy: 'maya', positions: [], ...change }] });

// Server order (#271): severity first, then fresh before stale.
const ISSUES = [
  row(1, { mustBeResolved: true, severity: 'HIGH', issueText: 'Missing details' }),
  row(2, { severity: 'HIGH', stale: true, source: 'ASSISTANT:legacy-lexical', entityType: 'UseCase' }),
  row(3, { mustBeResolved: true, entityType: 'UserStakeholder', entityName: 'Rider group' }),
  row(4, { severity: 'LOW', source: 'ASSISTANT:gone', entityType: 'NonUserStakeholder' }),
];

describe('OpenIssuesComponent', () => {
  let http: HttpTestingController;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: OpenIssuesComponent;
  let route: FakeListRoute;

  const el = () => fixture.nativeElement as HTMLElement;
  const at = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
  const text = (id: string) => at(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const shown = () => all('open-issue-toggle').map(t => Number(t.dataset['toggle']!.split('-')[0]));
  const toggle = (id: number) => all('open-issue-toggle').find(t => t.dataset['toggle']!.startsWith(`${id}-`))!;
  const listRequest = () => http.expectOne(r => r.url.endsWith('/open-issues'));
  const panelRequest = () => http.expectOne(r => r.url === '/api/annotations');

  async function settle() {
    for (let i = 0; i < 4; i++) {
      await flush();
      fixture.detectChanges();
    }
  }

  function create(query: Params = {}) {
    route = new FakeListRoute(query);
    TestBed.configureTestingModule({
      imports: [OpenIssuesComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), route.provider],
    });
    http = TestBed.inject(HttpTestingController);
    route.follow(TestBed.inject(Router));
    fixture = TestBed.createComponent(OpenIssuesComponent);
    comp = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  async function load(rows: OpenIssueDto[] = ISSUES, query: Params = {}) {
    create(query);
    listRequest().flush(rows);
    http.expectOne(r => r.url.endsWith('/assistants'))
      .flush([{ assistantId: 'legacy-lexical', displayName: 'Spelling', enabled: true }]);
    await settle();
  }

  async function open(id: number, answer: object | null = discussion(id)) {
    toggle(id).focus();
    toggle(id).click();
    await settle();
    if (answer) {
      panelRequest().flush(answer);
      await settle();
    }
  }

  afterEach(() => {
    http.verify();
    fixture.nativeElement.remove();
  });

  describe('the table', () => {
    it('leads with the issue, its item, severity and resolution', async () => {
      await load();
      const headers = Array.from(el().querySelectorAll('th')).map(h => h.textContent!.trim());
      expect(headers).toEqual(['', 'Issue', 'Project item', 'Severity', 'Resolution', 'Actions']);
      expect(shown()).toEqual([1, 2, 3, 4]);
      expect(all('open-issue-severity').map(t => t.textContent!.trim())).toEqual(['High', 'High', 'Medium', 'Low']);
      expect(all('open-issue-required')).toHaveLength(2);
      expect(all('open-issue-required')[0].textContent!.trim()).toBe('Required');
      expect(all('open-issue-optional')[0].textContent!.trim()).toBe('Advisory');
    });

    it('sorts a stale issue after the fresh ones of its severity (#270)', async () => {
      await load();
      expect(comp.issues().map(i => i.sortRank)).toEqual([7, 6, 5, 3]);
    });

    it('names the assistant that raised an issue, or says that one did', async () => {
      await load();
      expect(all('open-issue-raised-by').map(t => t.textContent)).toEqual(['Spelling assistant', 'Raised by an assistant']);
    });

    it('still lists the issues when the assistants cannot be read', async () => {
      create();
      listRequest().flush(ISSUES);
      http.expectOne(r => r.url.endsWith('/assistants')).flush('no', { status: 500, statusText: 'Error' });
      await settle();
      expect(all('open-issue-raised-by').map(t => t.textContent))
        .toEqual(['Raised by an assistant', 'Raised by an assistant']);
    });

    it('marks a stale issue beside its resolution, and mutes its text', async () => {
      await load();
      expect(all('open-issue-stale').map(t => t.textContent!.trim())).toEqual(['May no longer apply']);
      expect(el().querySelectorAll('[data-testid="open-issue-text"][data-stale="true"]')).toHaveLength(1);
    });

    it.each([
      ['a goal, on its Notes & issues tab (#627)', { entityType: 'Goal', entityId: 10 }, '/projects/proj1/goals/10?tab=notes'],
      ['a step (#476)', { entityType: 'Step', entityId: 9 }, '/projects/proj1/steps/9?tab=notes'],
      ['the project, at its notes and issues (#609)', { entityType: 'Project', entityId: 3 }, '/projects/proj1#annotations'],
      ['a use case, on its Notes & issues tab (#625)', { entityType: 'UseCase', entityId: 30 }, '/projects/proj1/use-cases/30?tab=notes'],
    ])('links to %s', async (_what, item, href) => {
      await load([row(1, item)]);
      expect(at('open-issue-entity-link')!.getAttribute('href')).toBe(href);
    });

    it('shows the name alone for an item without a page', async () => {
      await load([row(1, { entityType: 'Unknown' })]);
      expect(at('open-issue-entity-link')).toBeNull();
      expect(text('open-issue-entity-name')).toBe('Item 1');
    });

    it('shows why the list could not be loaded, without counts, and tries again', async () => {
      create();
      listRequest().flush('no', { status: 500, statusText: 'Error' });
      http.expectOne(r => r.url.endsWith('/assistants')).flush([]);
      await settle();
      expect(text('open-issues-error')).toContain('Failed to load open issues.');
      expect(at('open-issues-counts')).toBeNull();
      expect(at('open-issues-empty')).toBeNull();
      at('error-state-retry')!.querySelector('button')!.click();
      listRequest().flush(ISSUES);
      await settle();
      expect(shown()).toHaveLength(4);
    });

    it('has no axe violations, with an issue open', async () => {
      await load();
      await open(1, discussion(1, { positions: [{ id: 5, version: 0, text: 'Ask riders', createdBy: 'maya',
        positionType: 'Position', arguments: [{ id: 6, version: 0, text: 'Cheap', supportLevel: 'For', createdBy: null }] }] }));
      await expectNoAxeViolations(el());
    });
  });

  describe('counts and filters', () => {
    it('counts the open and the required issues of the whole project, whatever the filters', async () => {
      await load(ISSUES, { severity: 'HIGH', type: 'Use case' });
      expect(shown()).toEqual([2]);
      expect(text('open-issues-total')).toBe('4 open');
      expect(text('open-issues-required-count')).toBe('2 require resolution');
      expect(text('open-issues-scope-all')).toBe('All issues 4');
      expect(text('open-issues-scope-required')).toBe('Requires resolution 2');
      expect(text('open-issues-scope-advisory')).toBe('Advisory 2');
    });

    it('says how many require resolution only when some do', async () => {
      await load([row(1)]);
      expect(text('open-issues-counts')).toBe('1 open');
    });

    it('starts on All issues, and keeps the other choices in the URL', async () => {
      await load();
      expect(at('open-issues-scope-all')!.getAttribute('aria-pressed')).toBe('true');
      at('open-issues-scope-required')!.click();
      await settle();
      expect(route.query).toEqual({ scope: 'required' });
      expect(shown()).toEqual([1, 3]);
      at('open-issues-scope-advisory')!.click();
      await settle();
      expect(shown()).toEqual([2, 4]);
      at('open-issues-scope-all')!.click();
      await settle();
      expect(route.query).toEqual({});
      expect(shown()).toHaveLength(4);
    });

    it('opens on Requires resolution from a link', async () => {
      await load(ISSUES, { scope: 'required' });
      expect(shown()).toEqual([1, 3]);
      expect(at('open-issues-scope-required')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('ignores a scope or severity it does not know', async () => {
      await load(ISSUES, { scope: 'x', severity: 'x' });
      expect(shown()).toHaveLength(4);
    });

    it('filters by a lowest severity, without reading the list again (#338)', async () => {
      await load();
      comp.chooseSeverity('MEDIUM');
      await settle();
      expect(shown()).toEqual([1, 2, 3]);
      comp.chooseSeverity('HIGH');
      await settle();
      expect(shown()).toEqual([1, 2]);
      comp.chooseSeverity('ALL');
      await settle();
      expect(route.query).toEqual({});
      expect(shown()).toHaveLength(4);
    });

    it('filters by the item types that have issues, with both kinds of stakeholder as one', async () => {
      await load();
      expect(comp.typeOptions().map(o => o.label)).toEqual(['All item types', 'Goal', 'Stakeholder', 'Use case']);
      comp.list.set({ type: 'Stakeholder' });
      await settle();
      expect(shown()).toEqual([3, 4]);
    });

    it('hides the stale issues, and offers to only when there are some (#270)', async () => {
      await load();
      at('open-issues-hide-stale')!.querySelector('button')!.click();
      await settle();
      expect(route.query).toEqual({ stale: 'hide' });
      expect(shown()).toEqual([1, 3, 4]);
      TestBed.resetTestingModule();
      await load([row(1)]);
      expect(at('open-issues-hide-stale')).toBeNull();
    });

    it('combines the scope, severity, item type, stale and text filters', async () => {
      const rows = [row(1, { severity: 'HIGH', issueText: 'Fare rule' }), row(2, { severity: 'HIGH' }),
        row(3, { severity: 'HIGH', issueText: 'Fare rule', stale: true }), row(4, { severity: 'LOW', issueText: 'Fare rule' }),
        row(5, { severity: 'HIGH', issueText: 'Fare rule', mustBeResolved: true }),
        row(6, { severity: 'HIGH', issueText: 'Fare rule', entityType: 'Story' })];
      await load(rows, { scope: 'advisory', severity: 'HIGH', type: 'Goal', stale: 'hide', q: 'fare' });
      expect(shown()).toEqual([1]);
      expect(text('open-issues-total')).toBe('6 open');
    });

    it('finds an issue by the assistant that raised it', async () => {
      await load(ISSUES, { q: 'spelling' });
      expect(shown()).toEqual([2]);
    });

    it('tells no open issues from none that match, and clears the filters', async () => {
      await load([row(1, { mustBeResolved: true })], { scope: 'advisory' });
      expect(text('open-issues-no-match')).toContain('No issues match these filters');
      expect(text('open-issues-required-count')).toBe('1 requires resolution');
      at('list-clear-filters')!.querySelector('button')!.click();
      await settle();
      expect(shown()).toEqual([1]);
      TestBed.resetTestingModule();
      await load([], { scope: 'required' });
      expect(text('open-issues-empty')).toContain('No open issues');
      expect(at('open-issues-scope-all')).toBeNull();
    });
  });

  describe('an issue opened in place (#622)', () => {
    it('shows the discussion in a full-width row under its own, and hides it again', async () => {
      await load();
      expect(toggle(1).getAttribute('aria-expanded')).toBe('false');
      expect(toggle(1).getAttribute('aria-label')).toBe('Open issue: Missing details');
      await open(1);
      expect(route.query).toEqual({ issue: '1' });
      const panelRow = toggle(1).closest('tr')!.nextElementSibling as HTMLElement;
      expect(panelRow.dataset['testid']).toBe('open-issues-expansion');
      expect(panelRow.querySelector('td')!.getAttribute('colspan')).toBe(String(el().querySelectorAll('th').length));
      expect(toggle(1).getAttribute('aria-expanded')).toBe('true');
      expect(toggle(1).getAttribute('aria-label')).toBe('Hide issue: Missing details');
      expect(el().querySelector('#' + toggle(1).getAttribute('aria-controls'))).toBe(at('issue-discussion'));
      expect(document.activeElement).toBe(toggle(1));

      toggle(1).click();
      await settle();
      expect(route.query).toEqual({});
      expect(at('issue-discussion')).toBeNull();
      expect(document.activeElement).toBe(toggle(1));
    });

    it('keeps one open at a time, and drops the answer for the one that was closed', async () => {
      await load();
      await open(1, null);
      const first = panelRequest();
      toggle(3).click();
      await settle();
      panelRequest().flush(discussion(3, { createdBy: 'nina' }));
      if (!first.cancelled) first.flush(discussion(1));
      await settle();
      expect(all('issue-discussion')).toHaveLength(1);
      expect(text('issue-discussion-context')).toBe('Raised by nina');
      expect(shown()).toHaveLength(4);
    });

    it('opens an issue on two items under the row it was opened from only', async () => {
      await load([row(7, { entityId: 70 }), row(7, { entityId: 71, entityName: 'Other' })]);
      const second = all('open-issue-toggle')[1];
      second.click();
      await settle();
      const request = panelRequest();
      expect(request.request.params.get('entityId')).toBe('71');
      request.flush(discussion(7));
      await settle();
      expect(all('issue-discussion')).toHaveLength(1);
      expect(all('open-issue-toggle').map(t => t.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    });

    it('leaves the ticked rows and the bulk toolbar alone', async () => {
      await load();
      comp.table().onSelectionChange(comp.issues().filter(i => i.issueId !== 1));
      await settle();
      expect(text('bulk-count')).toBe('3 selected');
      await open(1);
      expect(text('bulk-count')).toBe('3 selected');
      toggle(1).click();
      await settle();
      expect(text('bulk-count')).toBe('3 selected');
      expect(el().querySelectorAll('.dt-row--selected')).toHaveLength(3);
    });

    it('closes when a filter hides it, without touching the filter', async () => {
      await load();
      await open(1);
      comp.list.set({ scope: 'advisory' });
      await settle();
      expect(at('issue-discussion')).toBeNull();
      expect(route.query).toEqual({ scope: 'advisory' });
      expect(at('open-issues-notice')).toBeNull();
    });

    it('stays open when a filter leaves it on the page', async () => {
      await load();
      await open(1);
      comp.list.set({ scope: 'required' });
      await settle();
      http.match(r => r.url === '/api/annotations').forEach(r => r.flush(discussion(1)));
      await settle();
      expect(at('issue-discussion')).not.toBeNull();
      expect(route.query).toEqual({ scope: 'required', issue: '1' });
    });

    it('closes when another page is shown', async () => {
      await load(Array.from({ length: 30 }, (_, i) => row(i + 1)));
      await open(2);
      comp.list.setPage(2);
      await settle();
      expect(shown()).toEqual([26, 27, 28, 29, 30]);
      expect(at('issue-discussion')).toBeNull();
      expect(route.query).toEqual({ page: '2' });
    });

    it('tries a failed discussion again while the table stays usable', async () => {
      await load();
      await open(1, null);
      panelRequest().flush('no', { status: 500, statusText: 'Error' });
      await settle();
      expect(text('issue-discussion-error')).toContain('The discussion could not be loaded.');
      expect(shown()).toHaveLength(4);
      at('issue-discussion-error')!.querySelector('button')!.click();
      panelRequest().flush(discussion(1));
      await settle();
      expect(text('issue-discussion-context')).toBe('Raised by maya');
    });

    it.each([
      ['resolved', () => panelRequest().flush(discussion(1, { resolved: true }))],
      ['removed', () => panelRequest().flush({ notes: [], issues: [] })],
      ['removed with its item', () => panelRequest().flush('gone', { status: 404, statusText: 'Not Found' })],
    ])('says so and reads the list again when the issue was %s elsewhere', async (_how, answer) => {
      await load();
      comp.table().onSelectionChange(comp.issues().filter(i => i.issueId < 3));
      await open(1, null);
      answer();
      await settle();
      listRequest().flush(ISSUES.slice(1));
      await settle();
      expect(text('open-issues-notice')).toBe('“Missing details” is no longer open.');
      expect(shown()).toEqual([2, 3, 4]);
      expect(route.query).toEqual({});
      expect(text('bulk-count')).toBe('1 selected');
      expect(document.activeElement).toBe(at('data-table-search'));
    });
  });

  it('says what an answer did, and lists what is still open (#647)', async () => {
    await load();
    await open(1);
    fixture.debugElement.query(By.directive(IssueDiscussionComponent)).componentInstance.answered.emit('Answer saved.');
    await settle();
    listRequest().flush(ISSUES.slice(1));
    await settle();
    expect(text('open-issues-notice')).toBe('Answer saved.');
    expect(shown()).toEqual([2, 3, 4]);
    expect(route.query).toEqual({});
    expect(document.activeElement).toBe(at('data-table-search'));
  });

  describe('a link to an issue', () => {
    const answer = async (id: number) => {
      panelRequest().flush(discussion(id));
      await settle();
    };

    it('opens its discussion', async () => {
      await load(ISSUES, { issue: '3' });
      await answer(3);
      expect(toggle(3).getAttribute('aria-expanded')).toBe('true');
    });

    it('clears the filters that hide it, and only those', async () => {
      await load(ISSUES, { issue: '3', scope: 'advisory', type: 'Stakeholder', q: 'missing' });
      await answer(3);
      expect(route.query).toEqual({ issue: '3', type: 'Stakeholder' });
      expect(shown()).toEqual([3, 4]);
    });

    it('opens an issue on two items under the one the filters leave, and leaves the filters', async () => {
      await load([row(7, { entityId: 70, entityName: 'Alpha' }), row(7, { entityId: 71, entityName: 'Beta' })], { issue: '7', q: 'beta' });
      const request = panelRequest();
      expect(request.request.params.get('entityId')).toBe('71');
      request.flush(discussion(7));
      await settle();
      expect(route.query).toEqual({ issue: '7', q: 'beta' });
      expect(all('issue-discussion')).toHaveLength(1);
    });

    it('goes to the page it is on', async () => {
      await load(Array.from({ length: 30 }, (_, i) => row(i + 1)), { issue: '28' });
      await answer(28);
      expect(route.query).toEqual({ issue: '28', page: '2' });
      expect(toggle(28).getAttribute('aria-expanded')).toBe('true');
    });

    it('says that an issue is no longer open', async () => {
      await load(ISSUES, { issue: '99' });
      expect(text('open-issues-notice')).toBe('That issue is no longer open.');
      expect(route.query).toEqual({});
      expect(shown()).toHaveLength(4);
    });
  });

  it('starts over for another project, and drops the last one\'s late answer', async () => {
    const params$ = new BehaviorSubject(convertToParamMap({ name: 'one' }));
    TestBed.configureTestingModule({
      imports: [OpenIssuesComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: params$, queryParamMap: new BehaviorSubject(convertToParamMap({})) } }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OpenIssuesComponent);
    comp = fixture.componentInstance;
    fixture.detectChanges();
    const late = http.expectOne('/api/projects/one/open-issues');
    http.expectOne('/api/projects/one/assistants').flush([]);
    params$.next(convertToParamMap({ name: 'two' }));
    http.expectOne('/api/projects/two/open-issues').flush([row(5)]);
    http.expectOne('/api/projects/two/assistants').flush([]);
    late.flush(ISSUES);
    await settle();
    expect(shown()).toEqual([5]);
    comp.table().onSelectionChange(comp.issues());
    params$.next(convertToParamMap({ name: 'three' }));
    await settle();
    expect(comp.selected()).toEqual([]);
    expect(shown()).toEqual([]);
    http.expectOne('/api/projects/three/open-issues').flush([]);
    http.expectOne('/api/projects/three/assistants').flush([]);
    await settle();
  });
});
