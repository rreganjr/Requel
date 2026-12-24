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
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IconTab, IconTabsComponent } from './icon-tabs';
import { expectNoAxeViolations } from './testing/a11y';

@Component({
  standalone: true,
  imports: [IconTabsComponent],
  template: `
    <app-icon-tabs #tabs label="Source" [tabs]="choices" [(value)]="value" />
    <div role="tabpanel" [id]="tabs.panelId" [attr.aria-labelledby]="tabs.tabId(value())">{{ value() }}</div>`,
})
class HostComponent {
  readonly value = signal('b');
  readonly choices: IconTab[] = ['a', 'b', 'c'].map(value =>
    ({ value, label: value.toUpperCase(), icon: 'pi pi-file', testid: 'tab-' + value }));
}

describe('IconTabsComponent (#619)', () => {
  let el: HTMLElement;
  afterEach(() => el.remove());

  function create() {
    const fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    const tab = (v: string) => el.querySelector<HTMLButtonElement>(`[data-testid="tab-${v}"]`)!;
    const press = (v: string, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      tab(v).dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    return { fixture, tab, press };
  }

  it('selects one tab, the only one in the tab order, tied to the panel', () => {
    const { tab } = create();
    expect(el.querySelector('[role=tablist]')!.getAttribute('aria-label')).toBe('Source');
    expect(['a', 'b', 'c'].map(v => tab(v).getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(['a', 'b', 'c'].map(v => tab(v).tabIndex)).toEqual([-1, 0, -1]);
    const panel = el.querySelector('[role=tabpanel]')!;
    expect(tab('b').getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('b').id);
  });

  it('selects on click', () => {
    const { fixture, tab } = create();
    tab('c').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('c');
    expect(tab('c').getAttribute('aria-selected')).toBe('true');
  });

  it('moves and selects with the arrow keys, Home and End, wrapping at the ends', () => {
    const { fixture, tab, press } = create();
    const value = () => fixture.componentInstance.value();
    expect(press('b', 'ArrowRight').defaultPrevented).toBe(true);
    expect([value(), document.activeElement]).toEqual(['c', tab('c')]);
    press('c', 'ArrowRight');
    expect([value(), document.activeElement]).toEqual(['a', tab('a')]);
    press('a', 'ArrowLeft');
    expect(value()).toBe('c');
    press('c', 'Home');
    expect(value()).toBe('a');
    press('a', 'End');
    expect(value()).toBe('c');
  });

  it('leaves other keys alone', () => {
    const { fixture, press } = create();
    expect(press('b', 'ArrowDown').defaultPrevented).toBe(false);
    expect(fixture.componentInstance.value()).toBe('b');
  });

  it('has no axe-core violations', async () => {
    create();
    await expectNoAxeViolations(el);
  });
});
