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
import { MessageService } from '@openng/optimus-ui/api';
import { AnnouncerService } from '../../core/announcer.service';
import { CommandService } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { MoveElementDialogComponent } from './move-element-dialog';
import { API, CART, PAY, STORE, WEB } from './testing/model-fixture';

describe('MoveElementDialogComponent (#584, #621)', () => {
  const commands = { execute: vi.fn() };
  const projects = { notifyTreeChanged: vi.fn() };
  const announcer = { announce: vi.fn() };

  function dialog(element: typeof WEB) {
    TestBed.configureTestingModule({ imports: [MoveElementDialogComponent], providers: [
      { provide: CommandService, useValue: commands }, { provide: ProjectService, useValue: projects },
      { provide: AnnouncerService, useValue: announcer }, { provide: MessageService, useValue: { add: vi.fn() } }] });
    const fixture = TestBed.createComponent(MoveElementDialogComponent);
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('element', element);
    fixture.componentRef.setInput('elements', [STORE, API, WEB, CART, PAY]);
    const [moved, refused] = [vi.fn(), vi.fn()];
    fixture.componentInstance.moved.subscribe(moved);
    fixture.componentInstance.refused.subscribe(refused);
    fixture.detectChanges();
    fixture.componentInstance.open();
    return { comp: fixture.componentInstance, moved, refused };
  }

  beforeEach(() => { vi.clearAllMocks(); commands.execute.mockResolvedValue({ success: true, entity: null }); });

  it('offers only the parents the rules allow, and moves there', async () => {
    const { comp, moved } = dialog(WEB);
    expect(comp.options()).toEqual([{ label: 'Payment Gateway (System)', value: 5 }]);
    comp.target.set(5);
    await comp.move();
    expect(commands.execute).toHaveBeenCalledWith('MoveSolutionElement', { projectName: 'proj1', solutionElementId: 2, parentId: 5 });
    expect(comp.visible()).toBe(false);
    expect(moved).toHaveBeenCalledOnce();
    expect(projects.notifyTreeChanged).toHaveBeenCalledOnce();
    expect(announcer.announce).toHaveBeenCalledWith('Web App moved to Payment Gateway.');
  });

  it('does nothing until a parent is chosen, and forgets the last one', async () => {
    const { comp } = dialog(CART);
    await comp.move();
    expect(commands.execute).not.toHaveBeenCalled();
    comp.target.set(4);
    comp.open();
    expect(comp.target()).toBeNull();
  });

  it("passes on the server's refusal", async () => {
    commands.execute.mockResolvedValue({ success: false, error: 'API already has a Cart Controller.' });
    const { comp, moved, refused } = dialog(CART);
    comp.target.set(4);
    await comp.move();
    expect(refused).toHaveBeenCalledWith(expect.stringContaining('already has a Cart Controller'));
    expect(moved).not.toHaveBeenCalled();
    expect(comp.moving()).toBe(false);
  });
});
