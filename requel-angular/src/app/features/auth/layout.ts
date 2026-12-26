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
import { Component, computed, DestroyRef, effect, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet, RouterLink } from '@angular/router';
import { listReturn, projectNameOf } from '../../shared/list-return';
import { filter, map } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MenuModule } from '@openng/optimus-ui/menu';
import { ToastModule } from '@openng/optimus-ui/toast';
import { AuthService } from '../../core/auth.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import { AnnouncerService } from '../../core/announcer.service';
import { SidebarNavComponent } from '../../shared/sidebar-nav';
import { BreadcrumbComponent } from '../../shared/breadcrumb';
import { AppearanceMenuComponent } from '../../shared/appearance-menu';
import { MenuItem, MessageService } from '@openng/optimus-ui/api';

/**
 * localStorage key for whether the user has collapsed the whole sidebar (the
 * top-bar toggle). Distinct from `requel_sidebar_groups` (per-group
 * open/closed, owned by the sidebar) and `requel_sidebar_expanded_projects`
 * (the project tree, owned by the sidebar). Three independent concerns.
 */
const SIDEBAR_COLLAPSED_KEY = 'requel_sidebar_collapsed';

function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Below this width the sidebar starts collapsed and collapses when the window narrows past it
 * (#390), so a phone-width window isn't left with ~100px for the page.
 */
const NARROW_QUERY = '(max-width: 767.98px)';

function narrowQuery(): MediaQueryList | null {
  try {
    return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW_QUERY) : null;
  } catch {
    return null;
  }
}

function persistSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  } catch {
    // Storage may be unavailable (private mode, quota). The collapse state is
    // a UX nicety, not data - drop the persistence silently.
  }
}

/**
 * Main application layout: top bar (back + breadcrumb region on the left;
 * search / account / sidebar-toggle on the right) over a collapsible sidebar
 * and the main content canvas. See doc/work/2.0/128-154-app-shell-plan.md.
 *
 * The breadcrumb region hosts <app-breadcrumb>, which builds the trail from the
 * current URL. Project and section labels are dynamic; resolving an artifact's
 * name by id (vs. its type label) is the #128 resolver step.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, ButtonModule, MenuModule, ToastModule, SidebarNavComponent, BreadcrumbComponent, AppearanceMenuComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="layout" [class.sidebar-collapsed]="sidebarCollapsed()">
      <header class="app-header">
        <div class="header-left">
          <button type="button" class="icon-btn sidebar-toggle"
                  [attr.aria-expanded]="!sidebarCollapsed()"
                  aria-controls="app-sidebar"
                  [attr.aria-label]="sidebarCollapsed() ? 'Show sidebar' : 'Hide sidebar'"
                  data-testid="sidebar-toggle"
                  (click)="toggleSidebar()">
            <i class="pi pi-bars" aria-hidden="true"></i>
          </button>
          <a routerLink="/" class="header-brand" data-testid="header-brand">
            <img src="images/logo_robot.png" alt="" class="header-logo" />
            <span class="header-title">REQUEL</span>
          </a>
          @if (showBack()) {
            <!-- Distinct a11y name from the editors' own "Back" buttons (back to
                 list) - this is browser-history back. Keeps getByRole name:'Back'
                 unambiguous for AT and e2e. -->
            <button type="button" class="icon-btn back-btn"
                    aria-label="Go to previous page" data-testid="back-button"
                    (click)="goBack()">
              <i class="pi pi-arrow-left" aria-hidden="true"></i>
            </button>
          }
          <div class="breadcrumb-region" data-testid="breadcrumb-region">
            <app-breadcrumb />
          </div>
        </div>

        <div class="header-right">
          @if (projectSearch(); as search) {
            <!-- #632: on every page of a project; from one of its lists it brings a way back. -->
            <a class="header-search" [routerLink]="search.link" [queryParams]="search.queryParams"
               [class.active]="search.active" [attr.aria-current]="search.active ? 'page' : null"
               aria-label="Search project" title="Search project" data-testid="header-search">
              <i class="pi pi-search" aria-hidden="true"></i>
              <span class="header-search-label">Search project</span>
            </a>
          }
          <app-appearance-menu />
          <!-- #641: named for who is signed in, as the approved pages show it. -->
          <p-button [text]="true" icon="pi pi-chevron-down" iconPos="right" [label]="accountName()"
                    [ariaLabel]="accountName() + ', account menu'" class="account-trigger" data-testid="account-menu"
                    (onClick)="accountMenu.toggle($event)" />
          <p-menu #accountMenu [model]="accountMenuItems" [popup]="true" />
        </div>
      </header>

      <div class="layout-body">
        <aside id="app-sidebar" class="sidebar" [hidden]="sidebarCollapsed()">
          <app-sidebar-nav />
        </aside>
        <main id="main-content" class="main-content" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [`
    .skip-link {
      position: absolute;
      left: 0.5rem;
      top: -3rem;
      z-index: 1100;
      padding: 0.5rem 1rem;
      background: var(--rq-header-bg);
      color: var(--rq-header-fg);
      border-radius: 0 0 var(--rq-radius-sm) var(--rq-radius-sm);
      text-decoration: none;
      transition: top 0.15s ease-in-out;
    }
    .skip-link:focus {
      top: 0;
    }

    /* #609: the shell is fixed to the viewport, so the document itself never scrolls (it was
       about 24px taller than the window): only main-content scrolls, and an open dropdown, which
       closes when anything around it scrolls, isn't closed by a scroll of the page. */
    :host {
      display: block;
      position: fixed;
      inset: 0;
    }

    .layout {
      display: flex;
      flex-direction: column;
      /* Fixed to the viewport so the shell (header + sidebar) stays put and the
         main content area owns the scroll — the bounded height an opt-in fill
         page needs to scroll its own body instead of growing the page (#221). */
      height: 100%;
    }

    .app-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      height: 48px;
      padding: 0 1rem;
      background: var(--rq-header-bg);
      color: var(--rq-header-fg);
      flex-shrink: 0;
    }

    .header-left,
    .header-right {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
    }

    .header-left { flex: 1; }

    .breadcrumb-region {
      display: flex;
      align-items: center;
      min-width: 0;
      overflow: hidden;
    }
    /* #519: below the sidebar's collapse point the trail has room for a few characters per
       crumb ("› u… › P…"), which reads as noise. The page title and the back button carry
       the location there. */
    @media (max-width: 767.98px) {
      .breadcrumb-region { display: none; }
    }

    .header-brand {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      text-decoration: none;
      color: var(--rq-header-fg);
    }

    .header-logo {
      height: 32px;
    }

    .header-title {
      font-weight: 700;
      font-size: 1.25rem;
      letter-spacing: 0.05em;
    }

    .header-search {
      display: inline-flex;
      align-items: center;
      gap: var(--rq-space-2);
      height: 32px;
      padding: 0 var(--rq-space-3);
      border: 1px solid color-mix(in srgb, var(--rq-header-fg) 45%, transparent);
      border-radius: var(--rq-radius-md);
      background: var(--rq-header-hover-bg);
      color: var(--rq-header-fg);
      font-weight: var(--rq-font-weight-semibold);
      text-decoration: none;
      white-space: nowrap;
    }
    .header-search:hover { border-color: var(--rq-header-fg); }
    .header-search.active { background: var(--rq-header-fg); color: var(--rq-header-bg); }
    .header-search:focus-visible { outline: 2px solid var(--rq-header-fg); outline-offset: 2px; }
    @media (max-width: 767.98px) {
      .header-search { width: 32px; padding: 0; justify-content: center; }
      .header-search-label { display: none; }
    }

    /* .icon-btn, the bar's icon buttons, is in global styles.scss: the appearance menu has one too. */

    /* .account-trigger .p-button color lives in global styles.scss (#126). */

    .layout-body {
      display: flex;
      flex: 1;
      overflow: hidden;
    }

    /* .sidebar's display: flex would otherwise beat the hidden attribute (#390). */
    .sidebar[hidden] {
      display: none;
    }

    .sidebar {
      width: 280px;
      flex-shrink: 0;
      /* A fixed-height flex column so each nav group scrolls its own body
         instead of the whole sidebar scrolling (#224). */
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-right: 1px solid var(--p-surface-200);
      background: var(--p-surface-0);
    }

    .main-content {
      flex: 1;
      min-height: 0;
      /* A flex column so an opt-in fill page (e.g. a scrollable list, #221) can
         claim the height and scroll its own body. A single non-fill child keeps
         its natural height and this container still scrolls it when tall. */
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      /* A variable for what sticks to the top of this scroller, over its padding (rq-form-head). */
      --rq-content-pad: 1.5rem;
      padding: var(--rq-content-pad);
      /* Light blue-gray canvas; list/editor content sits on white cards. */
      background: var(--rq-canvas-bg);
    }
  `]
})
export class LayoutComponent implements OnInit {

  private readonly authService: AuthService;
  private readonly eventStreamService: EventStreamService;
  // Injected as fields rather than constructor params: the shell's constructor is long and these
  // two exist only to serve the permission listener below (issue #276).
  private readonly permissionService = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly announcer: AnnouncerService;
  private readonly location: Location;
  private readonly router: Router;

  /** Narrow windows start collapsed (#390); otherwise the stored preference. */
  readonly sidebarCollapsed = signal<boolean>((narrowQuery()?.matches ?? false) || loadSidebarCollapsed());

  /** Current URL, tracked so the back button hides at the shell root. */
  private readonly currentUrl;
  readonly showBack;

  /** #632: the search link of the project this page is in, or null outside one. */
  readonly projectSearch = computed(() => {
    const url = this.currentUrl();
    const projectName = projectNameOf(this.router, url);
    if (projectName == null) return null;
    const link = ['/projects', projectName, 'search'];
    const tree = this.router.parseUrl(url);
    const active = this.router.serializeUrl(this.router.createUrlTree(link)) === url.split(/[?#]/)[0];
    return {
      link, active,
      queryParams: active ? tree.queryParams : listReturn(this.router, url, projectName) ? { from: url } : {},
    };
  });

  readonly accountName = computed(() => {
    const user = this.authService.user();
    return user?.name || user?.username || 'Account';
  });

  readonly accountMenuItems: MenuItem[] = [
    { label: 'My account', icon: 'pi pi-user', routerLink: '/account' },
    { separator: true },
    { label: 'Sign out', icon: 'pi pi-sign-out', command: () => this.authService.logout() },
  ];

  constructor(
    authService: AuthService,
    eventStreamService: EventStreamService,
    location: Location,
    router: Router,
    announcer: AnnouncerService
  ) {
    this.authService = authService;
    this.eventStreamService = eventStreamService;
    this.location = location;
    this.router = router;
    this.announcer = announcer;

    // #140/#145: announce SSE connection transitions politely, using the richer
    // connection-state model so the cause is clear. Skips the initial
    // establishment; 'closed' stays silent (a transient blip before a retry).
    let prevState = this.eventStreamService.connectionState();
    let wasInterrupted = false;
    effect(() => {
      const state = this.eventStreamService.connectionState();
      if (state === prevState) return;
      prevState = state;
      if (state === 'degraded') {
        this.announcer.announce('Live updates interrupted. Reconnecting.');
        wasInterrupted = true;
      } else if (state === 'expired') {
        this.announcer.announce('Session expired. Please sign in again.');
        wasInterrupted = false;
      } else if (state === 'open' && wasInterrupted) {
        this.announcer.announce('Live updates restored.');
        wasInterrupted = false;
      }
    });

    this.currentUrl = toSignal(
      this.router.events.pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        map(() => this.router.url)
      ),
      { initialValue: this.router.url }
    );
    // Hide back at the shell root ('/' dashboard); show it everywhere else.
    this.showBack = computed(() => {
      const url = this.currentUrl();
      return url !== '/' && url !== '';
    });
  }

  ngOnInit(): void {
    this.watchNarrowWindow();
    // Open SSE connection, subscribed to the project broadcast channel so the
    // sidebar can reload counts whenever any project-scoped command completes,
    // and to the permission broadcast (#276) so a grant or revoke made by
    // another user reaches this session without a reload.
    this.eventStreamService.connect(['Project:0', 'Permissions:0']);

    // #276: the shell owns this rather than any one screen, because the person whose permissions
    // changed is usually not the person who changed them and may be looking at anything. The event
    // carries no permission data — it only says "re-fetch" — so the service asks the server what
    // this user may do now, and every control derived from that signal follows.
    this.eventStreamService.events$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(envelope => {
        if (envelope.targetType === 'Permissions') {
          void this.permissionService.refresh();
        }
      });
  }

  toggleSidebar(): void {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    // A toggle on a narrow window is for now only; the wide-screen preference stays (#390).
    if (!(narrowQuery()?.matches ?? false)) {
      persistSidebarCollapsed(next);
    }
  }

  /**
   * #390: collapse when the window narrows past the breakpoint, and go back to the stored
   * preference when it widens again.
   */
  private watchNarrowWindow(): void {
    const query = narrowQuery();
    if (!query) {
      return;
    }
    const onChange = (event: MediaQueryListEvent) =>
      this.sidebarCollapsed.set(event.matches || loadSidebarCollapsed());
    query.addEventListener('change', onChange);
    this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
  }

  goBack(): void {
    this.location.back();
  }
}
