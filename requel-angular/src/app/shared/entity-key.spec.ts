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
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { vi } from 'vitest';
import { EntityKeyComponent } from './entity-key';
import { expectNoAxeViolations } from './testing/a11y';

describe('EntityKeyComponent (#542)', () => {
  function render(key = 'GO-7Q2K9M') {
    TestBed.configureTestingModule({ imports: [EntityKeyComponent], providers: [provideNoopAnimations()] });
    const fixture = TestBed.createComponent(EntityKeyComponent);
    fixture.componentRef.setInput('key', key);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
    return { fixture, el, q };
  }

  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const originalIsSecureContext = Object.getOwnPropertyDescriptor(window, 'isSecureContext');

  afterEach(() => {
    // Put back what the test replaced, or remove it if jsdom had none.
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
    if (originalIsSecureContext) {
      Object.defineProperty(window, 'isSecureContext', originalIsSecureContext);
    } else {
      delete (window as { isSecureContext?: unknown }).isSecureContext;
    }
  });

  it('shows the key and a copy button named for it', () => {
    const { q } = render();
    expect(q('entity-key-value')!.textContent!.trim()).toBe('GO-7Q2K9M');
    expect(q('entity-key-copy')!.querySelector('button')!.getAttribute('aria-label')).toBe('Copy key GO-7Q2K9M');
    expect(q('entity-key-status')!.textContent!.trim()).toBe('');
  });

  it('copies the key and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    const { fixture, q } = render('SP-2M8RXQ');
    await fixture.componentInstance.copy();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith('SP-2M8RXQ');
    expect(q('entity-key-status')!.textContent!.trim()).toBe('Copied');
  });

  it('has no accessibility violations', async () => {
    const { el } = render();
    await expectNoAxeViolations(el);
  });
});
