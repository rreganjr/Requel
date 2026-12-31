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
import { Injector, afterNextRender } from '@angular/core';

/**
 * #636: puts the focus on `target` after the next render, when what had it is gone or was disabled meanwhile, as a
 * button is while its action runs. Focus that is somewhere else by then stays there.
 */
export function returnFocus(target: () => HTMLElement | null | undefined, injector: Injector): void {
  afterNextRender(() => {
    if (!document.activeElement || document.activeElement === document.body) target()?.focus();
  }, { injector });
}

/**
 * #630: runs `then` once no confirmation is on the page; right away when there is none. Optimus UI moves the focus into
 * a dialog 150 ms after it has opened, even one that was answered by then and is closing, so focus given to the page
 * before the dialog is gone can be taken back and lost with it.
 */
export function afterConfirmation(then: () => void): void {
  if (document.querySelector('[role="alertdialog"][aria-modal]')) requestAnimationFrame(() => afterConfirmation(then));
  else then();
}
