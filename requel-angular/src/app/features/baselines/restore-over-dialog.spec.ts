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
import { RestoreOverDialogComponent } from './restore-over-dialog';
import { BaselineService } from '../../core/baseline.service';
import { ProjectService } from '../../core/project.service';
import { BaselineDto, RESTORE_PARTS } from '../../models/baseline';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const BASELINE: BaselineDto = { id: 2, name: 'Signed off', trigger: 'MANUAL', createdBy: 'Ron',
  createdAt: '2026-11-20T10:00:00Z', contentFingerprint: 'def456def456', sizeBytes: 900 };
const RESULT = { projectName: 'proj1', preRestoreBaselineId: 9, restored: {}, restoredParts: [],
  skippedStakeholders: [], droppedStakeholderLinks: [] };

const flush = () => new Promise(r => setTimeout(r, 0));

describe('RestoreOverDialogComponent (#610)', () => {
  let service: { accessChanges: ReturnType<typeof vi.fn>; restoreOver: ReturnType<typeof vi.fn> };
  let projects: { getProject: ReturnType<typeof vi.fn>; notifyTreeChanged: ReturnType<typeof vi.fn> };

  async function open(baseline = BASELINE) {
    const fixture = TestBed.createComponent(RestoreOverDialogComponent);
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('baseline', baseline);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const get = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const submit = () => get('restore-over-submit')!.querySelector('button')!;

  beforeEach(() => {
    service = {
      accessChanges: vi.fn().mockResolvedValue({ changes: [], missingAccounts: [], ownAccessKept: true }),
      restoreOver: vi.fn().mockResolvedValue({ success: true, entity: RESULT }),
    };
    projects = { getProject: vi.fn().mockResolvedValue({ version: 4 }), notifyTreeChanged: vi.fn() };
    TestBed.configureTestingModule({
      imports: [RestoreOverDialogComponent],
      providers: [{ provide: BaselineService, useValue: service }, { provide: ProjectService, useValue: projects }],
    });
  });

  it('names the baseline and starts with every setting unchecked', async () => {
    const fixture = await open();
    const text = get('restore-over-dialog')!.textContent!;
    expect(text).toContain('Signed off');
    expect(text).toContain('Nov 20, 2026');
    expect(text).toContain('taken first');
    expect(text).toContain('import reviews are discarded');
    const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('[data-testid="restore-over-dialog"] input[type="checkbox"]'));
    expect(boxes).toHaveLength(5);
    expect(boxes.some(b => b.checked)).toBe(false);
    expect(service.accessChanges).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('says when the baseline came from a file, and that its AI definitions start switched off (#649)', async () => {
    const local = await open();
    local.componentInstance.choose('AI_DEFINITIONS', true);
    local.detectChanges();
    expect(get('restore-over-imported')).toBeNull();
    expect(get('restore-ai-imported')).toBeNull();
    local.destroy();
    const fixture = await open({ ...BASELINE, importedAt: '2026-12-23T10:00:00Z' });
    expect(get('restore-over-imported')!.textContent).toContain('imported from a file');
    expect(get('restore-ai-imported')).toBeNull();
    fixture.componentInstance.choose('AI_DEFINITIONS', true);
    fixture.detectChanges();
    expect(get('restore-ai-imported')!.textContent).toContain('switched off');
    fixture.destroy();
  });

  it('says when an unnamed baseline was taken', async () => {
    const fixture = await open({ ...BASELINE, name: null });
    expect(get('restore-over-dialog')!.textContent).toContain('the baseline taken');
    fixture.destroy();
  });

  it('restores the requirements only, against the version it read', async () => {
    const fixture = await open();
    const restored = vi.fn();
    fixture.componentInstance.restored.subscribe(restored);
    await fixture.componentInstance.submit();
    expect(service.restoreOver).toHaveBeenCalledWith('proj1', 2, 4, []);
    expect(restored).toHaveBeenCalledWith(RESULT);
    expect(projects.notifyTreeChanged).toHaveBeenCalled();
    fixture.destroy();
  });

  it('sends the chosen settings', async () => {
    const fixture = await open();
    RESTORE_PARTS.forEach(p => fixture.componentInstance.choose(p.part, true));
    fixture.componentInstance.choose('DICTIONARY', false);
    await flush();
    await fixture.componentInstance.submit();
    expect(service.restoreOver).toHaveBeenCalledWith('proj1', 2, 4,
      ['STAKEHOLDERS', 'ORGANIZATION', 'AI_DEFINITIONS', 'IGNORED_FINDINGS']);
    fixture.destroy();
  });

  it('lists whose access changes before stakeholders can be restored', async () => {
    let answer!: (preview: unknown) => void;
    service.accessChanges.mockReturnValue(new Promise(r => { answer = r; }));
    const fixture = await open();
    fixture.componentInstance.choose('STAKEHOLDERS', true);
    fixture.detectChanges();
    expect(get('restore-access')!.textContent).toContain('Checking');
    expect(submit().disabled).toBe(true);
    await fixture.componentInstance.submit();
    expect(service.restoreOver).not.toHaveBeenCalled();

    const many = Array.from({ length: 7 }, (_, i) => `P${i}`);
    answer({ missingAccounts: ['gone'], ownAccessKept: false, changes: [
      { username: 'a', name: 'Ana', change: 'REMOVED', permissionsAdded: [], permissionsRemoved: ['Goal Edit'] },
      { username: 'b', name: 'Ben', change: 'ADDED', permissionsAdded: many, permissionsRemoved: [] },
      { username: 'c', name: 'Cy', change: 'CHANGED', permissionsAdded: ['Goal Edit'], permissionsRemoved: ['Project Delete'] },
      { username: 'd', name: 'Di', change: 'ADDED', permissionsAdded: [], permissionsRemoved: [] },
    ] });
    await flush();
    fixture.detectChanges();
    const lines = Array.from(document.querySelectorAll('[data-testid="restore-access-change"]')).map(l => l.textContent!.trim());
    expect(lines).toEqual(['Ana loses access', 'Ben gains access, with 7 permissions',
      'Cy gains Goal Edit; loses Project Delete', 'Di gains access, to read only']);
    expect(get('restore-access-missing')!.textContent).toContain('gone');
    expect(get('restore-access-own')).toBeNull();
    expect(submit().disabled).toBe(false);
    fixture.destroy();
  });

  it('says when nobody is affected', async () => {
    const fixture = await open();
    fixture.componentInstance.choose('STAKEHOLDERS', true);
    await flush();
    fixture.detectChanges();
    expect(get('restore-access')!.textContent).toContain("Nobody's access changes.");
    expect(get('restore-access-own')!.textContent).toContain('Your own access stays as it is.');
    fixture.destroy();
  });

  it('holds the restore when the access check fails, and retries', async () => {
    service.accessChanges.mockRejectedValueOnce(new Error('boom'));
    const fixture = await open();
    fixture.componentInstance.choose('STAKEHOLDERS', true);
    await flush();
    fixture.detectChanges();
    expect(get('restore-access-error')).not.toBeNull();
    expect(submit().disabled).toBe(true);
    get('restore-access-error-retry')!.querySelector('button')!.click();
    await flush();
    fixture.detectChanges();
    expect(submit().disabled).toBe(false);
    fixture.destroy();
  });

  it('shows why a restore was refused and stays open', async () => {
    service.restoreOver.mockResolvedValue({ success: false, error: 'Someone else changed the project' });
    const fixture = await open();
    const restored = vi.fn();
    fixture.componentInstance.restored.subscribe(restored);
    await fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(get('restore-over-error')!.textContent).toContain('Someone else changed the project');
    expect(restored).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('can not be confirmed when the project can not be read', async () => {
    projects.getProject.mockRejectedValue(new Error('boom'));
    const fixture = await open();
    expect(get('restore-over-error')!.textContent).toContain('could not be read');
    expect(submit().disabled).toBe(true);
    fixture.destroy();
  });

  it('cancels, but not while it is restoring', async () => {
    const fixture = await open();
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    const escape = async () => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await flush();
      fixture.detectChanges();
    };
    fixture.componentInstance.working.set(true);
    fixture.componentInstance.cancel();
    await escape();
    expect(cancelled).not.toHaveBeenCalled();
    // Still there, to show how the restore went.
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    fixture.componentInstance.working.set(false);
    await escape();
    expect(cancelled).toHaveBeenCalledOnce();
    fixture.destroy();
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    fixture.componentInstance.choose('STAKEHOLDERS', true);
    await flush();
    fixture.detectChanges();
    await expectNoAxeViolations(document.querySelector('[role="dialog"]') as HTMLElement);
    fixture.destroy();
  });
});
