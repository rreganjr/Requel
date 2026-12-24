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
import { ChoiceCard, ChoiceCardsComponent } from './choice-cards';
import { expectNoAxeViolations } from './testing/a11y';

@Component({
  standalone: true,
  imports: [ChoiceCardsComponent],
  template: `<app-choice-cards legend="Start from" [options]="options" [(value)]="value" />`,
})
class HostComponent {
  readonly value = signal<string | null>('empty');
  readonly options: ChoiceCard[] = [
    { value: 'empty', label: 'Empty project', hint: 'Add requirements yourself.', icon: 'pi pi-folder', testid: 'c-empty' },
    { value: 'idea', label: 'Idea', hint: 'Describe an idea.', icon: 'pi pi-lightbulb', testid: 'c-idea' },
    { value: 'domain', label: 'Domain', hint: 'None is loaded.', icon: 'pi pi-box', testid: 'c-domain', disabled: true },
  ];
}

describe('ChoiceCardsComponent (#619)', () => {
  function create() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const radio = (id: string) => el.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;
    return { fixture, el, radio };
  }

  it('is a named group of radio buttons with the value checked', () => {
    const { el, radio } = create();
    expect(el.querySelector('legend')!.textContent).toBe('Start from');
    expect([radio('c-empty').checked, radio('c-idea').checked]).toEqual([true, false]);
    expect(new Set([...el.querySelectorAll('input')].map(i => i.name)).size).toBe(1);
    expect(el.querySelector('#' + radio('c-idea').getAttribute('aria-describedby'))!.textContent).toBe('Describe an idea.');
  });

  it('sends a choice to the page and follows the page', () => {
    const { fixture, el, radio } = create();
    radio('c-idea').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('idea');
    expect(el.querySelectorAll('.choice.checked').length).toBe(1);
    fixture.componentInstance.value.set('empty');
    fixture.detectChanges();
    expect([radio('c-empty').checked, radio('c-idea').checked]).toEqual([true, false]);
  });

  it('does not let a disabled card be chosen', () => {
    const { fixture, radio } = create();
    radio('c-domain').click();
    expect(fixture.componentInstance.value()).toBe('empty');
  });

  it('keeps two groups on one page apart', () => {
    const name = (c: ReturnType<typeof create>) => c.radio('c-empty').name;
    expect(name(create())).not.toBe(name(create()));
  });

  it('has no axe-core violations', async () => {
    await expectNoAxeViolations(create().el);
  });
});
