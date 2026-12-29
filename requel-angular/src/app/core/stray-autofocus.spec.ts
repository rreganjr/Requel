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
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { AutoFocus } from '@openng/optimus-ui/autofocus';
import { Button } from '@openng/optimus-ui/button';
import { Select } from '@openng/optimus-ui/select';
import { ignoreUnsetAutofocus } from './stray-autofocus';

@Component({
  imports: [Button, FormsModule, Select],
  template: `
    <p-button label="Plain" />
    <p-button label="Asks" [autofocus]="true" />
    <p-button label="Doesn't" [autofocus]="false" />
    <p-select [options]="[]" [(ngModel)]="picked" />
  `,
})
class ControlsComponent {
  picked = null;
}

describe('ignoreUnsetAutofocus', () => {
  const original = AutoFocus.prototype.onAfterContentChecked;

  afterEach(() => {
    AutoFocus.prototype.onAfterContentChecked = original;
    vi.restoreAllMocks();
  });

  /** The text of each control that has the attribute, or its tag when it has none. */
  function marked(): string[] {
    const fixture = TestBed.createComponent(ControlsComponent);
    fixture.detectChanges();
    const all = (fixture.nativeElement as HTMLElement).querySelectorAll('[autofocus]:not(p-button)');
    return Array.from(all, control => control.textContent?.trim() || control.tagName);
  }

  it('leaves the attribute only on a control that asks for the focus, which gets it', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => undefined);
    ignoreUnsetAutofocus();
    expect(marked()).toEqual(['Asks']);
    // The directive moves the focus in a timer.
    await new Promise(resolve => setTimeout(resolve));
    expect(focus.mock.contexts.map(control => (control as HTMLElement).textContent?.trim())).toContain('Asks');
  });

  it('is still needed: Optimus UI marks the controls that say nothing', () => {
    expect(marked()).toContain('Plain');
  });
});
