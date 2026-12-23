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
import { provideRouter } from '@angular/router';
import { ListNoMatchComponent } from './list-no-match';
import { expectNoAxeViolations } from './testing/a11y';

describe('ListNoMatchComponent (#632) — axe a11y baseline', () => {
  it.each([['offline', true], ['x', false], ['', true]])('has no axe violations for the text "%s"', async (query, filtered) => {
    TestBed.configureTestingModule({ imports: [ListNoMatchComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ListNoMatchComponent);
    fixture.componentRef.setInput('query', query);
    fixture.componentRef.setInput('filtered', filtered);
    fixture.componentRef.setInput('noun', ['goal', 'goals']);
    fixture.componentRef.setInput('projectName', 'Acme');
    fixture.componentRef.setInput('from', '/projects/Acme/goals');
    fixture.detectChanges();
    await expectNoAxeViolations(fixture.nativeElement);
  });
});
