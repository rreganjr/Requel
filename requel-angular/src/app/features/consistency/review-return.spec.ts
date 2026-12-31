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
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ReviewConsistencyLinkComponent } from './review-consistency-link';
import { REVIEWED_STATE, reviewReturn } from './review-return';

@Component({ imports: [ReviewConsistencyLinkComponent], template: '@if (ready()) { <app-review-consistency-link projectName="P" itemKey="GO-7Q2K9M" /> }' })
class ItemPageComponent {
  readonly ready = signal(true);
}
@Component({ template: '' })
class ReviewPageComponent {}

describe('Going to a consistency review and back (#639)', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'projects/:name/goals/:id', component: ItemPageComponent },
      { path: 'projects/:name/consistency-review', component: ReviewPageComponent }])] });
    router = TestBed.inject(Router);
  });

  it('returns to a page of the same project as it was', () => {
    const from = '/projects/P/use-cases/UC-7Q2K9M?scenario=SC-000001&view=diagram';
    expect(reviewReturn(router, from, 'P')!.toString()).toBe(from);
    expect(reviewReturn(router, '/projects/P', 'P')!.toString()).toBe('/projects/P');
  });

  it.each([null, '', 'goals', 'https://evil.example/projects/P/goals', '//evil.example/projects/P/goals', '/\\evil.example', 'javascript:alert(1)',
    '/projects/Other/goals/1', '/users', '/projects/P/consistency-review?root=GO-1', '/projects/%E0%A4%A/goals',
  ])('is nothing for %s', from => {
    expect(reviewReturn(router, from, 'P')).toBeNull();
  });

  it('takes along the address of the page as it is now', async () => {
    const harness = await RouterTestingHarness.create('/projects/P/goals/1');
    const from = () => new URL(harness.routeNativeElement!.querySelector('a')!.href).searchParams;
    expect(from().get('root')).toBe('GO-7Q2K9M');
    expect(from().get('from')).toBe('/projects/P/goals/1');
    await harness.navigateByUrl('/projects/P/goals/1?tab=related');
    expect(from().get('from')).toBe('/projects/P/goals/1?tab=related');
  });

  it('has the focus again on coming back, once', async () => {
    const harness = await RouterTestingHarness.create();
    document.body.appendChild(harness.fixture.nativeElement);
    history.replaceState({ [REVIEWED_STATE]: true, kept: 1 }, '');
    const page = await harness.navigateByUrl('/projects/P/goals/1', ItemPageComponent);
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(harness.routeNativeElement!.querySelector('a'));
    expect(history.state).toEqual({ kept: 1 });

    (document.activeElement as HTMLElement).blur();
    page.ready.set(false);
    harness.detectChanges();
    page.ready.set(true);
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(document.body);
    history.replaceState(null, '');
  });
});
