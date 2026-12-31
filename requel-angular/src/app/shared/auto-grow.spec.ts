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
import { AutoGrowDirective } from './auto-grow';

@Component({
  standalone: true,
  imports: [AutoGrowDirective, ReactiveFormsModule],
  template: `<div class="scroller" style="overflow-y: auto; height: 50px">
    <textarea appAutoGrow [formControl]="text"></textarea><button>Save</button></div>`,
})
class HostComponent {
  readonly text = new FormControl('one line');
}

const flush = () => new Promise(r => setTimeout(r, 0));

describe('AutoGrowDirective (#609)', () => {
  async function open() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await flush();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const directive = fixture.debugElement.query(d => d.nativeElement === textarea).injector.get(AutoGrowDirective);
    return { fixture, textarea, directive };
  }

  it('sizes itself once the form control has its value', async () => {
    const { textarea } = await open();
    expect(textarea.style.height).toMatch(/px$/);
  });

  it('does not resize on change detection when the value is the same', async () => {
    const { fixture, textarea } = await open();
    textarea.style.height = '123px';
    fixture.detectChanges();
    await flush();
    expect(textarea.style.height).toBe('123px');
  });

  it('resizes when the value changes, typed or set, and keeps the scroll position', async () => {
    const { fixture, textarea } = await open();
    const scroller = fixture.nativeElement.querySelector('.scroller') as HTMLElement;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 500 });
    scroller.scrollTop = 40;
    textarea.style.height = '123px';
    fixture.componentInstance.text.setValue('one line\ntwo lines');
    await flush();
    expect(textarea.style.height).not.toBe('123px');
    expect(scroller.scrollTop).toBe(40);

    textarea.style.height = '77px';
    textarea.value = 'typed';
    textarea.dispatchEvent(new Event('input'));
    expect(textarea.style.height).not.toBe('77px');
  });

  it('#626: leaves a hidden textarea alone, and measures it when it is shown again', async () => {
    const observed: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { observed.push(callback); }
      observe = vi.fn();
      disconnect = vi.fn();
    });
    try {
      const { fixture, textarea } = await open();
      let width = 400;
      Object.defineProperty(textarea, 'offsetWidth', { configurable: true, get: () => width });
      textarea.checkVisibility = () => width > 0;
      Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => width ? 480 : 0 });
      const shown = async () => { observed.forEach(callback => callback()); await new Promise(r => requestAnimationFrame(r)); };
      await shown();
      expect(textarea.style.height).toBe('480px');

      width = 0;
      fixture.componentInstance.text.setValue('changed while hidden');
      await flush();
      expect(textarea.style.height).toBe('480px');

      // As wide as before, with more text.
      width = 400;
      Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => 640 });
      await shown();
      expect(textarea.style.height).toBe('640px');

      // Narrower, with the same text on more lines.
      width = 300;
      Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => 800 });
      await shown();
      expect(textarea.style.height).toBe('800px');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
