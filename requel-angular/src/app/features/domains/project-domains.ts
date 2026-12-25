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
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DomainService } from '../../core/domain.service';
import { PermissionService } from '../../core/permission.service';
import { AddDomainResultDto, DomainSummaryDto, ProjectDomainDto } from '../../models/domain';
import { AppTagComponent } from '../../shared/app-tag';
import { ErrorStateComponent } from '../../shared/error-state';
import { ListPageComponent } from '../../shared/list-page';
import { LoadingStateComponent } from '../../shared/loading-state';
import { DomainCountsComponent } from './domain-counts';
import { DomainOutcomeComponent } from './domain-outcome';
import { DomainUpdateDialogComponent } from './domain-update-dialog';

/** A domain the project has, with what the server has of it. */
interface AppliedRow extends ProjectDomainDto {
  description: string | null;
  /** The server has a later version. */
  newer: boolean;
  /** Why there is nothing to update to, when that isn't because it is up to date. */
  problem: string | null;
}

/**
 * #644: the domains of a project, at /projects/:name/domains, opened from Project tools: the ones it has,
 * each with its version and any later one to review, and the ones it could add, each to preview first.
 * Adding and updating need Annotation[Edit], and Edit on what the domain adds, which the server checks.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-domains',
  standalone: true,
  imports: [ListPageComponent, ErrorStateComponent, LoadingStateComponent, AppTagComponent, DomainCountsComponent, DomainOutcomeComponent,
    DomainUpdateDialogComponent, RouterLink, ButtonModule],
  template: `
    <app-list-page title="Project Domains" layout="open" [showSearch]="false" data-testid="project-domains"
                   [description]="'The domains applied to ' + projectName() + ', and the ones you could add.'">
      <a before class="rq-action-link back" [routerLink]="['/projects', projectName()]" data-testid="project-domains-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Project overview
      </a>
      @if (outcome(); as result) {
        @for (r of [result]; track r) { <app-domain-outcome [projectName]="projectName()" [result]="r" /> }
      }
      @if (loadError(); as message) {
        <app-error-state [message]="message" (retry)="load()" testid="project-domains-error" />
      } @else if (!loaded()) {
        <app-loading-state label="Loading the project's domains…" testid="project-domains-loading" [lines]="6" />
      }
      @if (loaded()) {
        <section aria-labelledby="applied-title">
          <h2 id="applied-title" class="rq-heading">Added to this project</h2>
          @if (applied().length > 0) {
            <ul class="rq-panel">
              @for (d of applied(); track d.key) {
                <li class="row" [attr.data-testid]="'project-domain-' + d.key">
                  <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-box"></i></span>
                  <div class="text">
                    <div class="name">
                      @if (d.loadedVersion !== null) {
                        <a class="rq-item-link" [routerLink]="['/projects', projectName(), 'domains', d.key]">{{ d.name }}</a>
                      } @else { <strong>{{ d.name }}</strong> }
                      <app-tag tone="neutral" [label]="'Version ' + d.version + ' applied'" />
                      @if (d.newer) {
                        <app-tag tone="primary" [label]="'Version ' + d.loadedVersion + ' available'"
                                 [attr.data-testid]="'project-domain-available-' + d.key" />
                      }
                    </div>
                    @if (d.description) { <p>{{ d.description }}</p> }
                    @if (d.problem) { <p [attr.data-testid]="'project-domain-problem-' + d.key">{{ d.problem }}</p> }
                  </div>
                  @if (d.newer && !d.hidden && canAdd()) {
                    <p-button label="Review update" icon="pi pi-arrow-right" iconPos="right" [outlined]="true"
                              [ariaLabel]="'Review update: ' + d.name" [attr.data-testid]="'project-domain-review-' + d.key"
                              (onClick)="reviewing.set(d)" />
                  }
                </li>
              }
            </ul>
          } @else { <p class="none" data-testid="project-domains-none">No domains have been added.</p> }
        </section>
        <section aria-labelledby="available-title">
          <h2 id="available-title" class="rq-heading">Available to add</h2>
          @if (available().length > 0) {
            <ul class="rq-panel">
              @for (d of available(); track d.key) {
                <li class="row" [attr.data-testid]="'project-domain-' + d.key">
                  <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-box"></i></span>
                  <div class="text">
                    <div class="name"><strong>{{ d.name }}</strong> <app-tag tone="neutral" [label]="'Version ' + d.version" /></div>
                    @if (d.description) { <p>{{ d.description }}</p> }
                    <app-domain-counts [domain]="d" />
                  </div>
                  <a class="p-button p-button-outlined" [routerLink]="['/projects', projectName(), 'domains', d.key]"
                     [attr.aria-label]="'Preview domain: ' + d.name" [attr.data-testid]="'project-domain-preview-' + d.key">
                    Preview domain <i class="pi pi-arrow-right" aria-hidden="true"></i>
                  </a>
                </li>
              }
            </ul>
          } @else {
            <p class="none" data-testid="project-domains-none-available">{{ applied().length > 0
              ? 'There are no other domains on this server.' : 'This server has no domains to add.' }}</p>
          }
        </section>
      }
    </app-list-page>
    @if (reviewing(); as d) {
      <app-domain-update-dialog [projectName]="projectName()" [domain]="d" (cancelled)="closeReview()" (updated)="onUpdated($event)" />
    }
  `,
  styles: [`
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .back { margin-bottom: var(--rq-space-3); }
    section { margin-bottom: var(--rq-space-6); }
    section > .rq-heading { margin-bottom: var(--rq-space-3); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-4); }
    .row + .row { border-top: 1px solid var(--rq-card-border); }
    .text { flex: 1 1 16rem; min-width: 0; display: flex; flex-direction: column; gap: var(--rq-space-1); overflow-wrap: anywhere; }
    .text p, .none { color: var(--p-text-secondary-color); }
    .name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); }
  `],
})
export class ProjectDomainsComponent {
  private readonly service = inject(DomainService);
  private readonly permissions = inject(PermissionService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projectName = signal('');
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  private readonly projectDomains = signal<ProjectDomainDto[]>([]);
  private readonly catalog = signal<DomainSummaryDto[]>([]);
  /** The domain whose update is being reviewed. */
  readonly reviewing = signal<ProjectDomainDto | null>(null);
  readonly outcome = signal<AddDomainResultDto | null>(null);
  /** Only the answer to the last read counts. */
  private latest = 0;

  /** The permissions read are this project's; the service keeps the last project's until then. */
  private readonly permitted = signal(false);
  readonly canAdd = computed(() => this.permitted() && this.permissions.canEdit('Annotation'));
  readonly applied = computed<AppliedRow[]>(() => this.projectDomains().map(d => {
    const newer = d.loadedVersion !== null && d.loadedVersion > d.version;
    return { ...d, newer, problem: problemOf(d, newer),
      description: this.catalog().find(c => c.key === d.key)?.description ?? null };
  }));
  /** Shown domains the project hasn't. */
  readonly available = computed(() => {
    const have = new Set(this.projectDomains().map(d => d.key));
    return this.catalog().filter(d => !d.hidden && !have.has(d.key));
  });

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      this.loaded.set(false);
      this.outcome.set(null);
      this.reviewing.set(null);
      void this.loadPermissions(this.projectName());
      void this.load();
    });
  }

  /** Without them nothing can be added. */
  private async loadPermissions(project: string): Promise<void> {
    this.permitted.set(false);
    try {
      await this.permissions.loadForProject(project);
      if (project === this.projectName()) this.permitted.set(true);
    } catch {
      // stays read-only
    }
  }

  async load(): Promise<void> {
    const read = ++this.latest;
    this.loadError.set(null);
    try {
      const [mine, all] = await Promise.all([this.service.projectDomains(this.projectName()), this.service.list()]);
      if (read !== this.latest) return;
      this.projectDomains.set(mine);
      this.catalog.set(all);
      this.loaded.set(true);
    } catch {
      if (read === this.latest) this.loadError.set("Failed to load the project's domains.");
    }
  }

  /** The dialog may have found another version than this page shows. The focus goes back to its button. */
  closeReview(): void {
    const key = this.reviewing()?.key ?? '';
    this.reviewing.set(null);
    void this.load();
    afterNextRender(() => this.host.nativeElement
      .querySelector<HTMLElement>(`[data-testid="project-domain-review-${CSS.escape(key)}"] button`)?.focus(),
    { injector: this.injector });
  }

  onUpdated(result: AddDomainResultDto): void {
    this.reviewing.set(null);
    this.outcome.set(result);
    void this.load();
  }
}

function problemOf(d: ProjectDomainDto, newer: boolean): string | null {
  if (d.loadedVersion === null) {
    return "This server doesn't have this domain. Its questions can be answered once an administrator loads it.";
  }
  if (d.loadedVersion < d.version) return `This server has only version ${d.loadedVersion}.`;
  return newer && d.hidden ? "An administrator has hidden this domain, so it can't be updated." : null;
}
