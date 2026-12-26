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
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaintenanceComponent } from './maintenance';
import { MaintenanceService } from '../../core/maintenance.service';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';

const RESULT = { projectsScanned: 524, stakeholdersCreated: 377, permissionsGranted: 9801, projectsSkipped: 3 };

describe('MaintenanceComponent', () => {
  let repair: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<MaintenanceComponent>;
  let comp: MaintenanceComponent;
  let el: HTMLElement;

  beforeEach(async () => {
    repair = vi.fn().mockResolvedValue({ success: true, entity: RESULT, error: null });
    TestBed.configureTestingModule({
      imports: [MaintenanceComponent],
      providers: [{ provide: MaintenanceService, useValue: { repairProjectStakeholders: repair } }],
    });
    fixture = TestBed.createComponent(MaintenanceComponent);
    comp = fixture.componentInstance;
    el = fixture.nativeElement;
    await settle();
  });

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = (id: string, root: ParentNode = el) => root.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();
  const button = (id: string, root: ParentNode = el) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"] button`)!;

  async function run(name: string): Promise<void> {
    comp.repairForm.controls.projectName.setValue(name);
    button('repair-run').click();
    await settle();
  }

  async function chooseAll(): Promise<void> {
    comp.repairForm.controls.scope.setValue('all');
    await settle();
    button('repair-run').click();
    await settle();
  }

  it('starts with one project, and nothing to show yet', async () => {
    expect(comp.repairForm.controls.scope.value).toBe('one');
    expect(text('repair-run')).toBe('Run repair');
    expect(el.querySelector('[data-testid="repair-result"]')).toBeNull();
    await expectNoAxeViolations(el);
  });

  it('repairs the project named, without asking', async () => {
    await run('  Imported Project 2  ');
    expect(repair).toHaveBeenCalledTimes(1);
    expect(repair).toHaveBeenCalledWith('Imported Project 2');
    expect(text('repair-result-scope')).toBe('Imported Project 2');
    expect(['repair-scanned', 'repair-created', 'repair-granted', 'repair-skipped'].map(id => text(id))).toEqual(['524', '377', '9801', '3']);
    await expectNoAxeViolations(el);
  });

  /** To the command, no name means every project; a field left blank must never become that. */
  it.each(['', '   '])('never repairs anything for a blank name (%p)', async name => {
    await run(name);
    expect(repair).not.toHaveBeenCalled();
    expect(comp.confirming()).toBe(false);
    expect(text('field-error')).toBe('Enter the name of the project to repair.');
    comp.repairAll();
    expect(repair).not.toHaveBeenCalled();
  });

  it('repairs every project only once that is agreed to', async () => {
    comp.repairForm.controls.projectName.setValue('Left over');
    await chooseAll();
    expect(text('repair-run')).toBe('Review repair');
    expect(repair).not.toHaveBeenCalled();
    const dialog = getOpenDialog()!;
    expect(text('repair-confirm', dialog)).toContain('every project');
    await expectNoAxeViolations(dialog);
    button('repair-all-confirm', dialog).click();
    await settle();
    expect(repair).toHaveBeenCalledTimes(1);
    expect(repair).toHaveBeenCalledWith(null);
    expect(text('repair-result-scope')).toBe('All projects');
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    await chooseAll();
    button('repair-cancel', getOpenDialog()!).click();
    await settle();
    expect(comp.confirming()).toBe(false);
    expect(repair).not.toHaveBeenCalled();
  });

  it('runs once however often it is pressed, and drops the last result', async () => {
    await run('First');
    let answer!: (outcome: unknown) => void;
    repair.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    comp.repairForm.controls.projectName.setValue('Second');
    comp.runRepair();
    comp.runRepair();
    fixture.detectChanges();
    expect(repair).toHaveBeenCalledTimes(2);
    expect(button('repair-run').disabled).toBe(true);
    expect(comp.result()).toBeNull();
    answer({ success: true, entity: RESULT });
    await settle();
    expect(text('repair-result-scope')).toBe('Second');
  });

  it.each([
    ['is refused', () => repair.mockResolvedValue({ success: false, entity: null, error: "No project exists for name 'x'" }), "No project exists for name 'x'"],
    ['throws', () => repair.mockRejectedValue(new Error('boom')), 'Repair failed.'],
  ])('says why near the task when the command %s, and can run again', async (_, fail, message) => {
    fail();
    await run('x');
    expect(text('maintenance-error')).toContain(message);
    expect(comp.result()).toBeNull();
    expect(button('repair-run').disabled).toBe(false);
  });
});
