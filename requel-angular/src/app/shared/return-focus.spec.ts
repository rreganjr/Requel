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
import { afterConfirmation } from './return-focus';

describe('afterConfirmation (#630)', () => {
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

  afterEach(() => { document.body.innerHTML = ''; });

  it('runs at once when no confirmation is open', () => {
    // What an Optimus UI dialog's host looks like while it is closed.
    document.body.innerHTML = '<p-dialog role="alertdialog"></p-dialog>';
    const then = vi.fn();
    afterConfirmation(then);
    expect(then).toHaveBeenCalledOnce();
  });

  it('waits for a closing confirmation, which can still take the focus back', async () => {
    document.body.innerHTML = '<input><div role="alertdialog" aria-modal="true"><button>Cancel</button></div>';
    const [input, dialog] = [document.querySelector('input')!, document.querySelector('div')!];
    const then = vi.fn(() => { if (document.activeElement === document.body) input.focus(); });
    afterConfirmation(then);
    await frame();
    dialog.querySelector('button')!.focus();
    await frame();
    expect(then).not.toHaveBeenCalled();
    dialog.remove();
    await frame();
    await frame();
    expect(then).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(input);
  });
});
