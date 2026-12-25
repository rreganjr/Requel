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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { PermissionService } from '../../core/permission.service';
import { definitionsPath } from '../../models/assistant-definition';
import { ListPageComponent } from '../../shared/list-page';
import { DataHandlingComponent } from './data-handling';
import { DefinitionListComponent } from './definition-list';
import { ProjectChecksComponent } from './project-checks';

/** The page's tabs, by the `tab` query parameter; the first one leaves it off. */
export type AssistantsTab = 'checks' | 'definitions' | 'data-handling';

/**
 * #638: a project's assistants at /projects/:name/assistants, in three tabs: the checks that run on it
 * and re-running them, its AI definitions, and what may be sent to an AI provider. The tab is in the
 * URL, so each has its own link (#639 links to Data handling).
 *
 * Switching a check or a data-handling setting is a project edit, a re-run writes issues so it needs
 * Annotation[Edit], and the definitions need AssistantDefinition[Edit] even to read.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-assistants-page',
  standalone: true,
  imports: [ListPageComponent, RouterLink, ButtonModule, ProjectChecksComponent, DefinitionListComponent, DataHandlingComponent],
  template: `
    <app-list-page title="Assistants" layout="open" [showSearch]="false" data-testid="assistants-page">
      <a before class="rq-action-link back" [routerLink]="['/projects', projectName()]" data-testid="assistants-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Project brief
      </a>
      @if (tab() === 'checks' && canAnalyze() && checks()?.automatic()?.length) {
        <p-button actions label="Re-run checks" icon="pi pi-refresh" data-testid="assistants-rerun"
                  (onClick)="checks()?.openRerun()" />
      }
      @if (tab() === 'definitions' && canManageDefinitions()) {
        <a actions class="p-button" [routerLink]="newDefinition()" data-testid="definitions-new">
          <i class="pi pi-plus" aria-hidden="true"></i> New definition
        </a>
      }

      <nav class="rq-tabs" aria-label="Assistants views" data-testid="assistants-tabs">
        @for (t of tabs(); track t.key) {
          <a [routerLink]="[]" [queryParams]="t.params" [attr.aria-current]="tab() === t.key ? 'page' : null"
             [attr.data-testid]="'assistants-tab-' + t.key">{{ t.label }}</a>
        }
      </nav>

      <!-- Tracked by project, so that opening another one starts the tab again. -->
      @for (name of [projectName()]; track name) {
        <!-- The tabs with switches stay once opened, so what became of a change shows on coming back. -->
        @if (opened().has('checks')) {
          <div [hidden]="tab() !== 'checks'"><app-project-checks [projectName]="name" [canEdit]="canEdit()" /></div>
        }
        @if (opened().has('data-handling')) {
          <div [hidden]="tab() !== 'data-handling'"><app-data-handling [projectName]="name" [canEdit]="canEdit()" /></div>
        }
        @if (tab() === 'definitions') {
          @if (canManageDefinitions()) {
            <app-definition-list [scope]="{ kind: 'project', name }" />
          } @else if (permissionsLoaded()) {
            <p class="quiet" data-testid="definitions-forbidden">
              You don't have permission to manage AI definitions in this project.
            </p>
          }
        }
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .back { margin-bottom: var(--rq-space-3); }
    .rq-tabs { margin-top: 0; }
    .quiet { color: var(--p-text-secondary-color); }
  `],
})
export class AssistantsPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissionService = inject(PermissionService);

  readonly projectName = signal('');
  readonly tab = signal<AssistantsTab>('checks');
  /** The tabs opened so far for this project. */
  readonly opened = linkedSignal<{ project: string; tab: AssistantsTab }, ReadonlySet<AssistantsTab>>({
    source: () => ({ project: this.projectName(), tab: this.tab() }),
    computation: ({ project, tab }, previous) =>
      new Set([...(previous?.source.project === project ? previous.value : []), tab]),
  });
  readonly permissionsLoaded = signal(false);

  readonly canEdit = computed(() => this.permissionService.canEdit('Project'));
  readonly canAnalyze = computed(() => this.permissionService.canEdit('Annotation'));
  readonly canManageDefinitions = computed(() => this.permissionService.canEdit('AssistantDefinition'));
  readonly newDefinition = computed(() =>
    [...definitionsPath({ kind: 'project', name: this.projectName() }), 'new']);

  /** AI definitions is offered to those who may read them; its own link still says why it is empty. */
  readonly tabs = computed(() => [
    { key: 'checks' as const, label: 'Project checks', params: {} },
    ...(this.canManageDefinitions() || this.tab() === 'definitions'
      ? [{ key: 'definitions' as const, label: 'AI definitions', params: { tab: 'definitions' } }] : []),
    { key: 'data-handling' as const, label: 'Data handling', params: { tab: 'data-handling' } },
  ]);

  protected readonly checks = viewChild(ProjectChecksComponent);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      void this.loadPermissions();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const tab = params.get('tab');
      this.tab.set(tab === 'definitions' || tab === 'data-handling' ? tab : 'checks');
    });
  }

  private async loadPermissions(): Promise<void> {
    const name = this.projectName();
    this.permissionsLoaded.set(false);
    try {
      await this.permissionService.loadForProject(name);
    } catch {
      // Without them everything is read-only.
    }
    if (name === this.projectName()) this.permissionsLoaded.set(true);
  }
}
