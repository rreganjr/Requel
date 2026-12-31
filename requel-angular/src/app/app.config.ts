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
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, TitleStrategy, withNavigationErrorHandler } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideOptimus } from '@openng/optimus-ui/config';
import { RequelPreset } from './theme/requel-preset';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { RequelTitleStrategy } from './core/requel-title-strategy';
import { reloadOnStaleChunk } from './core/stale-chunk-reload';
import { ignoreUnsetAutofocus } from './core/stray-autofocus';

ignoreUnsetAutofocus();

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // #400: a tab left open across an upgrade reloads into the new build instead of failing.
    provideRouter(routes, withNavigationErrorHandler(error => { reloadOnStaleChunk(error); })),
    // #643: Angular 22 defaults HttpClient to fetch; stay on XHR so requests behave as before.
    provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
    { provide: TitleStrategy, useClass: RequelTitleStrategy },
    provideOptimus({
      theme: {
        preset: RequelPreset,
        // Dark-mode hook only: the Requel dark token set is deferred to #159 (N6).
        // Toggling `.rq-dark` on a root element activates dark mode when authored.
        options: { darkModeSelector: '.rq-dark' }
      },
      // #519: p-confirmdialog binds role="alertdialog" on its p-dialog as a static attribute,
      // so the empty host element carries the role even when nothing is open, and axe reports
      // an unnamed dialog on every page that mounts one. The open dialog's own container
      // carries the role and its aria-labelledby; the host never needs one.
      pt: { dialog: { host: { role: null } } },
      // #609: every dropdown's list attaches to the body. Inside main-content, opening one (or
      // moving through its options with the keyboard) could scroll main-content a few pixels,
      // and an overlay closes on any scroll around it, before an option could be chosen.
      overlayAppendTo: 'body'
    })
  ]
};
