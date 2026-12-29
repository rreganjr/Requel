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
import { AutoFocus } from '@openng/optimus-ui/autofocus';

/**
 * #703: keeps the browser from moving the focus into a page that has just loaded.
 *
 * Optimus UI's AutoFocus directive is on every button and select, and most other form controls. It leaves the
 * `autofocus` attribute off only when its input is `false`, and an input that nobody set is `undefined`. So all of them
 * carried the attribute, the browser focused the first one, and the keyboard started there instead of at "Skip to
 * content". A control that asks for the focus still gets it.
 *
 * Call it once, before the app starts. stray-autofocus.spec.ts fails when Optimus UI no longer needs it.
 */
export function ignoreUnsetAutofocus(): void {
  const check = AutoFocus.prototype.onAfterContentChecked;
  AutoFocus.prototype.onAfterContentChecked = function (this: AutoFocus): void {
    this.autofocus ??= false;
    check.call(this);
  };
}
