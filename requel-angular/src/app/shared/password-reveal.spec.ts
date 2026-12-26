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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { PasswordRevealComponent } from './password-reveal';
import { expectNoAxeViolations } from './testing/a11y';

@Component({
  standalone: true,
  imports: [PasswordRevealComponent, ReactiveFormsModule],
  template: `<label for="p">Password</label>
    <app-password-reveal name="new password"><input type="password" id="p" [formControl]="control" /></app-password-reveal>`,
})
class HostComponent { readonly control = new FormControl('secret'); }

describe('PasswordRevealComponent (#642)', () => {
  it('shows and hides what was typed, with a button that says which it does', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    const button = el.querySelector('button')!;
    expect(button.type).toBe('button');
    expect([input.type, button.getAttribute('aria-label')]).toEqual(['password', 'Show new password']);
    button.click();
    fixture.detectChanges();
    expect([input.type, button.getAttribute('aria-label')]).toEqual(['text', 'Hide new password']);
    expect(input.value).toBe('secret');
    await expectNoAxeViolations(el);
    button.click();
    expect(input.type).toBe('password');
  });
});
