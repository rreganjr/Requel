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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject,
  signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { isStaleVersion } from '../../core/command.service';
import { CommandResult } from '../../models/command';
import { PermissionService } from '../../core/permission.service';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import {
  DEFINITION_RISK, DefinitionKind, DefinitionLayer, DefinitionScope, ProjectDefinitionDto,
  definitionLayer, definitionsPath, kindLabel,
} from '../../models/assistant-definition';


/**
 * A project's assistant definitions (issue #264), at /projects/:name/definitions: every one in
 * effect, grouped as on the Assistants panel, with where it came from and what it covers.
 * Customizing one copies the layer below into the project; reverting drops the copy; the
 * project's own can be deleted. Reading and writing both need AssistantDefinition[Edit].
 *
 * <p>#370: with route data `definitionScope: 'organization'`, the same page at
 * /organizations/:name/definitions shows and writes an organization's definitions (SystemAdmin).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-definitions',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, ButtonModule, RouterLink],
  template: `
    <app-list-page title="AI definitions" [showSearch]="false">
      @if (canManage()) {
        <div actions>
          <p-button label="New definition" icon="pi pi-plus" size="small"
                    (onClick)="create()" data-testid="definitions-new" />
        </div>
      }
      @if (!canManage()) {
        <p class="ws-empty" data-testid="definitions-forbidden">
          You don't have permission to manage AI definitions in this project.
        </p>
      } @else {
        @if (scope().kind === 'organization') {
          <p class="intro" data-testid="definitions-organization">
            The definitions every project in {{ scope().name }} starts from. A project can still
            customize or switch off each one.
          </p>
        }
        <p class="intro" data-testid="definitions-risk">{{ risk }}</p>
        <app-submit-error [message]="errorMessage()" testid="definitions-error"
                          [retryable]="loadFailed()" (retry)="load()" />
        @if (!loading() && definitions().length === 0 && !loadFailed()) {
          <p class="ws-empty">No AI definitions. AI review may be off on this server.</p>
        }
        @for (g of groups(); track g.kind) {
          <h2 class="section-title" [attr.data-testid]="'definitions-group-' + g.kind">{{ g.label }}</h2>
          <ul class="definition-list">
            @for (d of g.definitions; track d.key) {
              <li class="definition-row" [attr.data-testid]="'definition-' + d.key">
                <div class="definition-main">
                  <a [routerLink]="path().concat(d.key)"
                     [attr.data-testid]="'definition-link-' + d.key">{{ d.displayName }}</a>
                  <span class="source" [attr.data-testid]="'definition-source-' + d.key">
                    {{ layer(d).label }} · v{{ d.version }}{{ d.enabled === false ? ' · off' : '' }}
                  </span>
                  @if (layer(d).note; as note) {
                    <span class="newer" [attr.data-testid]="'definition-newer-' + d.key">{{ note }}</span>
                  }
                  <div class="covers">
                    <!-- #486: a definition that is off reviews nothing. -->
                    {{ d.enabled === false ? 'Off: not in effect'
                       : d.inEffectFor.length > 0 ? 'In effect for ' + d.inEffectFor.join(', ')
                       : 'Not in effect: other definitions cover its types' }}
                  </div>
                </div>
                <div class="definition-actions">
                  @if (!layer(d).writable) {
                    <p-button label="Customize" size="small" [outlined]="true"
                              [loading]="busy() === d.key" (onClick)="fork(d)"
                              [attr.data-testid]="'definition-fork-' + d.key" />
                  } @else if (layer(d).hasBelow) {
                    <p-button label="Revert" size="small" [outlined]="true" severity="secondary"
                              [loading]="busy() === d.key" (onClick)="revert(d)"
                              [attr.data-testid]="'definition-revert-' + d.key" />
                  } @else {
                    <p-button label="Delete" size="small" [outlined]="true" severity="danger"
                              [loading]="busy() === d.key" (onClick)="remove(d)"
                              [attr.data-testid]="'definition-delete-' + d.key" />
                  }
                </div>
              </li>
            }
          </ul>
        }
      }
    </app-list-page>
  `,
  styles: [`
    .intro { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .ws-empty { color: var(--p-text-secondary-color); }
    .section-title { margin: 1.5rem 0 0.5rem; font-size: 1.1rem; }
    .definition-list { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 0.75rem; }
    .definition-row { display: flex; justify-content: space-between; gap: 1rem;
      align-items: flex-start; }
    .definition-main { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; align-items: baseline; }
    .source, .covers { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .covers { flex-basis: 100%; }
    .newer { color: var(--rq-tag-warning-fg); font-size: 0.875rem; }
  `]
})
export class ProjectDefinitionsComponent implements OnInit {
  readonly definitions = signal<ProjectDefinitionDto[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly busy = signal<string | null>(null);
  /** #370: a project's definitions, or an organization's (SystemAdmin, gated by the route). */
  readonly scope = signal<DefinitionScope>({ kind: 'project', name: '' });
  readonly path = computed(() => definitionsPath(this.scope()));
  /** What the service takes: a project's name, or the organization scope. */
  private target(): string | DefinitionScope {
    const scope = this.scope();
    return scope.kind === 'project' ? scope.name : scope;
  }
  readonly canManage = computed(() => this.scope().kind === 'organization'
    || this.permissionService.canEdit('AssistantDefinition'));
  readonly risk = DEFINITION_RISK;

  /** By kind, in the Assistants panel's order. */
  readonly groups = computed(() => {
    const order: DefinitionKind[] = ['REVIEW', 'POLICY', 'CORPUS', 'EXTRACT', 'PROPOSE'];
    return order
      .map(kind => ({ kind, label: kindLabel(kind),
        definitions: this.definitions().filter(d => d.kind === kind) }))
      .filter(g => g.definitions.length > 0);
  });

  protected projectName = '';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AssistantDefinitionsService);
  private readonly permissionService = inject(PermissionService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const organization = this.route.snapshot?.data?.['definitionScope'] === 'organization';
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        this.scope.set({ kind: organization ? 'organization' : 'project', name });
        if (!organization) {
          await this.permissionService.loadForProject(name);
        }
        if (this.canManage()) {
          await this.load();
        } else {
          this.loading.set(false);
        }
      }
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.definitions.set(await this.service.list(this.target()));
      if (this.loadFailed()) {
        this.loadFailed.set(false);
        this.errorMessage.set(null);
      }
    } catch {
      this.loadFailed.set(true);
      this.errorMessage.set('Failed to load the AI definitions.');
    } finally {
      this.loading.set(false);
    }
  }

  /** #370: where `d` comes from in this scope, what can be done with it, and any note. */
  layer(d: ProjectDefinitionDto): DefinitionLayer {
    return definitionLayer(d, this.scope().kind);
  }

  create(): void {
    this.router.navigate(this.path().concat('new'));
  }

  /** Copy the layer below into the scope and open the copy. */
  async fork(d: ProjectDefinitionDto): Promise<void> {
    await this.run(d, async () => {
      const result = await this.service.fork(this.target(), d.key);
      if (result.success) {
        this.router.navigate(this.path().concat(d.key));
      }
      return result;
    }, `Customizing "${d.displayName}"`);
  }

  async revert(d: ProjectDefinitionDto): Promise<void> {
    const below = this.layer(d).below ?? 'the bundled definition';
    await this.run(d, () => this.service.revert(this.target(), d.key, d.lockVersion),
      `Reverted "${d.displayName}" to ${below}`);
  }

  async remove(d: ProjectDefinitionDto): Promise<void> {
    await this.run(d, () => this.service.delete(this.target(), d.key, d.lockVersion),
      `Deleted "${d.displayName}"`);
  }

  private async run(d: ProjectDefinitionDto,
                    write: () => Promise<CommandResult>,
                    done: string): Promise<void> {
    this.busy.set(d.key);
    this.errorMessage.set(null);
    try {
      const result = await write();
      if (result.success) {
        this.messageService.add({ severity: 'success', summary: done, life: 3000 });
      } else {
        this.errorMessage.set(isStaleVersion(result)
          ? 'Someone else changed this definition. The list has been reloaded.'
          : result.error ?? 'The change failed.');
      }
    } finally {
      this.busy.set(null);
    }
    await this.load();
  }
}
