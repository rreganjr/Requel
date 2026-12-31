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
import { FormGroup } from '@angular/forms';

/**
 * #628: takes what the server has now into a form that has unsaved changes. A field the user left alone
 * gets the new value, so a save doesn't put someone else's change back; one the user changed stays as typed.
 *
 * @param form a flat form of text values, with the fields of `now`
 * @param was  what the fields were when the user started, or when this was last called
 * @returns whether a field that the user changed is now different on the server too
 */
export function rebaseForm(form: FormGroup, was: Readonly<Record<string, string>>, now: Readonly<Record<string, string>>): boolean {
  let clash = false;
  for (const [field, value] of Object.entries(now)) {
    const control = form.get(field);
    if (!control || was[field] === value || control.value === value) continue;
    if (control.value === was[field]) control.setValue(value);
    else clash = true;
  }
  if (Object.entries(now).every(([field, value]) => form.get(field)?.value === value)) form.markAsPristine();
  return clash;
}
