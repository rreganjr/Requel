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
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, NavigationStart, Router, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BaselineCompareComponent } from './baseline-compare';
import { BaselineListComponent } from './baseline-list';
import { BaselineService } from '../../core/baseline.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { BaselineDiffDto, BaselineDto } from '../../models/baseline';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const DIFF: BaselineDiffDto = {
  from: { id: 2, name: 'Signed off', createdAt: '2026-11-20T10:00:00Z' },
  to: null,
  entities: [
    { type: 'Goal', id: 1, name: 'Open a store', change: 'ADDED', nameDiff: [], textDiff: [],
      linksAdded: [], linksRemoved: [], reviewStatusFrom: null, reviewStatusTo: null },
    { type: 'Goal', id: 4, name: 'Fax line', change: 'REMOVED', nameDiff: [], textDiff: [],
      linksAdded: [], linksRemoved: [], reviewStatusFrom: null, reviewStatusTo: null },
    { type: 'Story', id: 6, name: 'Gift returns', change: 'CHANGED', nameDiff: [],
      textDiff: [{ op: 'EQUAL', text: 'Cut returns by' }, { op: 'REMOVED', text: 'ten' },
        { op: 'ADDED', text: 'twenty' }, { op: 'EQUAL', text: 'percent' }],
      linksAdded: [{ entityType: 'Goal', id: 1, name: 'Open a store' }],
      linksRemoved: [{ entityType: 'GoalRelation', id: 4, name: 'Supports Fax line' }],
      reviewStatusFrom: 'Draft', reviewStatusTo: 'Approved' },
  ],
  issues: [
    { id: 9, text: 'Ten percent of what?', change: 'RESOLVED', on: [{ entityType: 'Story', id: 6, name: 'Gift returns' }] },
  ],
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('BaselineCompareComponent (#500)', () => {
  let diff: ReturnType<typeof vi.fn>;
  let query: Record<string, string>;

  async function open() {
    TestBed.configureTestingModule({
      imports: [BaselineCompareComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: {
          paramMap: convertToParamMap({ name: 'proj1' }), queryParamMap: convertToParamMap(query) } } },
        { provide: BaselineService, useValue: { diff } },
      ],
    });
    const fixture = TestBed.createComponent(BaselineCompareComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  beforeEach(() => {
    diff = vi.fn().mockResolvedValue(DIFF);
    query = { from: '2', to: 'now' };
  });

  it('asks for the diff from the query params', async () => {
    await open();
    expect(diff).toHaveBeenCalledWith('proj1', 2, 'now');
  });

  it('passes a baseline id as to', async () => {
    query = { from: '2', to: '5' };
    await open();
    expect(diff).toHaveBeenCalledWith('proj1', 2, 5);
  });

  it('groups the changes by type, linking all but the removed ones', async () => {
    const fixture = await open();
    expect(all(fixture, 'compare-group-Goal')).toHaveLength(1);
    expect(all(fixture, 'compare-group-Story')).toHaveLength(1);
    const changes = all(fixture, 'compare-change');
    expect(changes.map(c => c.getAttribute('data-change'))).toEqual(['ADDED', 'REMOVED', 'CHANGED']);
    expect(changes[0].querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/goals/1');
    expect(changes[1].querySelector('[data-testid="compare-entity-link"]')).toBeNull();
    expect(el(fixture).querySelector('[data-testid="compare-sides"]')!.textContent).toContain('Signed off');
    expect(el(fixture).querySelector('[data-testid="compare-sides"]')!.textContent).toContain('now');
  });

  it('shows the words removed and added, the links and the review change', async () => {
    const fixture = await open();
    const story = all(fixture, 'compare-change')[2];
    expect(story.querySelector('del')!.textContent).toContain('ten');
    expect(story.querySelector('ins')!.textContent).toContain('twenty');
    expect(story.textContent).toContain('Linked: Goal Open a store');
    expect(story.textContent).toContain('Unlinked: Goal relation Supports Fax line');
    expect(story.querySelector('[data-testid="compare-review"]')!.textContent).toContain('Draft → Approved');
  });

  it('lists the issue changes with what they are on', async () => {
    const fixture = await open();
    const issue = all(fixture, 'compare-issue')[0];
    expect(issue.getAttribute('data-change')).toBe('RESOLVED');
    expect(issue.textContent).toContain('Ten percent of what?');
    expect(issue.querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/stories/6?tab=notes');
  });

  it('says when nothing changed', async () => {
    diff.mockResolvedValue({ ...DIFF, entities: [], issues: [] });
    const fixture = await open();
    expect(all(fixture, 'compare-no-changes')).toHaveLength(1);
  });

  it('asks for a baseline when from is missing', async () => {
    query = {};
    const fixture = await open();
    expect(diff).not.toHaveBeenCalled();
    expect(el(fixture).textContent).toContain('Choose a baseline to compare');
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    await expectNoAxeViolations(el(fixture));
  });
});

/** #635: the history and the comparison together, with their real addresses. */
describe('Going to a comparison and back (#635)', () => {
  const HISTORY = '/projects/Harbor%20Transit/baselines';
  const baseline = (id: number, name: string | null): BaselineDto => ({ id, name, trigger: name ? 'MANUAL' : 'DAILY',
    createdBy: null, createdAt: `2026-12-0${id}T10:00:00Z`, contentFingerprint: null, sizeBytes: 1 });
  let harness: RouterTestingHarness;
  let router: Router;
  let list: ReturnType<typeof vi.fn>;
  let diff: ReturnType<typeof vi.fn>;

  const el = () => harness.routeNativeElement as HTMLElement;
  const find = (testid: string) => el().querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  async function settle() {
    for (let i = 0; i < 4; i++) {
      await flush();
      harness.detectChanges();
    }
  }

  async function click(element: Element) {
    (element as HTMLElement).click();
    await settle();
  }

  beforeEach(async () => {
    list = vi.fn().mockResolvedValue([baseline(3, 'Pilot'), baseline(2, null), baseline(1, 'Review')]);
    diff = vi.fn().mockResolvedValue(DIFF);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projects/:name/baselines', component: BaselineListComponent },
          { path: 'projects/:name/baselines/compare', component: BaselineCompareComponent },
        ]),
        { provide: BaselineService, useValue: { list, diff } },
        { provide: PermissionService, useValue: { canEdit: () => false, canCreateProjects: false, loadForProject: async () => undefined } },
        { provide: ProjectService, useValue: { getProject: async () => ({ canDelete: false }) } },
      ],
    });
    router = TestBed.inject(Router);
    // The test router doesn't touch the browser's history entry, which holds the state a link carries.
    router.events.subscribe(e => {
      if (e instanceof NavigationStart) history.replaceState(router.currentNavigation()?.extras.state ?? null, '');
    });
    harness = await RouterTestingHarness.create();
    document.body.appendChild(harness.fixture.nativeElement);
  });

  afterEach(() => history.replaceState(null, ''));

  it('compares one with the project now, and comes back to the same history and row', async () => {
    await harness.navigateByUrl(`${HISTORY}?q=pilot&show=named`);
    await settle();
    await click(find('baseline-compare-current')!);
    expect(router.url).toBe(`${HISTORY}/compare?from=3&to=now`);
    expect(diff).toHaveBeenCalledWith('Harbor Transit', 3, 'now');
    await click(find('compare-back')!);
    expect(router.url).toBe(`${HISTORY}?q=pilot&show=named`);
    expect(document.activeElement).toBe(find('baseline-compare-current'));
  });

  it('compares two in the order chosen, and comes back to the choices', async () => {
    await harness.navigateByUrl(`${HISTORY}?compare=two&from=3&to=1`);
    await settle();
    await click(find('baseline-compare-submit')!.querySelector('button')!);
    expect(router.url).toBe(`${HISTORY}/compare?from=3&to=1`);
    expect(diff).toHaveBeenCalledWith('Harbor Transit', 3, 1);
    await click(find('compare-back')!);
    expect(router.url).toBe(`${HISTORY}?compare=two&from=3&to=1`);
    expect(find('baseline-compare-from')!.textContent).toContain('Pilot');
    expect(find('baseline-compare-to')!.textContent).toContain('Review');
  });

  it('offers another choice when one of the two has gone, also from a direct link', async () => {
    diff.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    await harness.navigateByUrl(`${HISTORY}/compare?from=9&to=1`);
    await settle();
    expect(find('compare-gone')!.textContent).toContain("A baseline isn't in the history any more");
    expect(find('compare-gone')!.closest('[role="status"]')).not.toBeNull();
    expect(find('compare-error')).toBeNull();
    await expectNoAxeViolations(el());
    await click(find('compare-choose')!);
    expect(router.url).toBe(`${HISTORY}?compare=two&to=1`);
    expect(find('baseline-compare-note')!.textContent).toContain('The From baseline');
    expect(find('baseline-compare-to')!.textContent).toContain('Review');
  });

  it('goes back to the plain history when the one compared with now has gone', async () => {
    diff.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    await harness.navigateByUrl(`${HISTORY}/compare?from=9&to=now`);
    await settle();
    await click(find('compare-choose')!);
    expect(router.url).toBe(HISTORY);
  });

  it('keeps the retry for any other failure', async () => {
    diff.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    await harness.navigateByUrl(`${HISTORY}/compare?from=3&to=1`);
    await settle();
    expect(find('compare-gone')).toBeNull();
    expect(find('compare-error')!.textContent).toContain('Failed to compare the baselines.');
  });
});
