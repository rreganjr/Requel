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
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppDataTableComponent, DataTableColumn } from './app-data-table';
import { listState } from './list-state';
import { openedFromList, returnToList } from './list-return';
import { ListPageComponent } from './list-page';
import { ReviewFilterComponent } from './review-filter';
import { expectNoAxeViolations } from './testing/a11y';

interface Row { id: number; name: string; text: string | null; size: number | null }

const ROWS: Row[] = [
  { id: 1, name: 'Réservation', text: 'Book\n a  seat.', size: 10 },
  { id: 2, name: 'Fare cap', text: 'x'.repeat(300), size: 9 },
  { id: 3, name: 'Gate 10', text: null, size: null },
  { id: 4, name: 'Gate 9', text: 'The second gate.', size: 2 },
];

/** A project list as the list pages build one, with the review filter beside the box. */
@Component({
  standalone: true,
  imports: [ListPageComponent, AppDataTableComponent, ReviewFilterComponent],
  template: `
    <app-list-page title="Goals" layout="open" [showSearch]="false">
      <app-data-table [list]="list" [noun]="['goal', 'goals']" [value]="rows" [totalRows]="total" [columns]="columns"
                      [rows]="2" [loading]="loading" [loadError]="error" [rowActions]="[]" testid="goals"
                      [globalFilterFields]="['name', 'text']" (retry)="retried = retried + 1"
                      (rowClick)="list.open(['/projects', 'Harbor Transit', 'goals', $event.id], $event.id)"
                      emptyTitle="No goals yet">
        <app-review-filter toolbarActions />
      </app-data-table>
    </app-list-page>
  `,
})
class GoalsPage {
  static rows: Row[] = ROWS;
  static total: number | null = null;
  static error: string | null = null;
  readonly list = listState('goals', { sort: 'name', filters: ['review', 'tag'] });
  rows = GoalsPage.rows;
  total = GoalsPage.total;
  error = GoalsPage.error;
  loading = false;
  retried = 0;
  columns: DataTableColumn<Row>[] = [
    { field: 'name', header: 'Goal', sortable: true, icon: 'pi pi-flag', description: r => r.text,
      link: r => ['/projects', 'Harbor Transit', 'goals', r.id] },
    { field: 'size', header: 'Size', sortable: true },
    { field: 'text', header: 'Text' },
  ];
}

@Component({ standalone: true, template: 'item' })
class ItemPage {}

describe('A project list (#632)', () => {
  const GOALS = '/projects/Harbor%20Transit/goals';
  let harness: RouterTestingHarness;
  let router: Router;

  const el = () => harness.routeNativeElement as HTMLElement;
  const find = <T extends HTMLElement>(testid: string) => el().querySelector<T>(`[data-testid="${testid}"]`);
  const names = () => Array.from(el().querySelectorAll('.rq-item-link')).map(a => a.textContent!.trim());
  const count = () => find('goals-count')?.textContent;
  const button = (testid: string) => find(testid)!.querySelector('button') ?? find(testid)!;

  async function settle() {
    for (let i = 0; i < 3; i++) {
      await new Promise(r => setTimeout(r, 0));
      harness.detectChanges();
    }
  }
  async function open(url: string): Promise<GoalsPage> {
    const page = await harness.navigateByUrl(url, GoalsPage);
    await settle();
    return page;
  }
  async function type(text: string) {
    const box = find<HTMLInputElement>('data-table-search')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  beforeEach(async () => {
    GoalsPage.rows = ROWS;
    GoalsPage.total = null;
    GoalsPage.error = null;
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([
      { path: 'projects/:name/goals', component: GoalsPage },
      { path: 'projects/:name/goals/:id', component: ItemPage },
      { path: 'projects/:name/search', component: ItemPage },
    ])] });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  it('shows the first page by name, numbers in order, with a count of every row', async () => {
    await open(GOALS);
    expect(names()).toEqual(['Fare cap', 'Gate 9']);
    expect(count()).toBe('4 goals');
    expect(find<HTMLInputElement>('data-table-search')!.placeholder).toBe('Filter goals');
    expect(el().querySelector('[data-testid="data-table-row-actions"] button')!.getAttribute('aria-label'))
      .toBe('Row actions for Fare cap');
  });

  it('puts a short description under the name', async () => {
    await open(`${GOALS}?q=gate`);
    expect(Array.from(el().querySelectorAll('.dt-item-description')).map(p => p.textContent)).toEqual(['The second gate.']);
    await open(GOALS);
    expect(el().querySelector('.dt-item-description')!.textContent).toBe('x'.repeat(200) + '…');
  });

  it('shows what the URL says: text, sort and page', async () => {
    await open(`${GOALS}?q=e&sort=-size&page=2`);
    // By size, largest first; the row without one is last.
    expect(names()).toEqual(['Gate 9', 'Gate 10']);
    expect(find<HTMLInputElement>('data-table-search')!.value).toBe('e');
    await open(GOALS);
    expect(find<HTMLInputElement>('data-table-search')!.value).toBe('');
  });

  it('filters without regard to case or accents, and puts the text in the URL as typed', async () => {
    await open(`${GOALS}?page=2&review=Draft`);
    await type('RESERV');
    expect(names()).toEqual(['Réservation']);
    expect(count()).toBe('1 of 4 goals');
    await settle();
    expect(router.url).toBe(`${GOALS}?review=Draft&q=RESERV`);
    button('list-filter-clear').click();
    await settle();
    expect(router.url).toBe(`${GOALS}?review=Draft`);
    expect(document.activeElement).toBe(find('data-table-search'));
  });

  it('keeps every letter typed while the URL catches up, and the filter chosen meanwhile', async () => {
    const page = await open(GOALS);
    await type('g');
    await type('ga');
    page.list.set({ review: 'Draft' });
    await type('gat');
    expect(find<HTMLInputElement>('data-table-search')!.value).toBe('gat');
    await settle();
    expect(router.parseUrl(router.url).queryParams).toEqual({ q: 'gat', review: 'Draft' });
    expect(find<HTMLInputElement>('data-table-search')!.value).toBe('gat');
  });

  it('sorts from the header, back on the first page, leaving the default sort out of the URL', async () => {
    await open(`${GOALS}?page=2`);
    const header = () => el().querySelectorAll<HTMLElement>('th.p-datatable-sortable-column');
    header()[1].click();
    await settle();
    expect(router.url).toBe(`${GOALS}?sort=size`);
    expect(names()).toEqual(['Gate 10', 'Gate 9']);
    header()[1].click();
    await settle();
    expect(router.url).toBe(`${GOALS}?sort=-size`);
    header()[0].click();
    await settle();
    expect(router.url).toBe(GOALS);
  });

  it('falls back to its own sort and the last page for values it does not know', async () => {
    await open(`${GOALS}?sort=text&page=99`);
    expect(names()).toEqual(['Gate 10', 'Réservation']);
    await open(`${GOALS}?page=-3`);
    expect(names()).toEqual(['Fare cap', 'Gate 9']);
  });

  it('keeps the page in the URL', async () => {
    await open(GOALS);
    el().querySelector<HTMLElement>('.p-paginator-next')!.click();
    await settle();
    expect(router.url).toBe(`${GOALS}?page=2`);
    expect(names()).toEqual(['Gate 10', 'Réservation']);
  });

  it('offers the project search when no row matches, with the text and the way back', async () => {
    await open(`${GOALS}?q=offline&review=Draft`);
    const panel = find('goals-no-match')!;
    expect(panel.textContent).toContain('No goals match “offline”');
    expect(panel.textContent).toContain('Search all of Harbor Transit for this term, or clear the text and keep the other filters.');
    const link = router.parseUrl(find('list-search-project')!.getAttribute('href')!);
    expect(link.root.children['primary'].segments.map(s => s.path)).toEqual(['projects', 'Harbor Transit', 'search']);
    expect(link.queryParams).toEqual({ q: 'offline', from: `${GOALS}?q=offline&review=Draft` });
    await expectNoAxeViolations(el());

    button('list-clear-filter').click();
    await settle();
    expect(router.url).toBe(`${GOALS}?review=Draft`);
  });

  it('does not offer the project search for one character', async () => {
    await open(`${GOALS}?q=%23`);
    expect(find('goals-no-match')!.textContent).toContain('Clear the filter to see the goal list. Project search needs at least 2 characters.');
    expect(find('list-search-project')).toBeNull();
  });

  it('clears the other filters when they alone match nothing', async () => {
    GoalsPage.rows = [];
    GoalsPage.total = 4;
    await open(`${GOALS}?review=Draft&tag=3&view=table`);
    expect(find('goals-no-match')!.textContent).toContain('No goals match these filters');
    button('list-clear-filters').click();
    await settle();
    expect(router.url).toBe(`${GOALS}?view=table`);
  });

  it('tells an empty list and a failed load apart from no match', async () => {
    GoalsPage.rows = [];
    await open(`${GOALS}?q=offline`);
    expect(find('goals-empty')!.textContent).toContain('No goals yet');
    expect(find('goals-no-match')).toBeNull();

    await router.navigateByUrl('/projects/Harbor%20Transit/goals/1');
    GoalsPage.error = 'Failed to load goals.';
    const page = await open(GOALS);
    expect(find('goals-error')!.textContent).toContain('Failed to load goals.');
    expect(find('goals-empty')).toBeNull();
    button('error-state-retry').click();
    expect(page.retried).toBe(1);
  });

  it('an item opened from the list returns to it as it was, with the focus on the item', async () => {
    await open(`${GOALS}?q=gate&sort=-name`);
    el().querySelector<HTMLElement>('tbody tr:nth-child(2)')!.click(); // Gate 9
    await settle();
    expect(router.url).toBe(`${GOALS}/4`);
    const state = router.lastSuccessfulNavigation()!.extras.state!;
    expect(state).toEqual({ listUrl: `${GOALS}?q=gate&sort=-name` });

    vi.spyOn(history, 'state', 'get').mockReturnValue(state);
    expect(openedFromList(router, 'Harbor Transit', 'stories')).toBeNull();
    expect(openedFromList(router, 'Other', 'goals')).toBeNull();
    returnToList(router, 'Harbor Transit', 'goals');
    vi.restoreAllMocks();
    await settle();
    expect(router.url).toBe(`${GOALS}?q=gate&sort=-name`);
    expect(document.activeElement!.textContent!.trim()).toBe('Gate 9');
  });

  it('returned to without an item, the filter box has the focus; a fresh visit leaves it alone', async () => {
    await open(GOALS);
    expect(document.activeElement).not.toBe(find('data-table-search'));
    await router.navigateByUrl(`${GOALS}/1`);
    await router.navigateByUrl(GOALS, { state: { returning: true } });
    await settle();
    expect(document.activeElement).toBe(find('data-table-search'));
  });

  it('an item not opened from a list goes to the plain list', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    returnToList(router, 'Harbor Transit', 'goals');
    expect(navigate).toHaveBeenCalledWith(['/projects', 'Harbor Transit', 'goals']);
  });

  it('has no axe violations', async () => {
    await open(GOALS);
    await expectNoAxeViolations(el());
  });
});

/** A list with its rows under headings, in an order that can't be changed (#635). */
@Component({
  standalone: true,
  imports: [AppDataTableComponent],
  template: `
    <app-data-table [list]="list" [noun]="['goal', 'goals']" [value]="rows" [columns]="columns" [rows]="2" testid="goals"
                    [rowGroup]="group" [rowClass]="rowClass" [defaultActions]="false" rowTestid="goal-row">
      <p filterPanel data-testid="panel">Panel</p>
      <p tableNote data-testid="note">Note</p>
    </app-data-table>
  `,
})
class GroupedPage {
  readonly list = listState('goals');
  readonly rows: Row[] = [{ id: 1, name: 'A1', text: null, size: 1 }, { id: 2, name: 'A2', text: null, size: 2 },
    { id: 3, name: 'A3', text: null, size: 3 }, { id: 4, name: 'B1', text: null, size: 4 }];
  readonly group = (r: Row) => `Group ${r.name[0]}`;
  readonly rowClass = (r: Row) => r.id === 2 ? 'chosen' : '';
  readonly columns: DataTableColumn<Row>[] = [
    { field: 'name', header: 'Goal', ordered: 'ascending' },
    { field: 'size', header: 'Size', headerHidden: true },
  ];
}

describe('A project list under headings (#635)', () => {
  let harness: RouterTestingHarness;
  const el = () => harness.routeNativeElement as HTMLElement;
  const lines = () => Array.from(el().querySelectorAll('tbody tr')).map(r => r.textContent!.replace(/\s+/g, ' ').trim());

  async function open(url: string) {
    await harness.navigateByUrl(url, GroupedPage);
    await new Promise(r => setTimeout(r, 0));
    harness.detectChanges();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([{ path: 'projects/:name/goals', component: GroupedPage }])],
    });
    harness = await RouterTestingHarness.create();
  });

  it('shows a heading above the first row of each group, and at the top of every page', async () => {
    await open('/projects/Harbor%20Transit/goals');
    expect(lines()).toEqual(['Group A', 'A1 1', 'A2 2']);
    await open('/projects/Harbor%20Transit/goals?page=2');
    expect(lines()).toEqual(['Group A', 'A3 3', 'Group B', 'B1 4']);
    const heading = el().querySelector('[data-testid="goals-group"] td')!;
    expect(heading.getAttribute('colspan')).toBe('2');
    expect(heading.querySelector('h2')!.textContent).toBe('Group A');
  });

  it('marks rows, says how a fixed column is ordered, and fills the slots around the rows', async () => {
    await open('/projects/Harbor%20Transit/goals');
    expect(Array.from(el().querySelectorAll('[data-testid="goal-row"]')).map(r => r.classList.contains('chosen'))).toEqual([false, true]);
    const [goal, size] = Array.from(el().querySelectorAll('th'));
    expect(goal.getAttribute('aria-sort')).toBe('ascending');
    expect(goal.querySelector('.pi-arrow-up')).not.toBeNull();
    expect(size.hasAttribute('aria-sort')).toBe(false);
    expect(size.querySelector('.rq-visually-hidden')!.textContent).toBe('Size');
    const order = Array.from(el().querySelectorAll('[data-testid="data-table-search"], [data-testid="panel"], table, [data-testid="note"]'));
    expect(order.map(e => (e as HTMLElement).dataset['testid'] ?? 'table')).toEqual(['data-table-search', 'panel', 'table', 'note']);
    await expectNoAxeViolations(el());
  });
});
