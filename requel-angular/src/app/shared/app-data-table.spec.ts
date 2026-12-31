import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Menu } from '@openng/optimus-ui/menu';
import { provideRouter, Router } from '@angular/router';
import { AppDataTableComponent, DataTableColumn, RowAction } from './app-data-table';

interface Row {
  id: number;
  name: string;
  createdBy: string;
  nested?: { label: string };
}

const ROWS: Row[] = [
  { id: 1, name: 'Alpha', createdBy: 'alice', nested: { label: 'A-label' } },
  { id: 2, name: 'Beta', createdBy: 'bob', nested: { label: 'B-label' } }
];

const COLUMNS: DataTableColumn<Row>[] = [
  { field: 'name', header: 'Name', sortable: true },
  { field: 'createdBy', header: 'Created By' },
  { field: 'nested.label', header: 'Label' }
];

/** A Menu stub whose toggle we can assert without opening the real popup. */
const menuStub = () => ({ toggle: vi.fn() }) as unknown as Menu;

describe('AppDataTableComponent (issue #157)', () => {
  function make() {
    TestBed.configureTestingModule({
      imports: [AppDataTableComponent],
    });
    const fixture = TestBed.createComponent(AppDataTableComponent<Row>);
    const comp = fixture.componentInstance;
    comp.value = ROWS;
    comp.columns = COLUMNS;
    return { fixture, comp };
  }

  it('names the selection checkboxes, limits select-all to the page, and clears (#507)', () => {
    const { fixture, comp } = make();
    comp.selectable = true;
    comp.selectionPageOnly = true;
    comp.selectAllLabel = 'Select every row here';
    comp.rowSelectLabel = (row: Row) => `Select ${row.name}`;
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('th.dt-select-col input') as HTMLInputElement;
    expect(header.getAttribute('aria-label')).toBe('Select every row here');
    const first = fixture.nativeElement.querySelector('td.dt-select-col input') as HTMLInputElement;
    expect(first.getAttribute('aria-label')).toBe(`Select ${ROWS[0].name}`);

    const seen: Row[][] = [];
    comp.selectionChange.subscribe((rows: Row[]) => seen.push(rows));
    comp.onSelectionChange([ROWS[0]]);
    comp.clearSelection();
    expect(comp.selection).toEqual([]);
    expect(seen).toEqual([[ROWS[0]], []]);
  });

  it('marks the link of the row the page has selected, and none without one (#621)', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const { fixture, comp } = make();
    comp.columns = COLUMNS.map((c, i) => i ? c : { ...c, icon: 'pi pi-flag', link: () => ['/x'] });
    fixture.detectChanges();
    const current = () => fixture.nativeElement.querySelectorAll('[aria-current="true"]') as NodeListOf<HTMLElement>;
    expect(current()).toHaveLength(0);
    fixture.componentRef.setInput('currentRow', ROWS[1].id);
    fixture.detectChanges();
    expect(current()).toHaveLength(1);
    expect(current()[0].tagName).toBe('A');
    expect(current()[0].closest('tr')!.textContent).toContain(ROWS[1].name);
  });

  it('renders a header per column and default text cells (incl. dotted paths)', () => {
    const { fixture } = make();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const headers = Array.from(el.querySelectorAll('thead th')).map(h => h.textContent?.trim());
    expect(headers).toContain('Name');
    expect(headers).toContain('Created By');
    expect(headers).toContain('Label');

    const firstRowCells = Array.from(el.querySelectorAll('tbody tr')[0].querySelectorAll('td'))
      .map(td => td.textContent?.trim());
    expect(firstRowCells).toContain('Alpha');
    expect(firstRowCells).toContain('alice');
    expect(firstRowCells).toContain('A-label');
  });

  it('names the actions column for screen readers (#519: axe empty-table-header)', () => {
    const { fixture } = make();
    fixture.detectChanges();
    const actions = fixture.nativeElement.querySelector('thead th.dt-actions-col');
    expect(actions.textContent.trim()).toBe('Actions');
    expect(actions.querySelector('.rq-visually-hidden')).not.toBeNull();
  });

  it('hides the paginator while every row fits on one page (#519)', () => {
    const { fixture, comp } = make();
    comp.rows = 20;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.p-paginator')).toBeNull();
  });

  it('shows the paginator once there is more than one page', () => {
    const { fixture, comp } = make();
    comp.rows = 1;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.p-paginator')).not.toBeNull();
  });

  it('marks a sortable column with a sort icon', () => {
    const { fixture } = make();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('p-sorticon')).not.toBeNull();
  });

  it('emits rowClick when a row is clicked', () => {
    const { fixture, comp } = make();
    const seen: Row[] = [];
    comp.rowClick.subscribe((r: Row) => seen.push(r));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('tbody tr.dt-row').dispatchEvent(new MouseEvent('click'));
    expect(seen).toEqual([ROWS[0]]);
  });

  it('filters via the global filter when searching', () => {
    const { fixture, comp } = make();
    fixture.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dt = (comp as any).dt;
    const spy = vi.spyOn(dt, 'filterGlobal');
    comp.onSearch('beta');
    expect(spy).toHaveBeenCalledWith('beta', 'contains');
  });

  it('shows a seeded search text and emits every change (#505)', () => {
    const { fixture, comp } = make();
    comp.searchText = 'beta';
    const seen: string[] = [];
    comp.searchChange.subscribe((v: string) => seen.push(v));
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('[data-testid="data-table-search"]') as HTMLInputElement;
    return fixture.whenStable().then(() => {
      expect(input.value).toBe('beta');
      comp.onSearch('gam');
      expect(seen).toEqual(['gam']);
    });
  });

  it('renders an empty state when there are no rows', () => {
    const { fixture, comp } = make();
    comp.value = [];
    comp.emptyTitle = 'Nothing yet';
    fixture.detectChanges();

    const empty = fixture.nativeElement.querySelector('[data-testid="data-table-empty"]');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain('Nothing yet');
  });

  describe('selection column', () => {
    it('renders checkbox controls and emits selectionChange', () => {
      const { fixture, comp } = make();
      comp.selectable = true;
      const emitted: Row[][] = [];
      comp.selectionChange.subscribe((s: Row[]) => emitted.push(s));
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('p-tableheadercheckbox')).not.toBeNull();
      expect(fixture.nativeElement.querySelectorAll('p-tablecheckbox').length).toBe(ROWS.length);

      comp.onSelectionChange([ROWS[1]]);
      expect(emitted).toEqual([[ROWS[1]]]);
    });

    it('has no selection column by default', () => {
      const { fixture } = make();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('p-tableheadercheckbox')).toBeNull();
    });
  });

  it('omits the actions column when defaultActions is false and no override is given', () => {
    const { fixture, comp } = make();
    comp.defaultActions = false;
    fixture.detectChanges();
    expect(comp.hasRowActions).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="data-table-row-actions"]')).toBeNull();
  });

  it('does not emit rowClick or mark rows clickable when rowClickable is false', () => {
    const { fixture, comp } = make();
    comp.rowClickable = false;
    const seen: Row[] = [];
    comp.rowClick.subscribe((r: Row) => seen.push(r));
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('tbody tr.dt-row');
    expect(row.classList.contains('dt-row--clickable')).toBe(false);
    row.dispatchEvent(new MouseEvent('click'));
    expect(seen).toEqual([]);
  });

  describe('row-action menu', () => {
    it('gives the ⋯ trigger an accessible name (#136/#137)', () => {
      const { fixture } = make();
      fixture.detectChanges();
      // #519: on the <button> itself. An aria-label on the p-button host named nothing the
      // screen reader lands on, so every row's trigger was an unnamed button.
      const trigger = fixture.nativeElement.querySelector('[data-testid="data-table-row-actions"] button');
      expect(trigger.getAttribute('aria-label')).toBe('Row actions');
    });

    it('builds the default Open/Edit/Delete menu and wires the outputs', () => {
      const { comp } = make();
      const opened: Row[] = [];
      const edited: Row[] = [];
      const deleted: Row[] = [];
      comp.open.subscribe((r: Row) => opened.push(r));
      comp.edit.subscribe((r: Row) => edited.push(r));
      comp.delete.subscribe((r: Row) => deleted.push(r));

      const menu = menuStub();
      comp.openRowMenu(ROWS[0], new MouseEvent('click'), menu);
      expect(menu.toggle).toHaveBeenCalled();
      expect(comp.menuModel.map(m => m.label)).toEqual(['Open', 'Edit', 'Delete']);

      comp.menuModel.forEach(m => m.command?.({} as never));
      expect(opened).toEqual([ROWS[0]]);
      expect(edited).toEqual([ROWS[0]]);
      expect(deleted).toEqual([ROWS[0]]);
    });

    it('gates Edit and Delete by canEdit/canDelete', () => {
      const { comp } = make();
      comp.canEdit = false;
      comp.canDelete = false;
      comp.openRowMenu(ROWS[0], new MouseEvent('click'), menuStub());
      expect(comp.menuModel.map(m => m.label)).toEqual(['Open']);
    });

    it('replaces the default menu with the [rowActions] input (respecting visible)', () => {
      const { comp } = make();
      const archived: Row[] = [];
      const actions: RowAction<Row>[] = [
        { label: 'Archive', command: r => archived.push(r) },
        { label: 'Restore', command: () => {}, visible: r => r.id === 99 }
      ];
      comp.rowActions = actions;
      comp.openRowMenu(ROWS[0], new MouseEvent('click'), menuStub());

      expect(comp.menuModel.map(m => m.label)).toEqual(['Archive']);
      comp.menuModel[0].command?.({} as never);
      expect(archived).toEqual([ROWS[0]]);
    });
  });
});

/** Host exercising the custom cell + full row-action template overrides. */
@Component({
  standalone: true,
  imports: [AppDataTableComponent],
  template: `
    <app-data-table [value]="rows" [columns]="columns">
      <ng-template #rowActions let-row>
        <button type="button" data-testid="custom-action">Do {{ row.name }}</button>
      </ng-template>
    </app-data-table>
  `
})
class OverrideHostComponent {
  rows: Row[] = ROWS;
  columns: DataTableColumn<Row>[] = [{ field: 'name', header: 'Name' }];
}

describe('AppDataTableComponent template overrides', () => {
  it('replaces the ⋯ menu with a projected <ng-template #rowActions>', () => {
    TestBed.configureTestingModule({
      imports: [OverrideHostComponent],
    });
    const fixture = TestBed.createComponent(OverrideHostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-testid="data-table-row-actions"]')).toBeNull();
    const custom = el.querySelectorAll('[data-testid="custom-action"]');
    expect(custom.length).toBe(ROWS.length);
    expect(custom[0].textContent?.trim()).toBe('Do Alpha');
  });
});

/** #622: rows that open in place, two of them with one key. */
@Component({
  standalone: true,
  imports: [AppDataTableComponent],
  template: `
    <app-data-table [value]="rows" [columns]="columns" [selectable]="true" [expandedRow]="open()" testid="t"
                    (selectionChange)="selected.set($event)">
      <ng-template #rowExpansion let-row><span data-testid="more">More on {{ row.name }}</span></ng-template>
    </app-data-table>`,
})
class ExpandingHostComponent {
  rows = [ROWS[0], { ...ROWS[0], name: 'Alpha again' }, ROWS[1]];
  columns = COLUMNS;
  open = signal<Row | null>(null);
  selected = signal<Row[]>([]);
}

describe('AppDataTableComponent rows that open in place (#622)', () => {
  function make() {
    TestBed.configureTestingModule({ imports: [ExpandingHostComponent] });
    const fixture = TestBed.createComponent(ExpandingHostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const show = (row: Row | null) => {
      fixture.componentInstance.open.set(row);
      fixture.detectChanges();
    };
    return { host: fixture.componentInstance, el, show };
  }

  it('shows the open row\'s content in a row under it, across every column', () => {
    const { host, el, show } = make();
    expect(el.querySelector('.dt-expansion')).toBeNull();
    show(host.rows[2]);
    const expansion = el.querySelector('.dt-expansion')!;
    expect(expansion.previousElementSibling!.textContent).toContain(host.rows[2].name);
    expect(expansion.textContent).toContain('More on ' + host.rows[2].name);
    expect(expansion.querySelector('td')!.getAttribute('colspan')).toBe(String(el.querySelectorAll('th').length));
    show(null);
    expect(el.querySelector('.dt-expansion')).toBeNull();
  });

  it('opens one row, even when another has its key', () => {
    const { host, el, show } = make();
    show(host.rows[1]);
    expect(Array.from(el.querySelectorAll('[data-testid="more"]')).map(m => m.textContent)).toEqual(['More on Alpha again']);
    expect(el.querySelectorAll('.dt-row--expanded')).toHaveLength(1);
  });

  it('keeps the ticked rows as they are', () => {
    const { host, el, show } = make();
    el.querySelectorAll<HTMLInputElement>('.dt-row input[type="checkbox"]')[2].click();
    show(host.rows[0]);
    expect(host.selected()).toEqual([host.rows[2]]);
    show(null);
    expect(host.selected()).toEqual([host.rows[2]]);
  });

  it('leaves a table without the template as it was, whatever row it is given', () => {
    TestBed.configureTestingModule({ imports: [AppDataTableComponent] });
    const fixture = TestBed.createComponent(AppDataTableComponent<Row>);
    fixture.componentRef.setInput('value', ROWS);
    fixture.componentRef.setInput('columns', COLUMNS);
    fixture.componentRef.setInput('selectable', true);
    fixture.detectChanges();
    const rows = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    const before = rows().map(r => r.outerHTML);
    fixture.componentRef.setInput('expandedRow', ROWS[0]);
    fixture.detectChanges();
    expect(rows().map(r => r.outerHTML)).toEqual(before);
    expect(rows()[0].className.trim()).toBe('dt-row dt-row--clickable');
    expect((fixture.nativeElement as HTMLElement).classList.contains('dt-expandable')).toBe(false);
  });
});

describe('AppDataTableComponent link column (issue #129)', () => {
  const LINK_COLUMNS: DataTableColumn<Row>[] = [
    { field: 'name', header: 'Name', link: r => ['/projects', r.name] },
    { field: 'createdBy', header: 'Created By' }
  ];

  function make() {
    TestBed.configureTestingModule({
      imports: [AppDataTableComponent],
      providers: [provideRouter([{ path: '**', children: [] }])]
    });
    const fixture = TestBed.createComponent(AppDataTableComponent<Row>);
    const comp = fixture.componentInstance;
    comp.value = ROWS;
    comp.columns = LINK_COLUMNS;
    return { fixture, comp };
  }

  it('renders a name cell as a real routerLink anchor, other cells stay plain text', () => {
    const { fixture } = make();
    fixture.detectChanges();
    const firstRow = fixture.nativeElement.querySelectorAll('tbody tr')[0] as HTMLElement;

    const link = firstRow.querySelector('a.dt-link') as HTMLAnchorElement | null;
    expect(link).not.toBeNull();
    expect(link!.textContent?.trim()).toBe('Alpha');
    expect(link!.getAttribute('href')).toBe('/projects/Alpha');

    const createdCell = Array.from(firstRow.querySelectorAll('td'))
      .find(td => td.textContent?.trim() === 'alice');
    expect(createdCell?.querySelector('a')).toBeNull();
  });

  it('carries the column\'s link state when the link is followed (#505)', async () => {
    const { fixture, comp } = make();
    comp.columns = [{ ...LINK_COLUMNS[0], linkState: { fromList: true } }, LINK_COLUMNS[1]];
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl');
    (fixture.nativeElement.querySelector('a.dt-link') as HTMLAnchorElement).click();
    expect(navigate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ state: { fromList: true } }));
  });

  it('does not emit rowClick when the name link is clicked (stopPropagation)', () => {
    const { fixture, comp } = make();
    const seen: Row[] = [];
    comp.rowClick.subscribe((r: Row) => seen.push(r));
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a.dt-link') as HTMLAnchorElement;
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(seen).toEqual([]);
  });

  it('still emits rowClick when a non-link cell in the row is clicked', () => {
    const { fixture, comp } = make();
    const seen: Row[] = [];
    comp.rowClick.subscribe((r: Row) => seen.push(r));
    fixture.detectChanges();

    const firstRow = fixture.nativeElement.querySelectorAll('tbody tr.dt-row')[0] as HTMLElement;
    const plainCell = Array.from(firstRow.querySelectorAll('td'))
      .find(td => td.textContent?.trim() === 'alice')!;
    plainCell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(seen).toEqual([ROWS[0]]);
  });

  it('falls back to plain text when the link factory returns null', () => {
    const { fixture, comp } = make();
    comp.columns = [
      { field: 'name', header: 'Name', link: () => null },
      { field: 'createdBy', header: 'Created By' }
    ];
    fixture.detectChanges();
    const firstRow = fixture.nativeElement.querySelectorAll('tbody tr')[0] as HTMLElement;
    expect(firstRow.querySelector('a.dt-link')).toBeNull();
    expect(firstRow.textContent).toContain('Alpha');
  });
  it('opts into scrollable fill mode (dt-fill host class) via [scrollHeight] (#221)', () => {
    const { fixture, comp } = make();
    comp.scrollHeight = 'flex';
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).classList.contains('dt-fill')).toBe(true);
  });

  it('has no dt-fill (default, non-scrollable) when [scrollHeight] is unset (#221)', () => {
    const { fixture } = make();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).classList.contains('dt-fill')).toBe(false);
  });
});
