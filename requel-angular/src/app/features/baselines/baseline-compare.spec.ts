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
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BaselineCompareComponent } from './baseline-compare';
import { BaselineService } from '../../core/baseline.service';
import { BaselineDiffDto } from '../../models/baseline';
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
        provideNoopAnimations(),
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
    expect(issue.querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/stories/6');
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
    expect(el(fixture).textContent).toContain('Pick a baseline to compare');
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    await expectNoAxeViolations(el(fixture));
  });
});
