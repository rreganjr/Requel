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
import { ActivatedRoute, convertToParamMap, provideRouter, Params, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { ProjectSearchComponent } from './project-search';
import { ProjectSearchService } from '../../core/project-search.service';
import { AnnouncerService } from '../../core/announcer.service';
import { ProjectSearchPage, ProjectSearchResult } from '../../models/project-search';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

const GOAL: ProjectSearchResult = { entityType: 'Goal', id: 1, name: 'Speed up login', matchedField: 'name',
  snippet: 'Speed up login', matchStart: 9, matchLength: 5 };
const STORY: ProjectSearchResult = { entityType: 'Story', id: 2, name: 'Clerk signs in', matchedField: 'text',
  snippet: '…then the login form opens…', matchStart: 10, matchLength: 5 };
const ISSUE: ProjectSearchResult = { entityType: 'Issue', id: 3, name: 'Is login measured?', matchedField: 'text',
  snippet: 'Is login measured?', matchStart: 3, matchLength: 5, resolved: true,
  onEntityType: 'Goal', onEntityId: 1, onEntityName: 'Speed up login' };
const STAKEHOLDER: ProjectSearchResult = { entityType: 'Stakeholder', id: 4, name: 'Vendor', matchedField: 'text',
  snippet: 'Supplies the cafe', matchStart: -1, matchLength: 0 };

function page(results: ProjectSearchResult[], total = results.length,
    countsByType: Record<string, number> = countsOf(results), offset = 0): ProjectSearchPage {
  return { results, total, countsByType, offset, limit: 200 };
}

function countsOf(results: ProjectSearchResult[]): Record<string, number> {
  const counts: Record<string, number> = {};
  results.forEach(r => counts[r.entityType] = (counts[r.entityType] ?? 0) + 1);
  return counts;
}

describe('ProjectSearchComponent (#504)', () => {
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let search: ReturnType<typeof vi.fn>;
  let announce: ReturnType<typeof vi.fn>;

  async function open(queryParams: Params) {
    query$ = new BehaviorSubject(convertToParamMap(queryParams));
    TestBed.overrideProvider(ActivatedRoute, { useValue: {
      paramMap: new BehaviorSubject(convertToParamMap({ name: 'Acme' })).asObservable(),
      queryParamMap: query$.asObservable(),
    } });
    const fixture = TestBed.createComponent(ProjectSearchComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  beforeEach(() => {
    search = vi.fn();
    announce = vi.fn();
    TestBed.configureTestingModule({
      imports: [ProjectSearchComponent],
      providers: [
        provideRouter([]),
        { provide: ProjectSearchService, useValue: { search } },
        { provide: AnnouncerService, useValue: { announce } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  it('asks for 2 characters and does not search a shorter query', async () => {
    const fixture = await open({ q: 'a' });
    expect(search).not.toHaveBeenCalled();
    expect(all(fixture, 'search-prompt')).toHaveLength(1);
  });

  it('groups the results by type with every count, and announces the total', async () => {
    search.mockResolvedValue(page([GOAL, STORY, ISSUE]));
    const fixture = await open({ q: 'login' });

    expect(search).toHaveBeenCalledWith('Acme', 'login', { type: null, limit: 200 });
    const groups = all(fixture, 'search-group-Goal').concat(all(fixture, 'search-group-Story'),
      all(fixture, 'search-group-Issue'));
    expect(groups).toHaveLength(3);
    expect(all(fixture, 'search-summary')[0].textContent).toContain('3 matches in Acme');
    expect(all(fixture, 'search-filter-all')[0].textContent).toContain('3');
    expect(all(fixture, 'search-filter-Goal')[0].getAttribute('aria-current')).toBeNull();
    expect(all(fixture, 'search-filter-all')[0].getAttribute('aria-current')).toBe('page');
    expect(announce).toHaveBeenCalledWith('3 matches');
  });

  it('highlights the match and shows the snippet whole when it could not be placed', async () => {
    search.mockResolvedValue(page([STORY, STAKEHOLDER]));
    const fixture = await open({ q: 'login' });

    const snippets = all(fixture, 'search-result-snippet');
    expect(snippets[0].querySelector('mark')!.textContent).toBe('login');
    expect(snippets[1].querySelector('mark')).toBeNull();
    expect(snippets[1].textContent).toContain('Supplies the cafe');
  });

  it('shows each result\'s key, and marks it for a search by key (#542)', async () => {
    const byKey: ProjectSearchResult = { entityType: 'Goal', id: 1, name: 'Speed up login', matchedField: 'key',
      snippet: 'GO-7Q2K9M', matchStart: 0, matchLength: 9, entityKey: 'GO-7Q2K9M' };
    search.mockResolvedValue(page([byKey, { ...STORY, entityKey: 'ST-2M8RXQ' }]));
    const fixture = await open({ q: 'go-7q2k9m' });

    expect(all(fixture, 'search-result-key').map(k => k.textContent!.trim())).toEqual(['GO-7Q2K9M', 'ST-2M8RXQ']);
    expect(all(fixture, 'search-result-key')[0].querySelector('mark')!.textContent).toBe('GO-7Q2K9M');
    expect(all(fixture, 'search-result-snippet')).toHaveLength(1);
  });

  it('links each result to its page, an issue to the entity it is on', async () => {
    search.mockResolvedValue(page([GOAL, ISSUE, STAKEHOLDER]));
    const fixture = await open({ q: 'login' });

    const links = all(fixture, 'search-result-link').map(a => a.getAttribute('href'));
    // grouped in type order: Goal, Stakeholder, then Issue
    expect(links).toEqual(['/projects/Acme/goals/1', '/projects/Acme/stakeholders/4', '/projects/Acme/goals/1?tab=notes']);
    expect(all(fixture, 'search-issue-state')[0].textContent).toContain('Resolved');
    expect(fixture.componentInstance.routeFor({ ...ISSUE, onEntityType: 'Project', onEntityId: 9 }))
      .toEqual(['/projects', 'Acme']);
  });

  it('#625: links an issue on a use case to its Notes & issues tab, and the use case to its first one', async () => {
    search.mockResolvedValue(page([
      { ...GOAL, entityType: 'UseCase', id: 30 }, { ...ISSUE, onEntityType: 'UseCase', onEntityId: 30 }]));
    const fixture = await open({ q: 'login' });
    expect(all(fixture, 'search-result-link').map(a => a.getAttribute('href')))
      .toEqual(['/projects/Acme/use-cases/30', '/projects/Acme/use-cases/30?tab=notes']);
  });

  it('#648: links by key, an issue by the key of what it is on, and shows every type the server finds', async () => {
    const element: ProjectSearchResult = { ...GOAL, entityType: 'SolutionElement', id: 5, entityKey: 'SE-7Q2K9M' };
    const relationship: ProjectSearchResult = { ...GOAL, entityType: 'ModelRelationship', id: 6, entityKey: 'RL-7Q2K9M' };
    const report: ProjectSearchResult = { ...GOAL, entityType: 'ReportGenerator', id: 7, entityKey: 'RP-7Q2K9M' };
    search.mockResolvedValue(page([element, relationship, report, { ...ISSUE, onEntityKey: 'GO-7Q2K9M' }]));
    const fixture = await open({ q: 'login' });
    expect(all(fixture, 'search-result-link').map(a => a.getAttribute('href'))).toEqual([
      '/projects/Acme/model/elements/SE-7Q2K9M', '/projects/Acme/model/relationships/RL-7Q2K9M',
      '/projects/Acme/reports/RP-7Q2K9M', '/projects/Acme/goals/GO-7Q2K9M?tab=notes']);
  });

  it('filters to a type and keeps every type counted', async () => {
    search.mockImplementation((_name: string, _q: string, options: { type?: string }) =>
      Promise.resolve(options.type ? page([GOAL], 1, { Goal: 1 }) : page([GOAL, STORY])));
    const fixture = await open({ q: 'login', type: 'Goal' });

    expect(search).toHaveBeenCalledWith('Acme', 'login', { type: 'Goal', limit: 200 });
    expect(search).toHaveBeenCalledWith('Acme', 'login', { limit: 1 });
    expect(all(fixture, 'search-filter-Story')[0].textContent).toContain('1');
    expect(all(fixture, 'search-filter-Goal')[0].getAttribute('aria-current')).toBe('page');
    expect(all(fixture, 'search-result')).toHaveLength(1);
  });

  it('loads the next 200 after the ones shown', async () => {
    const first = Array.from({ length: 2 }, (_, i) => ({ ...GOAL, id: i + 1 }));
    search.mockResolvedValueOnce(page(first, 3, { Goal: 3 }));
    const fixture = await open({ q: 'login' });
    expect(all(fixture, 'search-summary')[0].textContent).toContain('Showing 2 of 3');

    search.mockResolvedValueOnce(page([{ ...GOAL, id: 3 }], 3, { Goal: 3 }, 2));
    all(fixture, 'search-load-more')[0].querySelector('button')!.click();
    await flush();
    fixture.detectChanges();

    expect(search).toHaveBeenLastCalledWith('Acme', 'login', { type: null, offset: 2, limit: 200 });
    expect(all(fixture, 'search-result')).toHaveLength(3);
    expect(all(fixture, 'search-load-more')).toHaveLength(0);
  });

  it('says so when nothing matches', async () => {
    search.mockResolvedValue(page([]));
    const fixture = await open({ q: 'zzz' });
    expect(all(fixture, 'search-empty')[0].textContent).toContain('No matches for');
    expect(all(fixture, 'search-type-filter')).toHaveLength(0);
  });

  it("shows the server's message for a refused search", async () => {
    search.mockRejectedValue(new HttpErrorResponse({ status: 400,
      error: { code: 'BAD_REQUEST', message: "Unknown entity type 'Position'." } }));
    const fixture = await open({ q: 'login', type: 'Position' });
    expect(all(fixture, 'search-error')[0].textContent).toContain("Unknown entity type 'Position'.");
  });

  it('searches again when the query changes', async () => {
    search.mockResolvedValue(page([GOAL]));
    const fixture = await open({ q: 'login' });
    query$.next(convertToParamMap({ q: 'speed' }));
    await flush();
    fixture.detectChanges();
    expect(search).toHaveBeenLastCalledWith('Acme', 'speed', { type: null, limit: 200 });
  });

  it('#632: marks the match in the name, and says what an issue is on', async () => {
    search.mockResolvedValue(page([GOAL, ISSUE]));
    const fixture = await open({ q: 'login' });
    const [goal, issue] = all(fixture, 'search-result');
    expect(goal.querySelector('a mark')!.textContent).toBe('login');
    expect(goal.querySelector('[data-testid="search-result-link"]')!.textContent!.trim()).toBe('Speed up login');
    expect(goal.querySelector('[data-testid="search-result-snippet"]')).toBeNull();
    expect(issue.querySelector('[data-testid="search-result-on"]')!.textContent!.trim()).toBe('Goal · Speed up login');
    expect(issue.querySelector('.result-open')!.textContent).toContain('Open goal');
    expect(fixture.componentInstance.openName({ ...ISSUE, onEntityType: 'Project' })).toBe('project');
    expect(fixture.componentInstance.typeName('UserStakeholder')).toBe('Stakeholder');
    expect(fixture.componentInstance.typeName(undefined)).toBe('Item');
  });

  it('#632: links back to the list it was opened from, with the list as it was', async () => {
    search.mockResolvedValue(page([GOAL]));
    const fixture = await open({ q: 'login', from: '/projects/Acme/goals?q=login&review=Draft&sort=-name' });
    const back = all(fixture, 'search-back')[0];
    expect(back.textContent!.trim()).toBe('Back to Goals');
    expect(back.getAttribute('href')).toBe('/projects/Acme/goals?q=login&review=Draft&sort=-name');
  });

  it.each([undefined, 'https://evil.example/projects/Acme/goals', '//evil.example/projects/Acme/goals',
    '/projects/Other/goals', '/projects/Acme/goals/1', '/users'])(
    '#632: has no link back for %s', async from => {
      search.mockResolvedValue(page([GOAL]));
      const fixture = await open({ q: 'login', from });
      expect(all(fixture, 'search-back')).toHaveLength(0);
    });

  it('#632: a type filter keeps the text and the way back', async () => {
    search.mockResolvedValue(page([GOAL, STORY]));
    const fixture = await open({ q: 'login', from: '/projects/Acme/goals' });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const createUrlTree = vi.spyOn(router, 'createUrlTree');
    all(fixture, 'search-filter-Goal')[0].click();
    expect(navigate).toHaveBeenCalled();
    expect(createUrlTree).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: { type: 'Goal' }, queryParamsHandling: 'merge' }));
  });

  it('#632: ignores answers to a search that is no longer the current one', async () => {
    let answerOld: (p: ProjectSearchPage) => void = () => undefined;
    search.mockImplementationOnce(() => new Promise(resolve => answerOld = resolve));
    const fixture = await open({ q: 'login' });
    search.mockResolvedValue(page([STORY]));
    query$.next(convertToParamMap({ q: 'opens' }));
    await flush();
    answerOld(page([GOAL, ISSUE]));
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.results()).toEqual([STORY]);
  });

  it('#632: more results of an older search are dropped, and Load more works again', async () => {
    search.mockResolvedValueOnce(page([GOAL], 3, { Goal: 3 }));
    const fixture = await open({ q: 'login' });
    let answerOld: (p: ProjectSearchPage) => void = () => undefined;
    search.mockImplementationOnce(() => new Promise(resolve => answerOld = resolve));
    void fixture.componentInstance.loadMore();
    search.mockResolvedValue(page([STORY], 2, { Story: 2 }));
    query$.next(convertToParamMap({ q: 'opens' }));
    await flush();
    expect(fixture.componentInstance.loadingMore()).toBe(false);
    answerOld(page([GOAL], 3, { Goal: 3 }, 1));
    await flush();
    expect(fixture.componentInstance.results()).toEqual([STORY]);
  });

  it('has no axe violations with results', async () => {
    search.mockResolvedValue(page([GOAL, STORY, ISSUE, STAKEHOLDER], 5, { Goal: 2, Story: 1, Issue: 1, Stakeholder: 1 }));
    const fixture = await open({ q: 'login' });
    await expectNoAxeViolations(el(fixture));
  });
});
