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
import { SettingRowComponent, SettingState } from './setting-row';
import { expectNoAxeViolations } from './testing/a11y';

describe('SettingRowComponent (#638)', () => {
  function render(over: { on?: boolean; disabled?: boolean; state?: SettingState | null; error?: string | null } = {}) {
    TestBed.configureTestingModule({ imports: [SettingRowComponent] });
    const fixture = TestBed.createComponent(SettingRowComponent);
    const set = (name: string, value: unknown) => fixture.componentRef.setInput(name, value);
    set('inputId', 'spelling');
    set('label', 'Spelling');
    set('description', 'Flags words.');
    set('testid', 'row');
    set('on', over.on ?? true);
    set('disabled', over.disabled ?? false);
    set('state', over.state ?? null);
    set('error', over.error ?? null);
    const toggled = vi.fn();
    fixture.componentInstance.toggled.subscribe(toggled);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, toggled, input: el.querySelector('input') as HTMLInputElement };
  }

  it('is a labelled switch with its state in words, and has no axe violations', async () => {
    const { el, input } = render();
    expect((el.querySelector('label') as HTMLLabelElement).htmlFor).toBe(input.id);
    expect(el.querySelector('.value')?.textContent).toBe('On');
    await expectNoAxeViolations(el);
  });

  it('asks the host to change it', () => {
    const { input, toggled } = render({ on: false });
    input.click();
    expect(input.checked).toBe(true);
    expect(toggled).toHaveBeenCalledWith(true);
  });

  it('keeps the focus and ignores the switch while it saves', async () => {
    const { fixture, input, toggled, el } = render({ state: 'saving' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(false);
    input.click();
    expect(input.checked).toBe(true);
    expect(toggled).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="row-state"]')?.textContent).toBe('Saving…');
  });

  it('says that it was saved, or why it was not', () => {
    expect(render({ state: 'saved' }).el.querySelector('[data-testid="row-state"]')?.textContent).toBe('Saved');
    TestBed.resetTestingModule();
    const { el } = render({ state: 'failed', error: 'Not allowed' });
    expect(el.querySelector('[role="alert"]')?.textContent).toBe('Not allowed');
    expect(el.querySelector('[data-testid="row-state"]')?.textContent).toBe('');
  });

  it('cannot be switched by someone who may not', () => {
    expect(render({ disabled: true }).input.disabled).toBe(true);
  });
});
