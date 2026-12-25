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
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { isNetworkError, refusalMessage } from '../../core/command.service';
import { DomainService } from '../../core/domain.service';
import { PermissionService } from '../../core/permission.service';
import { AddDomainResultDto, DOMAIN_VERSION_CHANGED, ProjectDomainDto } from '../../models/domain';
import { AppTagComponent } from '../../shared/app-tag';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { DomainOutcomeComponent } from './domain-outcome';
import { DomainPreviewComponent } from './domain-preview';
import { DomainRead } from './domain-read';
import { DomainReadStateComponent } from './domain-read-state';

/** Longer than this, the project's name doesn't fit on the button. */
const NAME_ON_BUTTON = 30;

/**
 * #644: a domain previewed for a project, at /projects/:name/domains/:key, and added to it. What is added
 * is the version shown: if the server has another by then, nothing is added and that one is shown instead.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-domain',
  standalone: true,
  imports: [RouterLink, ButtonModule, AppTagComponent, SubmitErrorComponent, DomainReadStateComponent, DomainOutcomeComponent,
    DomainPreviewComponent],
  template: `
    <div data-testid="project-domain-page">
      <a class="rq-action-link back" [routerLink]="['/projects', projectName(), 'domains']" data-testid="project-domain-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Project Domains
      </a>
      <!-- Not in the preview, which goes when the domain can't be read again after a refusal. -->
      <app-submit-error [message]="error()" testid="project-domain-add-error" />
      <app-domain-read-state [read]="read" (retry)="load()" />
      @if (read.domain(); as domain) {
        <app-domain-preview [domain]="domain" [note]="applied()
            ? 'The project has the starter items of the version applied. Its questions are in'
            : 'Adding this domain brings in the starter items. Its first questions appear in'">
          <ng-container actions>
            @if (applied(); as a) {
              <app-tag tone="success" icon="pi pi-check" [label]="'Version ' + a.version + ' applied'"
                       data-testid="project-domain-applied" />
            } @else if (canAdd()) {
              <p-button [label]="addLabel()" icon="pi pi-plus" [loading]="adding()" data-testid="project-domain-add"
                        (onClick)="add(domain.version)" />
            }
          </ng-container>
          @if (outcome(); as result) {
            <app-domain-outcome status [projectName]="projectName()" [result]="result" />
          }
        </app-domain-preview>
      }
    </div>
  `,
  styles: ['.back { margin-bottom: var(--rq-space-3); }'],
})
export class ProjectDomainComponent {
  private readonly service = inject(DomainService);
  private readonly permissions = inject(PermissionService);

  readonly read = new DomainRead();
  readonly projectName = signal('');
  private key = '';
  /** The project's record of this domain, or null; undefined until it is known, so Add isn't offered early. */
  readonly applied = signal<ProjectDomainDto | null | undefined>(undefined);
  /** A domain an administrator has hidden can still be read here, but not added. */
  private readonly offered = signal(false);
  readonly adding = signal(false);
  readonly error = signal<string | null>(null);
  readonly outcome = signal<AddDomainResultDto | null>(null);

  /** The permissions read are this project's; the service keeps the last project's until then. */
  private readonly permitted = signal(false);
  readonly canAdd = computed(() =>
    this.applied() === null && this.offered() && this.permitted() && this.permissions.canEdit('Annotation'));
  readonly addLabel = computed(() =>
    `Add to ${this.projectName().length > NAME_ON_BUTTON ? 'this project' : this.projectName()}`);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      this.key = params.get('key') ?? '';
      this.outcome.set(null);
      this.load();
    });
  }

  load(): void {
    this.error.set(null);
    void this.loadPermissions(this.projectName());
    void this.read.load(this.key);
    void this.loadApplied();
  }

  /** Without them the domain can't be added. */
  private async loadPermissions(project: string): Promise<void> {
    this.permitted.set(false);
    try {
      await this.permissions.loadForProject(project);
      if (project === this.projectName()) this.permitted.set(true);
    } catch {
      // stays read-only
    }
  }

  private async loadApplied(): Promise<void> {
    this.applied.set(undefined);
    const [project, key] = [this.projectName(), this.key];
    try {
      const [mine, all] = await Promise.all([this.service.projectDomains(project), this.service.list()]);
      if (project !== this.projectName() || key !== this.key) return;
      this.offered.set(all.some(d => d.key === key && !d.hidden));
      this.applied.set(mine.find(d => d.key === key) ?? null);
    } catch {
      this.error.set("Requel couldn't check whether the project has this domain, so it can't be added now. Reload to try again.");
    }
  }

  async add(version: number): Promise<void> {
    if (this.adding()) return;
    this.adding.set(true);
    this.error.set(null);
    try {
      const result = await this.service.add(this.projectName(), this.key, version);
      if (result.success && result.entity) {
        const { key, name, version: added } = result.entity;
        this.outcome.set(result.entity);
        this.applied.set({ key, name, version: added, loadedVersion: added, hidden: false, appliedAt: null, appliedBy: null });
      } else if (result.code === DOMAIN_VERSION_CHANGED) {
        // The project may have got the domain meanwhile too; then it is updated from Project Domains.
        await Promise.all([this.read.load(this.key), this.loadApplied()]);
        const now = this.read.domain()?.version;
        this.error.set(`This domain changed while you were reviewing it, so nothing was added. ${now
          ? `Version ${now} is shown now. Review it before you add it.` : 'Reload to review the new version.'}`);
      } else {
        this.error.set(isNetworkError(result) ? "Requel didn't get an answer. Try again: it won't be added twice."
          : refusalMessage(result, "The domain wasn't added."));
      }
    } finally {
      this.adding.set(false);
    }
  }
}
