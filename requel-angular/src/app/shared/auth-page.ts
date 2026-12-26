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
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AppCardComponent } from './app-card';

/**
 * #642: the frame of the pages outside the signed-in app, `/login` and `/change-password`: the Requel bar
 * and one card with the page's title and form. What comes under the card goes in the `[below]` slot.
 *
 * It is as tall as its content and the page scrolls, so the whole form can be reached with an on-screen
 * keyboard open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-auth-page',
  standalone: true,
  imports: [AppCardComponent],
  template: `
    <header class="bar">
      <img src="images/logo_robot.png" alt="" />
      <span>REQUEL</span>
    </header>
    <main>
      <app-card>
        <h1 class="rq-page-title">{{ title() }}</h1>
        @if (lead()) { <p class="lead" [attr.data-testid]="leadTestid()">{{ lead() }}</p> }
        <ng-content />
      </app-card>
      <ng-content select="[below]" />
    </main>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; min-height: 100dvh; background: var(--rq-canvas-bg); }
    .bar { display: flex; align-items: center; gap: var(--rq-space-2); flex: none; height: 56px; padding: 0 var(--rq-space-8);
      background: var(--rq-header-bg); color: var(--rq-header-fg); font-size: 1.125rem; font-weight: 700; letter-spacing: 0.08em; }
    .bar img { height: 28px; }
    main { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; box-sizing: border-box;
      padding: var(--rq-space-8) var(--rq-space-4); }
    app-card { width: 100%; max-width: 28rem; --rq-card-pad: var(--rq-space-8); --rq-card-radius: 12px;
      --rq-text-page-title-size: 2.25rem; --rq-text-page-title-line: 1.1;
      /* Taller controls than in the app's own forms, for a page that is often on a phone. */
      --p-inputtext-padding-y: 0.7rem; --p-button-padding-y: 0.7rem;
      /* The page is only a form, so which field has the focus is plain to see. */
      --p-inputtext-focus-ring-width: 2px; --p-inputtext-focus-ring-style: solid; --p-inputtext-focus-ring-offset: 1px;
      --p-inputtext-focus-ring-color: color-mix(in srgb, var(--p-primary-color) 70%, transparent); }
    h1 { margin: 0 0 var(--rq-space-4); letter-spacing: -0.04em; }
    .lead { margin: calc(-1 * var(--rq-space-2)) 0 var(--rq-space-4); color: var(--p-text-secondary-color); }
    @media (max-width: 40rem), (max-height: 40rem) {
      main { justify-content: flex-start; }
      .bar { padding: 0 var(--rq-space-4); }
      app-card { --rq-card-pad: var(--rq-space-6); --rq-text-page-title-size: 2rem; }
    }
  `],
})
export class AuthPageComponent {
  /** The page's only heading. */
  readonly title = input.required<string>();
  /** A line under it that says why the user is here. */
  readonly lead = input<string | null>(null);
  readonly leadTestid = input('auth-lead');
}

/**
 * Whether opening a page may put the cursor in its first field: with a mouse or a trackpad, but not on a
 * phone or a tablet, where that would bring up the keyboard before the user has seen the page.
 */
export function focusOnOpen(): boolean {
  return typeof matchMedia !== 'function' || !matchMedia('(pointer: coarse)').matches;
}
