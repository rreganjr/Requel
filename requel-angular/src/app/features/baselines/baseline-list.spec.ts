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
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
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

  async function open() {
    const fixture = TestBed.createComponent(BaselineListComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  beforeEach(() => {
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
          paramMap: of(convertToParamMap({ name: 'proj1' })), queryParamMap: of(convertToParamMap({})) } },
        { provide: BaselineService, useValue: service },
        { provide: PermissionService, useValue: permissions },
        { provide: ProjectService, useValue: projects },
      ],
    });
  });

  it('lists the baselines newest first, an unnamed one as Automatic', async () => {
    const fixture = await open();
    expect(service['list']).toHaveBeenCalledWith('proj1');
    const rows = all(fixture, 'baseline-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-testid="baseline-automatic"]')!.textContent).toContain('Automatic');
    expect(rows[0].textContent).toContain('Daily');
    expect(rows[0].textContent).toContain('Requel');
    expect(rows[0].textContent).toContain('4 KB');
    expect(rows[1].textContent).toContain('Signed off');
    expect(rows[1].textContent).toContain('Ron');
    expect(rows[1].textContent).toContain('900 B');
  });

  it('takes a named baseline from the dialog and reloads', async () => {
    const fixture = await open();
    all(fixture, 'baseline-take')[0].querySelector('button')!.click();
    fixture.detectChanges();
    const comp = fixture.componentInstance;
    comp.dialogName = '  Before review ';
    await comp.submitDialog({ mode: 'take' });
    expect(service['take']).toHaveBeenCalledWith('proj1', 'Before review');
    expect(service['list']).toHaveBeenCalledTimes(2);
    expect(comp.dialog()).toBeNull();
  });

  it('refuses an empty name without calling the server', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.openDialog({ mode: 'take' });
    comp.dialogName = '   ';
    await comp.submitDialog({ mode: 'take' });
    expect(service['take']).not.toHaveBeenCalled();
    expect(comp.dialogError()).toBe('Name is required.');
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

  it('compares the two selected baselines, older first', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.selected.set([BASELINES[0], BASELINES[1]]);
    fixture.detectChanges();
    comp.compareSelected();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'baselines', 'compare'],
      { queryParams: { from: 2, to: 3 } });
  });

  it('compares one baseline with now', async () => {
    const fixture = await open();
    fixture.componentInstance.compareWithNow(BASELINES[1]);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'baselines', 'compare'],
      { queryParams: { from: 2, to: 'now' } });
  });

  it('hides Take, Rename and Delete without Project[Edit], and each Restore without its permission', async () => {
    permissions.canEdit.mockReturnValue(false);
    permissions.canCreateProjects = false;
    projects.getProject.mockResolvedValue({ name: 'proj1', version: 4, canDelete: false });
    const fixture = await open();
    expect(all(fixture, 'baseline-take')).toHaveLength(0);
    const labels = fixture.componentInstance.rowActions
      .filter(a => !a.visible || a.visible(BASELINES[1])).map(a => a.label);
    expect(labels).toEqual(['Compare with now', 'Download XML']);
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
    expect(action.visible!(BASELINES[1])).toBe(true);
    action.command(BASELINES[1]);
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

  it('shows a retryable error when the list fails', async () => {
    service['list'].mockRejectedValue(new Error('boom'));
    const fixture = await open();
    expect(el(fixture).textContent).toContain('Failed to load baselines.');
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

    async function settle(fixture: Awaited<ReturnType<typeof open>>) {
      for (let i = 0; i < 3; i++) {
        await flush();
        fixture.detectChanges();
      }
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
