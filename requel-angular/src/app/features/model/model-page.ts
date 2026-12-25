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
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Params, Router, RouterLink } from '@angular/router';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MenuModule } from '@openng/optimus-ui/menu';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { EmptyStateComponent } from '../../shared/empty-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { ListPageComponent } from '../../shared/list-page';
import { LoadingStateComponent } from '../../shared/loading-state';
import { ModelDiagramViewComponent } from './model-diagram-view';
import { ModelElementsViewComponent } from './model-elements-view';
import { ModelFindingsViewComponent } from './model-findings-view';
import { ModelRelationshipsViewComponent } from './model-relationships-view';
import { ModelTab, ModelWorkspace } from './model-workspace';

interface TabLink {
  tab: ModelTab;
  label: string;
  /** Null until it is known. */
  count: number | null;
  params: Params;
}

const DESCRIPTIONS: Readonly<Record<ModelTab, string>> = {
  diagram: 'Explore the architecture and its links to use cases.',
  elements: 'Find an element and work on its connections.',
  relationships: 'See what uses or talks to what, and which use cases that realizes.',
  findings: 'Find model details that need attention and open the original item to fix them.',
};

/**
 * The project's solution model (#584), in four tabs since #621: its C4 diagrams, its elements, its
 * relationships, and what there is to fix. The item selected on one tab is selected on the others.
 * {@link ModelWorkspace} has what the tabs share.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-page',
  standalone: true,
  imports: [RouterLink, ButtonModule, MenuModule, EmptyStateComponent, ErrorStateComponent, ListPageComponent,
    LoadingStateComponent, ModelDiagramViewComponent, ModelElementsViewComponent, ModelFindingsViewComponent,
    ModelRelationshipsViewComponent],
  providers: [ModelWorkspace],
  template: `
    <app-list-page title="Model" layout="open" [description]="description()" [showSearch]="false">
      <ng-container actions>
        @if (model.canEditElements()) {
          <p-button label="Propose a model" icon="pi pi-sparkles" severity="secondary" [outlined]="true"
                    [loading]="proposing()" data-testid="model-propose" (onClick)="onPropose()" />
        }
        @if (additions().length) {
          <!-- Not p-button, which keeps aria-haspopup on its host instead of its button. -->
          <button type="button" class="p-button p-component" aria-haspopup="menu" [attr.aria-expanded]="addOpen()"
                  data-testid="model-add" (click)="addMenu.toggle($event)">
            <i class="pi pi-plus" aria-hidden="true"></i> Add to model <i class="pi pi-chevron-down" aria-hidden="true"></i>
          </button>
          <p-menu #addMenu [model]="additions()" [popup]="true" appendTo="body" (onShow)="addOpen.set(true)"
                  (onHide)="addOpen.set(false)" />
        }
      </ng-container>

      @if (proposeMessage(); as m) {
        <p class="rq-strip propose-message" role="status" data-testid="model-propose-message">{{ m }}</p>
      }

      @if (model.elementsState() === 'failed') {
        <app-error-state message="Failed to load the model." testid="model-error" (retry)="model.load()" />
      } @else if (model.elementsState() === 'loading') {
        <app-loading-state label="Loading the model…" testid="model-loading" [lines]="6" />
      } @else if (model.empty()) {
        <div class="rq-panel">
          <app-empty-state testid="model-empty" icon="pi-share-alt" title="No model yet"
                           message="The model is optional. It describes what is built - the systems, their containers and components - and links each part back to the use cases it realizes. Nothing else in the project needs it."
                           actionLabel="New system" [showAction]="model.canEditElements()" (action)="model.newElement(null)" />
        </div>
      } @else {
        <nav class="rq-tabs" aria-label="Model views" data-testid="model-tabs">
          @for (t of tabs(); track t.tab) {
            <a [routerLink]="[]" [queryParams]="t.params" [attr.aria-current]="model.tab() === t.tab ? 'page' : null"
               (click)="model.arriving = null" [attr.data-testid]="'model-tab-' + t.tab">
              {{ t.label }}
              @if (t.count !== null) {
                <span class="rq-tab-count" [class.to-fix]="t.tab === 'findings' && t.count > 0"
                      [attr.data-testid]="'model-count-' + t.tab">{{ t.count }}</span>
              }
            </a>
          }
        </nav>
        @switch (model.tab()) {
          @case ('diagram') { <app-model-diagram-view /> }
          @case ('elements') { <app-model-elements-view /> }
          @case ('relationships') { <app-model-relationships-view /> }
          @case ('findings') { <app-model-findings-view /> }
        }
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .propose-message { margin: 0 0 var(--rq-space-4); }
    button.p-button { gap: var(--rq-space-2); }
    .rq-tabs { margin-top: 0; }
    .rq-tabs .to-fix { background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg); }
  `],
})
export class ModelPageComponent {
  protected readonly model = inject(ModelWorkspace);
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);
  private readonly importService = inject(DocumentImportService);

  /** #587: starting a model proposal, and why one couldn't start. */
  readonly proposing = signal(false);
  readonly proposeMessage = signal<string | null>(null);
  readonly addOpen = signal(false);

  readonly description = computed(() => this.model.empty() ? DESCRIPTIONS.diagram : DESCRIPTIONS[this.model.tab()]);
  readonly additions = computed<MenuItem[]>(() => [
    ...(this.model.canEditElements()
      ? [{ label: 'New system', icon: 'pi pi-server', command: () => this.model.newElement(null) }] : []),
    ...(this.model.canEditRelationships()
      ? [{ label: 'New relationship', icon: 'pi pi-share-alt', command: () => this.model.newRelationship() }] : []),
  ]);
  readonly tabs = computed<TabLink[]>(() => [
    this.tabLink('diagram', 'Diagram', null),
    this.tabLink('elements', 'Elements', this.model.elements().length),
    this.tabLink('relationships', 'Relationships',
      this.model.relationshipsState() === 'ready' ? this.model.relationships().length : null),
    this.tabLink('findings', 'Findings', this.model.findingsState() === 'ready' ? this.model.findings().length : null),
  ]);

  constructor() {
    // Another project's Model page can open in the same component.
    effect(() => {
      const project = this.model.projectName();
      untracked(() => void this.open(project));
    });
    // Coming back from an editor, the list puts the focus on the row it was left by. Only the
    // Relationships tab shows that list; left alone it would take the focus when the tab is opened later.
    if (this.model.list.param('tab') !== 'relationships') this.model.list.takeFocus();
  }

  private async open(project: string): Promise<void> {
    this.model.clear();
    this.proposeMessage.set(null);
    await this.permissionService.loadForProject(project);
    if (project === this.model.projectName()) await this.model.load();
  }

  private tabLink(tab: ModelTab, label: string, count: number | null): TabLink {
    return { tab, label, count, params: this.model.params({ tab }) };
  }

  /**
   * #587: propose a C4 model from the requirements and open its review; or say why it can't run
   * here (AI off, no use cases yet).
   */
  async onPropose(): Promise<void> {
    const project = this.model.projectName();
    this.proposing.set(true);
    this.proposeMessage.set(null);
    try {
      const availability = await this.importService.availability(project, 'MODEL');
      if (!availability.available) {
        this.proposeMessage.set(availability.reason ?? 'A model can\'t be proposed here.');
        return;
      }
      const result = await this.importService.startModel(project);
      if (!result.success || !result.entity) {
        this.proposeMessage.set(result.error ?? 'The proposal could not start.');
        return;
      }
      await this.router.navigate(['/projects', project, 'imports', result.entity.id]);
    } catch {
      this.proposeMessage.set('Could not tell whether a model can be proposed here.');
    } finally {
      this.proposing.set(false);
    }
  }
}
