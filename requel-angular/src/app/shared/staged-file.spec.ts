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
import { StagedFileComponent } from './staged-file';
import { expectNoAxeViolations } from './testing/a11y';

describe('StagedFileComponent (#619)', () => {
  function create(file: File | null) {
    const fixture = TestBed.createComponent(StagedFileComponent);
    fixture.componentRef.setInput('file', file);
    fixture.componentRef.setInput('note', 'Ready to extract');
    fixture.componentRef.setInput('limits', '.md, up to 10 MB.');
    fixture.componentRef.setInput('accept', '.md');
    fixture.componentRef.setInput('buttonTestid', 'pick');
    fixture.componentRef.setInput('inputTestid', 'pick-input');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, at: (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)! };
  }

  it('asks for a file and says what is taken when none is chosen', () => {
    const { el, at } = create(null);
    expect(at('staged-file-name').textContent).toBe('No file selected');
    expect(at('pick').textContent).toContain('Choose a file');
    expect(el.textContent).toContain('.md, up to 10 MB.');
    expect((at('pick-input') as HTMLInputElement).accept).toBe('.md');
  });

  it('names the chosen file, with the note, the limits and a way to change it', () => {
    const { el, at } = create(new File(['x'], 'Borrowing policy.md'));
    expect(at('staged-file-name').textContent).toBe('Borrowing policy.md');
    expect(el.textContent).toContain('Ready to extract');
    expect(el.textContent).toContain('.md, up to 10 MB.');
    expect(at('pick').textContent).toContain('Change file');
  });

  it('hands a picked file to the page', () => {
    const { fixture, at } = create(null);
    const picked: File[] = [];
    fixture.componentInstance.fileSelected.subscribe(f => picked.push(f));
    const file = new File(['x'], 'a.md');
    const input = at('pick-input') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    expect(picked).toEqual([file]);
  });

  it('has no axe-core violations, empty or with a file', async () => {
    await expectNoAxeViolations(create(null).el);
    await expectNoAxeViolations(create(new File(['x'], 'a.md')).el);
  });
});
