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
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, map, of } from 'rxjs';
import { BaselineListComponent } from './baseline-list';
import { BaselineService } from '../../core/baseline.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { BaselineDto, BaselineHistoryImportDto } from '../../models/baseline';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const BASELINES: BaselineDto[] = [
  { id: 3, name: null, trigger: 'DAILY', createdBy: null, createdAt: '2026-11-28T03:17:00Z',
    contentFingerprint: 'abc123abc123', sizeBytes: 4096 },
  { id: 2, name: 'Signed off', trigger: 'MANUAL', createdBy: 'Ron', createdAt: '2026-11-20T10:00:00Z',
    contentFingerprint: 'def456def456', sizeBytes: 900 },
];

const IMPORTED: BaselineHistoryImportDto = { projectName: 'proj1', archiveProjectName: 'proj1', imported: 12,
  alreadyThere: 0, refused: [], toBePruned: 0, automaticKept: 30 };

const flush = () => new Promise(r => setTimeout(r, 0));

describe('BaselineListComponent (#500)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let permissions: { canEdit: ReturnType<typeof vi.fn>; canCreateProjects: boolean; loadForProject: ReturnType<typeof vi.fn> };
  let projects: { getProject: ReturnType<typeof vi.fn>; notifyTreeChanged: ReturnType<typeof vi.fn> };
  let router: Router;
  /** The page's query parameters, which the page's own navigations change. */
  let query: BehaviorSubject<Params>;

  async function open(params: Params = {}) {
    query.next(params);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockImplementation(async (commands, extras) => {
      if (!commands.length) {
        const next = { ...query.value, ...extras?.queryParams };
        query.next(Object.fromEntries(Object.entries(next).filter(([, v]) => v != null)));
      }
      return true;
    });
    const fixture = TestBed.createComponent(BaselineListComponent);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 3; i++) {
      await flush();
      fixture.detectChanges();
    }
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  /** The text of each row, with the spaces between its parts made single. */
  const rowTexts = (fixture: { nativeElement: HTMLElement }) =>
    all(fixture, 'baseline-row').map(r => r.textContent!.replace(/\s+/g, ' ').trim());
  const count = (fixture: { nativeElement: HTMLElement }) => all(fixture, 'baseline-count')[0]?.textContent?.trim();

  beforeEach(() => {
    query = new BehaviorSubject<Params>({});
    service = {
      list: vi.fn().mockResolvedValue(BASELINES),
      take: vi.fn().mockResolvedValue({ success: true, entity: BASELINES[1] }),
      rename: vi.fn().mockResolvedValue({ success: true, entity: BASELINES[1] }),
      delete: vi.fn().mockResolvedValue({ success: true, entity: null }),
      restore: vi.fn().mockResolvedValue({ success: true, entity: { name: 'proj1 (Signed off)' } }),
      download: vi.fn(),
      diff: vi.fn(),
      exportHistory: vi.fn().mockResolvedValue(new Blob(['PK'])),
      importHistory: vi.fn().mockResolvedValue({ success: true, entity: IMPORTED }),
    };
    permissions = { canEdit: vi.fn().mockReturnValue(true), canCreateProjects: true,
      loadForProject: vi.fn().mockResolvedValue(undefined) };
    projects = { getProject: vi.fn().mockResolvedValue({ name: 'proj1', version: 4, canDelete: true }),
      notifyTreeChanged: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BaselineListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ name: 'proj1' }) },
          paramMap: of(convertToParamMap({ name: 'proj1' })), queryParamMap: query.pipe(map(q => convertToParamMap(q))) } },
        { provide: BaselineService, useValue: service },
        { provide: PermissionService, useValue: permissions },
        { provide: ProjectService, useValue: projects },
      ],
    });
  });

  it('shows when each was taken, what it is, why and by whom', async () => {
    const fixture = await open();
    expect(service['list']).toHaveBeenCalledWith('proj1');
    expect(el(fixture).querySelector('h1')!.textContent).toContain('Baseline history');
    expect(el(fixture).textContent).toContain('Saved versions of proj1.');
    const rows = all(fixture, 'baseline-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('time')!.textContent!.replace(/\s+/g, ' ')).toMatch(/Nov 2[78].*\d:17/);
    expect(rows[0].querySelector('[data-testid="baseline-unnamed"]')!.textContent).toBe('Daily snapshot');
    expect(rows[0].querySelector('[data-testid="baseline-reason"]')!.textContent).toBe('Daily');
    expect(rows[0].textContent).toContain('(unnamed)');
    expect(rows[0].textContent).toContain('Requel');
    expect(rows[1].querySelector('[data-testid="baseline-name-cell"]')!.textContent).toBe('Signed off');
    expect(rows[1].querySelector('[data-testid="baseline-reason"]')!.textContent).toBe('Manual');
    expect(rows[1].textContent).toContain('Ron');
    expect(count(fixture)).toBe('2 baselines');
    expect(all(fixture, 'baseline-retention')[0].textContent).toContain('Named baselines are kept until deleted.');
    expect(all(fixture, 'baseline-back')[0].getAttribute('href')).toBe('/projects/proj1');
  });

  it('describes each unnamed one, and keeps the reason of an automatic one that was named', async () => {
    const at = (id: number, trigger: BaselineDto['trigger'], name: string | null) =>
      ({ ...BASELINES[0], id, trigger, name, createdAt: `2026-11-0${id}T10:00:00Z` });
    service['list'].mockResolvedValue([at(5, 'DAILY', 'Pilot'), at(4, 'PRE_RESTORE', null), at(3, 'PRE_IMPORT', null),
      at(2, 'DAILY', null), at(1, 'MANUAL', null)]);
    const fixture = await open();
    const parts = all(fixture, 'baseline-row').map(r => [r.querySelector('.title-line strong')!.textContent,
      r.querySelector('[data-testid="baseline-reason"]')!.textContent]);
    expect(parts).toEqual([['Pilot', 'Daily'], ['Before restoring a baseline', 'Before restore'],
      ['Before requirements import', 'Before import'], ['Daily snapshot', 'Daily'], ['Unnamed baseline', 'Manual']]);
  });

  describe('by month (#635)', () => {
    /** A baseline taken at a time given in this machine's own time zone, as the page shows it. */
    const local = (id: number, ...time: [number, number, number, number, number, number]): BaselineDto =>
      ({ ...BASELINES[1], id, name: `b${id}`, createdAt: new Date(...time).toISOString() });
    const lines = (fixture: { nativeElement: HTMLElement }) =>
      Array.from(el(fixture).querySelectorAll('[data-testid="baseline-group"], [data-testid="baseline-row"] .title-line strong'))
        .map(e => e.textContent!.trim());

    it('groups by the month of the time shown, newest first, the later id first when the times match', async () => {
      service['list'].mockResolvedValue([
        local(1, 2025, 11, 31, 23, 59, 59), local(2, 2026, 0, 1, 0, 0, 0), local(4, 2026, 0, 31, 23, 59, 59),
        local(3, 2026, 0, 31, 23, 59, 59), local(5, 2026, 1, 1, 0, 0, 0)]);
      expect(lines(await open())).toEqual(['February 2026', 'b5', 'January 2026', 'b4', 'b3', 'b2', 'December 2025', 'b1']);
    });

    it('orders by time, not by the text of the timestamp', async () => {
      service['list'].mockResolvedValue([{ ...BASELINES[1], id: 1, name: 'second', createdAt: '2026-11-20T10:00:00.500Z' },
        { ...BASELINES[1], id: 2, name: 'first', createdAt: '2026-11-20T10:00:00Z' }]);
      expect(lines(await open()).slice(1)).toEqual(['second', 'first']);
    });

    it('shows the month again at the top of the next page', async () => {
      service['list'].mockResolvedValue(Array.from({ length: 23 }, (_, i) => local(i + 1, 2026, 4, i + 1, 12, 0, 0)));
      const fixture = await open();
      expect(lines(fixture)).toHaveLength(21);
      const second = await open({ page: '2' });
      expect(lines(second)).toEqual(['May 2026', 'b3', 'b2', 'b1']);
    });

    it('says the times are newest first', async () => {
      const headers = Array.from(el(await open()).querySelectorAll('th'));
      expect(headers.map(h => h.textContent!.trim())).toEqual(['Taken', 'Baseline', 'Taken by', 'Compare', 'Actions']);
      expect(headers[0].getAttribute('aria-sort')).toBe('descending');
    });
  });

  it('keeps the newest answer when an older one arrives later (#635)', async () => {
    const fixture = await open({ compare: 'two', from: '3' });
    let late!: (list: BaselineDto[]) => void;
    service['list'].mockReturnValueOnce(new Promise(resolve => (late = resolve)));
    const first = fixture.componentInstance.load();
    await fixture.componentInstance.load();
    late([]);
    await first;
    await settle(fixture);
    expect(rowTexts(fixture)).toHaveLength(2);
    expect(query.value).toEqual({ compare: 'two', from: '3' });
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  describe('filters (#635)', () => {
    it('finds a time copied from a row, whatever kind of space it has', async () => {
      const fixture = await open();
      const [day, time] = Array.from(all(fixture, 'baseline-row')[1].querySelector('time')!.children).map(e => e.textContent!.trim());
      for (const text of [day, time]) {
        fixture.componentInstance.list.setQuery(text);
        await settle(fixture);
        expect(rowTexts(fixture), text).toHaveLength(1);
      }
    });

    it('filters by name, reason, person and date, and counts what is left', async () => {
      const fixture = await open();
      for (const [text, row] of [['signed', 1], ['manual', 1], ['ron', 1], ['daily', 0], ['requel', 0], ['Nov 20', 1]] as const) {
        fixture.componentInstance.list.setQuery(text);
        await settle(fixture);
        expect(rowTexts(fixture), text).toHaveLength(1);
        expect(rowTexts(fixture)[0], text).toContain(row ? 'Signed off' : 'Daily snapshot');
        expect(count(fixture)).toBe('1 of 2 baselines');
      }
      fixture.componentInstance.list.setQuery('November');
      await settle(fixture);
      expect(rowTexts(fixture)).toHaveLength(2);
    });

    it('shows all, the named or the unnamed ones, from the URL', async () => {
      const fixture = await open({ show: 'named' });
      expect(rowTexts(fixture)).toHaveLength(1);
      expect(rowTexts(fixture)[0]).toContain('Signed off');
      expect(count(fixture)).toBe('1 of 2 baselines');
      fixture.componentInstance.showView('unnamed');
      await settle(fixture);
      expect(rowTexts(fixture)[0]).toContain('Daily snapshot');
      expect(query.value).toEqual({ show: 'unnamed' });
      fixture.componentInstance.showView('all');
      await settle(fixture);
      expect(rowTexts(fixture)).toHaveLength(2);
      expect(query.value).toEqual({});
    });

    it('tells an empty history, one the filters hide and one that failed to load apart', async () => {
      const filtered = await open({ q: 'nothing like it' });
      expect(all(filtered, 'baseline-no-match')).toHaveLength(1);
      expect(all(filtered, 'baseline-empty')).toHaveLength(0);
      service['list'].mockResolvedValue([]);
      const empty = await open();
      expect(all(empty, 'baseline-empty')[0].textContent).toContain('No baselines yet');
      expect(all(empty, 'baseline-no-match')).toHaveLength(0);
      service['list'].mockRejectedValue(new Error('boom'));
      const failed = await open();
      expect(all(failed, 'baseline-empty')).toHaveLength(0);
      const error = all(failed, 'baseline-error')[0];
      expect(error.textContent).toContain('Failed to load the baseline history.');
      service['list'].mockResolvedValue(BASELINES);
      error.querySelector('button')!.click();
      await settle(failed);
      expect(rowTexts(failed)).toHaveLength(2);
    });
  });

  describe('taking and naming (#635)', () => {
    const TAKEN: BaselineDto = { ...BASELINES[1], id: 4, name: 'Before review', createdAt: '2026-11-29T10:00:00Z' };
    const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement | null;
    const escape = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    /** Opens the take dialog with its button, types a name and submits the form. */
    async function take(fixture: Awaited<ReturnType<typeof open>>, name: string) {
      all(fixture, 'baseline-take')[0].querySelector('button')!.click();
      await settle(fixture);
      const input = dialog()!.querySelector('input')!;
      input.value = name;
      input.dispatchEvent(new Event('input'));
      dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(fixture);
    }

    beforeEach(() => {
      service['take'].mockImplementation(async () => {
        service['list'].mockResolvedValue([TAKEN, ...BASELINES]);
        return { success: true, entity: TAKEN };
      });
    });

    it('explains the name, takes the baseline and marks it in the history', async () => {
      const fixture = await open({ page: '2' });
      all(fixture, 'baseline-take')[0].querySelector('button')!.click();
      await settle(fixture);
      expect(dialog()!.textContent!.replace(/\s+/g, ' ')).toContain(
        "This saves the current version of proj1. A named baseline is kept until it's deleted.");
      await expectNoAxeViolations(dialog()!);
      fixture.componentInstance.closeDialog();
      await settle(fixture);
      expect(dialog()).toBeNull();
      expect(service['take']).not.toHaveBeenCalled();
      await take(fixture, '  Before review ');
      expect(service['take']).toHaveBeenCalledWith('proj1', 'Before review');
      expect(dialog()).toBeNull();
      expect(all(fixture, 'baseline-saved')[0].textContent).toContain('Took the baseline Before review');
      expect(all(fixture, 'baseline-saved-hidden')).toHaveLength(0);
      expect(all(fixture, 'baseline-new')).toHaveLength(1);
      expect(all(fixture, 'baseline-row')[0].querySelector('[data-testid="baseline-new"]')).not.toBeNull();
      expect(query.value).toEqual({});
    });

    it('says when the filter hides it, and shows every baseline on request', async () => {
      const fixture = await open({ show: 'unnamed', q: 'daily' });
      await take(fixture, 'Before review');
      expect(all(fixture, 'baseline-saved-hidden')).toHaveLength(1);
      expect(all(fixture, 'baseline-new')).toHaveLength(0);
      all(fixture, 'baseline-show-all')[0].click();
      await settle(fixture);
      expect(query.value).toEqual({});
      expect(all(fixture, 'baseline-saved-hidden')).toHaveLength(0);
      expect(all(fixture, 'baseline-new')).toHaveLength(1);
    });

    it('refuses a blank name without calling the server', async () => {
      const fixture = await open();
      await take(fixture, '   ');
      expect(service['take']).not.toHaveBeenCalled();
      expect(dialog()!.textContent).toContain('Enter a name for the baseline.');
      fixture.componentInstance.closeDialog();
      await settle(fixture);
    });

    it('keeps the name and shows why when it fails', async () => {
      service['take'].mockResolvedValue({ success: false, error: 'The database is full' });
      const fixture = await open();
      await take(fixture, 'Before review');
      expect(dialog()!.textContent).toContain('The database is full');
      expect(dialog()!.querySelector('input')!.value).toBe('Before review');
      expect(service['list']).toHaveBeenCalledTimes(1);
      expect(all(fixture, 'baseline-saved')).toHaveLength(0);
      fixture.componentInstance.closeDialog();
      await settle(fixture);
    });

    it('sends it once, and stays open until the answer', async () => {
      let answer!: (result: unknown) => void;
      service['take'].mockReturnValue(new Promise(resolve => (answer = resolve)));
      const fixture = await open();
      await take(fixture, 'Before review');
      dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.componentInstance.closeDialog();
      await settle(fixture);
      expect(dialog()).not.toBeNull();
      expect(service['take']).toHaveBeenCalledTimes(1);
      answer({ success: true, entity: TAKEN });
      await settle(fixture);
      expect(dialog()).toBeNull();
    });

    it('keeps the dialog and the name when Escape is pressed during a save that then fails', async () => {
      let answer!: (result: unknown) => void;
      service['take'].mockReturnValue(new Promise(resolve => (answer = resolve)));
      const fixture = await open();
      await take(fixture, 'Before review');
      escape();
      await settle(fixture);
      answer({ success: false, error: 'The database is full' });
      await settle(fixture);
      expect(dialog()!.textContent).toContain('The database is full');
      expect(dialog()!.querySelector('input')!.value).toBe('Before review');
      escape();
      await settle(fixture);
      expect(dialog()).toBeNull();
    });

    it('gives the focus back to what opened the dialog', async () => {
      const fixture = await open();
      document.body.appendChild(el(fixture));
      const button = all(fixture, 'baseline-take')[0].querySelector('button')!;
      button.click();
      await settle(fixture);
      escape();
      await settle(fixture);
      expect(document.activeElement).toBe(button);
      await take(fixture, 'Before review');
      expect(document.activeElement).toBe(button);
      const comp = fixture.componentInstance;
      comp.openDialog({ mode: 'rename', baseline: BASELINES[1] });
      await settle(fixture);
      escape();
      await settle(fixture);
      expect((document.activeElement as HTMLElement).dataset['row']).toBe('2');
      comp.showView('unnamed');
      comp.showAll();
      await settle(fixture);
      expect((document.activeElement as HTMLElement).dataset['row']).toBe('4');
      comp.openRestoreOver(BASELINES[0]);
      await settle(fixture);
      escape();
      await settle(fixture);
      expect(document.querySelector('[data-testid="restore-over-dialog"]')).toBeNull();
      expect((document.activeElement as HTMLElement).dataset['row']).toBe('3');
      el(fixture).remove();
    });

    it('offers Name for an unnamed one and Rename for a named one', async () => {
      const fixture = await open();
      const offered = (b: BaselineDto) => fixture.componentInstance.rowActions
        .filter(a => !a.visible || a.visible(b as never)).map(a => a.label);
      expect(offered(BASELINES[0])).toEqual(['Download XML', 'Name', 'Restore as a new project', 'Restore over this project', 'Delete']);
      expect(offered(BASELINES[1])).toEqual(['Download XML', 'Rename', 'Restore as a new project', 'Restore over this project', 'Delete']);
    });

    it('names an automatic one, which leaves the unnamed view', async () => {
      const named = { ...BASELINES[0], name: 'Release 1' };
      service['rename'].mockImplementation(async () => {
        service['list'].mockResolvedValue([named, BASELINES[1]]);
        return { success: true, entity: named };
      });
      const fixture = await open({ show: 'unnamed' });
      const comp = fixture.componentInstance;
      comp.openDialog({ mode: 'rename', baseline: BASELINES[0] });
      expect(comp.dialogName).toBe('');
      expect(comp.dialogTitle(comp.dialog()!)).toBe('Name baseline');
      comp.dialogName = 'Release 1';
      await comp.submitDialog(comp.dialog()!);
      await settle(fixture);
      expect(service['rename']).toHaveBeenCalledWith('proj1', 3, 'Release 1');
      expect(all(fixture, 'baseline-saved')[0].textContent).toContain('Saved the name Release 1');
      expect(all(fixture, 'baseline-saved-hidden')).toHaveLength(1);
      comp.showAll();
      await settle(fixture);
      expect(all(fixture, 'baseline-row')[0].querySelector('[data-testid="baseline-reason"]')!.textContent).toBe('Daily');
      expect(all(fixture, 'baseline-new')).toHaveLength(0);
    });
  });

  it('shows the server error in the dialog', async () => {
    service['rename'].mockResolvedValue({ success: false, error: 'No such baseline' });
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.openDialog({ mode: 'rename', baseline: BASELINES[1] });
    expect(comp.dialogName).toBe('Signed off');
    await comp.submitDialog({ mode: 'rename', baseline: BASELINES[1] });
    expect(comp.dialogError()).toBe('No such baseline');
  });

  it('restores as a new project and opens it', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.dialogName = '';
    await comp.submitDialog({ mode: 'restore', baseline: BASELINES[1] });
    expect(service['restore']).toHaveBeenCalledWith('proj1', 2, '');
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1 (Signed off)']);
  });

  describe('comparing (#635)', () => {
    const COMPARE = ['/projects', 'proj1', 'baselines', 'compare'];
    const note = (fixture: { nativeElement: HTMLElement }) => all(fixture, 'baseline-compare-note')[0].textContent!.trim();
    const submit = (fixture: { nativeElement: HTMLElement }) =>
      all(fixture, 'baseline-compare-submit')[0].querySelector('button')!;

    it('links each row to its comparison with the project now, and comes back to it', async () => {
      const fixture = await open({ q: 'signed' });
      const links = all(fixture, 'baseline-compare-current');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('href')).toBe('/projects/proj1/baselines/compare?from=2&to=now');
      expect(links[0].getAttribute('data-row')).toBe('2');
      expect(links[0].textContent!.trim()).toBe('Compare with current');
      expect(links[0].getAttribute('aria-label')).toMatch(/^Compare with current: Signed off, Nov 20, 2026, /);
      expect(fixture.componentInstance.list.linkState()).toEqual({ listUrl: '/projects/proj1/baselines?q=signed' });
    });

    it('chooses From and To, marks their rows and compares them in that order', async () => {
      const fixture = await open();
      expect(all(fixture, 'baseline-compare-panel')).toHaveLength(0);
      all(fixture, 'baseline-compare')[0].querySelector('button')!.click();
      await settle(fixture);
      expect(all(fixture, 'baseline-compare')[0].textContent).toContain('Close comparison setup');
      expect(submit(fixture).disabled).toBe(true);
      const comp = fixture.componentInstance;
      comp.choose('from', 3);
      await settle(fixture);
      expect(submit(fixture).disabled).toBe(true);
      comp.choose('to', 3);
      await settle(fixture);
      expect(submit(fixture).disabled).toBe(true);
      expect(note(fixture)).toBe('Choose two different baselines.');
      comp.choose('to', 2);
      await settle(fixture);
      expect(note(fixture)).toBe('');
      const rows = all(fixture, 'baseline-row');
      expect(rows[0].querySelector('[data-testid="baseline-from-tag"]')).not.toBeNull();
      expect(rows[1].querySelector('[data-testid="baseline-to-tag"]')).not.toBeNull();
      expect(rows.every(row => row.classList.contains('baseline-chosen'))).toBe(true);
      await expectNoAxeViolations(el(fixture));
      submit(fixture).click();
      expect(router.navigate).toHaveBeenLastCalledWith(COMPARE, { queryParams: { from: 3, to: 2 },
        state: { listUrl: '/projects/proj1/baselines?compare=two&from=3&to=2' } });
    });

    it('takes each choice from its own picker', async () => {
      const fixture = await open({ compare: 'two' });
      for (const [side, id] of [['from', 3], ['to', 2]] as const) {
        fixture.debugElement.query(By.css(`[data-testid="baseline-compare-${side}"]`)).triggerEventHandler('ngModelChange', id);
        await settle(fixture);
      }
      expect(query.value).toEqual({ compare: 'two', from: '3', to: '2' });
      expect(all(fixture, 'baseline-compare-from')[0].textContent).toContain('Daily snapshot');
      expect(all(fixture, 'baseline-compare-to')[0].textContent).toContain('Signed off');
    });

    it('keeps the choices when the filter hides them, and restores them from the URL', async () => {
      const fixture = await open({ compare: 'two', from: '2', to: '3', show: 'named', page: '1' });
      expect(all(fixture, 'baseline-row')).toHaveLength(1);
      expect(all(fixture, 'baseline-compare-to')[0].textContent).toContain('Daily snapshot');
      expect(submit(fixture).disabled).toBe(false);
      all(fixture, 'baseline-compare')[0].querySelector('button')!.click();
      await settle(fixture);
      expect(query.value).toEqual({ show: 'named', page: '1' });
      expect(all(fixture, 'baseline-row')[0].classList).not.toContain('baseline-chosen');
    });

    it('clears a chosen baseline that has gone, and says which', async () => {
      const fixture = await open({ compare: 'two', from: '9', to: '3' });
      expect(query.value).toEqual({ compare: 'two', to: '3' });
      expect(note(fixture)).toBe("The From baseline isn't in the history any more. Choose another.");
      fixture.componentInstance.choose('from', 2);
      await settle(fixture);
      expect(note(fixture)).toBe('');
      service['list'].mockResolvedValue([BASELINES[1]]);
      await fixture.componentInstance.load();
      await settle(fixture);
      expect(query.value).toEqual({ compare: 'two', from: '2' });
      expect(note(fixture)).toContain('The To baseline');
      service['list'].mockResolvedValue([]);
      fixture.componentInstance.choose('to', 3);
      await fixture.componentInstance.load();
      await settle(fixture);
      expect(query.value).toEqual({ compare: 'two' });
      expect(note(fixture)).toBe('Neither baseline is in the history any more. Choose two others.');
    });

    it('leaves the choices alone when the history fails to load', async () => {
      service['list'].mockRejectedValue(new Error('boom'));
      const fixture = await open({ compare: 'two', from: '2', to: '3' });
      expect(query.value).toEqual({ compare: 'two', from: '2', to: '3' });
      expect(submit(fixture).disabled).toBe(true);
    });

    it('tells baselines with the same name apart by when they were taken', async () => {
      const at = (id: number, createdAt: string) => ({ ...BASELINES[1], id, createdAt });
      service['list'].mockResolvedValue([at(1, '2026-11-20T10:00:05Z'), at(2, '2026-11-20T10:00:40Z'), at(3, '2026-11-21T10:00:00Z')]);
      const texts = (await open()).componentInstance.choices().map(c => c.text);
      expect(new Set(texts).size).toBe(3);
      expect(texts[0]).toMatch(/^Signed off, Nov 21, 2026, \d+:00 [AP]M$/);
      expect(texts[1]).toMatch(/:00:40/);
      expect(texts[2]).toMatch(/:00:05/);
    });

    it('needs two baselines to compare two', async () => {
      service['list'].mockResolvedValue([BASELINES[0]]);
      expect(all(await open(), 'baseline-compare')[0].querySelector('button')!.disabled).toBe(true);
    });
  });

  it('hides Take, Rename and Delete without Project[Edit], and each Restore without its permission', async () => {
    permissions.canEdit.mockReturnValue(false);
    permissions.canCreateProjects = false;
    projects.getProject.mockResolvedValue({ name: 'proj1', version: 4, canDelete: false });
    const fixture = await open();
    expect(all(fixture, 'baseline-take')).toHaveLength(0);
    const labels = fixture.componentInstance.rowActions
      .filter(a => !a.visible || a.visible(BASELINES[1] as never)).map(a => a.label);
    expect(labels).toEqual(['Download XML']);
    expect(all(fixture, 'baseline-compare-current')).toHaveLength(2);
    expect(all(fixture, 'baseline-compare')[0].querySelector('button')!.disabled).toBe(false);
  });

  it('deletes a baseline once the confirmation is accepted', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    const confirmations = (comp as unknown as { confirmationService: { confirm: (o: { accept: () => void }) => void } })
      .confirmationService;
    const confirm = vi.spyOn(confirmations, 'confirm').mockImplementation(o => o.accept());
    comp.confirmDelete(BASELINES[1]);
    await flush();
    await flush();
    expect(confirm).toHaveBeenCalled();
    expect(service['delete']).toHaveBeenCalledWith('proj1', 2);
    expect(service['list']).toHaveBeenCalledTimes(2);
  });

  const RESTORED = { projectName: 'proj1', preRestoreBaselineId: 9, restored: { Goal: 2 }, restoredParts: [],
    skippedStakeholders: [], droppedStakeholderLinks: [] };

  it('offers Restore over this project to whoever may delete it, and opens the dialog (#610)', async () => {
    permissions.canEdit.mockReturnValue(false);
    const fixture = await open();
    const action = fixture.componentInstance.rowActions.find(a => a.label === 'Restore over this project')!;
    expect(action.visible!(BASELINES[1] as never)).toBe(true);
    action.command(BASELINES[1] as never);
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="restore-over-dialog"]')).not.toBeNull();
    fixture.componentInstance.restoringOver.set(null);
    fixture.detectChanges();
  });

  it('says what a restore over the project did and reloads the list (#610)', async () => {
    const fixture = await open();
    await fixture.componentInstance.onRestoredOver(BASELINES[1], RESTORED);
    fixture.detectChanges();
    const notice = all(fixture, 'baseline-restored')[0];
    expect(notice.textContent).toContain('proj1 is restored to Signed off');
    expect(notice.textContent).toContain('Before restore');
    expect(all(fixture, 'baseline-restored-skipped')).toHaveLength(0);
    expect(service['list']).toHaveBeenCalledTimes(2);
    expect(permissions.loadForProject).toHaveBeenCalledTimes(1);
  });

  it('names what a restore had to leave out, and re-reads permissions with stakeholders (#610)', async () => {
    const fixture = await open();
    await fixture.componentInstance.onRestoredOver(BASELINES[1], { ...RESTORED, restoredParts: ['STAKEHOLDERS'],
      skippedStakeholders: ['ana'], droppedStakeholderLinks: [{ stakeholder: 'Sponsor', goals: ['G1', 'G2'] }] });
    fixture.detectChanges();
    expect(all(fixture, 'baseline-restored-skipped')[0].textContent).toContain('ana');
    expect(all(fixture, 'baseline-restored-dropped')[0].textContent).toContain('Sponsor');
    expect(all(fixture, 'baseline-restored-dropped')[0].textContent).toContain('G1, G2');
    expect(permissions.loadForProject).toHaveBeenCalledTimes(2);
  });

  it('labels the baseline a restore takes (#610)', async () => {
    service['list'].mockResolvedValue([{ ...BASELINES[0], trigger: 'PRE_RESTORE' }]);
    const fixture = await open();
    expect(all(fixture, 'baseline-row')[0].textContent).toContain('Before restore');
  });

  it('hides Restore over this project when the project can not be read (#610)', async () => {
    projects.getProject.mockRejectedValue(new Error('boom'));
    const fixture = await open();
    expect(fixture.componentInstance.canRestoreOver()).toBe(false);
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    await expectNoAxeViolations(el(fixture));
  });

  describe('the history archive (#649)', () => {
    const ARCHIVE = new File(['PK'], 'history.zip', { type: 'application/zip' });

    /** Pick a file with the Import history button. */
    async function pick(fixture: Awaited<ReturnType<typeof open>>) {
      const input = all(fixture, 'baseline-import-file')[0] as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [ARCHIVE], configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle(fixture);
    }

    it('shows who took a baseline as text when they have no account here', async () => {
      service['list'].mockResolvedValue([{ ...BASELINES[1], createdBy: null, createdByName: 'ana' }]);
      const fixture = await open();
      expect(all(fixture, 'baseline-row')[0].textContent).toContain('ana');
      expect(all(fixture, 'baseline-row')[0].textContent).not.toContain('Requel');
    });

    it('marks an imported baseline, in the list and when restoring it', async () => {
      const imported = { ...BASELINES[1], importedAt: '2026-12-23T10:00:00Z' };
      service['list'].mockResolvedValue([BASELINES[0], imported]);
      const fixture = await open();
      const rows = all(fixture, 'baseline-row');
      expect(rows[0].querySelector('[data-testid="baseline-imported-tag"]')).toBeNull();
      expect(rows[1].querySelector('[data-testid="baseline-imported-tag"]')!.textContent).toContain('Imported');
      fixture.componentInstance.openDialog({ mode: 'restore', baseline: imported });
      fixture.detectChanges();
      expect(document.querySelector('[data-testid="baseline-restore-imported"]')!.textContent).toContain('imported from a file');
      fixture.componentInstance.openDialog({ mode: 'restore', baseline: BASELINES[1] });
      fixture.detectChanges();
      expect(document.querySelector('[data-testid="baseline-restore-imported"]')).toBeNull();
    });

    it('shows a name from the archive as text, not HTML', async () => {
      service['importHistory'].mockResolvedValueOnce({ success: false, status: 409, code: 'OTHER_PROJECT',
        error: 'This is the baseline history of "Shop <img src=x> & <b>Co</b>", not "proj1".' });
      const fixture = await open();
      await pick(fixture);
      const dialog = document.querySelector('[role="alertdialog"]')!;
      expect(dialog.textContent).toContain('"Shop <img src=x> & <b>Co</b>"');
      expect(dialog.querySelector('img')).toBeNull();
    });

    it('exports the history as a zip named for the project', async () => {
      const saved: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
      URL.createObjectURL = vi.fn(() => 'blob:mock');
      URL.revokeObjectURL = vi.fn();
      const fixture = await open();
      all(fixture, 'baseline-export')[0].querySelector('button')!.click();
      await settle(fixture);
      expect(service['exportHistory']).toHaveBeenCalledWith('proj1');
      expect(saved).toEqual(['proj1-baselines.zip']);
      click.mockRestore();
    });

    it('says when the export fails, and offers none when there is nothing to export', async () => {
      service['exportHistory'].mockRejectedValue(new Error('500'));
      const fixture = await open();
      await fixture.componentInstance.exportHistory();
      fixture.detectChanges();
      expect(all(fixture, 'baseline-action-error')[0].textContent).toContain('Failed to export');
      service['list'].mockResolvedValue([]);
      const empty = await open();
      expect(all(empty, 'baseline-export')[0].querySelector('button')!.disabled).toBe(true);
    });

    it('imports the picked archive, reloads and says what happened', async () => {
      service['importHistory'].mockResolvedValue({ success: true, entity: { ...IMPORTED, alreadyThere: 1, toBePruned: 4 } });
      const fixture = await open();
      await pick(fixture);
      expect(service['importHistory']).toHaveBeenCalledWith('proj1', ARCHIVE, false);
      expect(service['list']).toHaveBeenCalledTimes(2);
      const outcome = all(fixture, 'baseline-imported')[0];
      expect(outcome.textContent).toContain('Imported 12 baselines. 1 was already here.');
      expect(outcome.textContent).toContain('removes the oldest 4');
      expect(outcome.classList).not.toContain('warn');
      await expectNoAxeViolations(el(fixture));
    });

    it('lists what was refused', async () => {
      service['importHistory'].mockResolvedValue({ success: true, entity: { ...IMPORTED, imported: 0,
        refused: [{ baseline: 'v2', reason: 'Its file is missing from the archive.' }] } });
      const fixture = await open();
      await pick(fixture);
      const outcome = all(fixture, 'baseline-imported')[0];
      expect(outcome.textContent).toContain('Nothing was imported.');
      expect(all(fixture, 'baseline-imported-refused')[0].textContent).toContain('v2: Its file is missing');
      expect(outcome.classList).toContain('warn');
      await expectNoAxeViolations(el(fixture));
    });

    it('asks before importing another project\'s archive, and sends it again', async () => {
      service['importHistory'].mockResolvedValueOnce({ success: false, status: 409, code: 'OTHER_PROJECT',
        error: 'This is the baseline history of "Shop", not "proj1".' });
      const fixture = await open();
      await pick(fixture);
      const dialog = document.querySelector('[role="alertdialog"]')!;
      expect(dialog.textContent).toContain('This is the baseline history of "Shop"');
      expect(dialog.textContent).toContain('Import it into "proj1" anyway?');
      (Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('Import')) as HTMLElement).click();
      await settle(fixture);
      expect(service['importHistory']).toHaveBeenLastCalledWith('proj1', ARCHIVE, true);
      expect(all(fixture, 'baseline-imported')).toHaveLength(1);
    });

    it('shows why an archive was refused, and says so when it may be too big', async () => {
      const fixture = await open();
      service['importHistory'].mockResolvedValueOnce({ success: false, status: 400, code: 'BAD_REQUEST', error: 'It has no manifest.json.' });
      await pick(fixture);
      expect(all(fixture, 'baseline-action-error')[0].textContent).toContain('It has no manifest.json.');
      service['importHistory'].mockResolvedValueOnce({ success: false, status: 413, error: 'Http failure response' });
      await pick(fixture);
      expect(all(fixture, 'baseline-action-error')[0].textContent).toContain('larger than the server accepts');
      expect(service['list']).toHaveBeenCalledTimes(1);
    });

    it('words each outcome', async () => {
      const comp = (await open()).componentInstance;
      expect(comp.importSummary({ ...IMPORTED, imported: 1, alreadyThere: 3 })).toBe('Imported 1 baseline. 3 were already here.');
      expect(comp.importSummary({ ...IMPORTED, imported: 0, alreadyThere: 5 })).toBe('Nothing to import: 5 baselines in the archive, already here.');
      expect(comp.importSummary({ ...IMPORTED, imported: 0 })).toBe('The archive has no baselines in it.');
    });

    it('does not offer the import without Project[Edit]; anyone who can read may export', async () => {
      permissions.canEdit.mockReturnValue(false);
      const fixture = await open();
      expect(all(fixture, 'baseline-import')).toHaveLength(0);
      expect(all(fixture, 'baseline-export')).toHaveLength(1);
    });
  });
});
