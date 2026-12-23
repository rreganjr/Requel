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
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TableModule } from '@openng/optimus-ui/table';
import { TreeModule } from '@openng/optimus-ui/tree';
import { MessageService, PrimeTemplate, TreeDragDropService, TreeNode } from '@openng/optimus-ui/api';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { EmptyStateComponent } from '../../shared/empty-state';
import { ReviewCellComponent } from '../../shared/review-cell';
import { SolutionElementService } from '../../core/solution-element.service';
import { ModelRelationshipService } from '../../core/model-relationship.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { AnnouncerService } from '../../core/announcer.service';
import { CommandService, refusalMessage } from '../../core/command.service';
import { DocumentImportService } from '../../core/document-import.service';
import {
  CHILD_KIND, SOLUTION_ELEMENT_KIND_ICONS, SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto,
} from '../../models/solution-element';
import { ModelRelationshipDto } from '../../models/model-relationship';
import { buildElementTree, isSiblingDrop, resolveDrop } from './model-rules';
import { C4ViewsComponent } from './c4-views';

/** Optimus UI's tree drop event, with validateDrop on (the tree waits for accept()). */
interface TreeDropEvent {
  originalEvent?: Event;
  dragNode?: TreeNode<SolutionElementDto> | null;
  dropNode?: TreeNode<SolutionElementDto> | null;
}

/**
 * #584: the project's solution model on one page: the elements as a tree (add a child of the
 * next kind down from a node, drag to move) and the relationships as a table.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-page',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, EmptyStateComponent, ReviewCellComponent, RouterLink,
            ButtonModule, TableModule, TreeModule, PrimeTemplate, C4ViewsComponent],
  // p-tree's drag and drop needs its own service; without it the first drag throws.
  providers: [TreeDragDropService],
  template: `
    <app-list-page title="Model" [showSearch]="false">
      <ng-container actions>
        @if (canEditElements()) {
          <p-button label="New system" icon="pi pi-plus" data-testid="model-new-system"
                    (onClick)="onNewElement('SYSTEM', null)" />
        }
        @if (canEditRelationships()) {
          <p-button label="New relationship" icon="pi pi-plus" severity="secondary" [outlined]="true"
                    data-testid="model-new-relationship" (onClick)="onNewRelationship()" />
        }
        @if (canEditElements()) {
          <p-button label="Propose a model" icon="pi pi-sparkles" severity="secondary" [outlined]="true"
                    [loading]="proposing()" data-testid="model-propose" (onClick)="onPropose()" />
        }
      </ng-container>

      <app-submit-error [message]="errorMessage()" testid="model-error" [retryable]="true" (retry)="load()" />
      @if (proposeMessage(); as m) {
        <p class="propose-message" role="status" data-testid="model-propose-message">{{ m }}</p>
      }

      @if (loading()) {
        <p class="muted" data-testid="model-loading">Loading the model…</p>
      } @else if (elements().length === 0 && relationships().length === 0) {
        <app-empty-state testid="model-empty" icon="pi-share-alt" title="No model yet"
                         message="The model is optional. It describes what is built - the systems, their containers and components - and links each part back to the use cases it realizes. Nothing else in the project needs it."
                         actionLabel="New system" [showAction]="canEditElements()"
                         (action)="onNewElement('SYSTEM', null)" />
      } @else {
        <section class="model-section" aria-labelledby="model-elements-heading">
          <h2 id="model-elements-heading" class="rq-section-title">Solution elements</h2>
          @if (elements().length === 0) {
            <p class="muted" data-testid="model-elements-empty">No solution elements yet.</p>
          } @else {
            @if (canEditElements()) {
              <p class="muted hint">Drag an element onto another to move it there, or use Move to… on its page.</p>
            }
            <p-tree [value]="tree()" [draggableNodes]="canEditElements()" [droppableNodes]="canEditElements()"
                    [validateDrop]="true" draggableScope="model-elements" droppableScope="model-elements"
                    ariaLabel="Solution elements" [pt]="treePt" styleClass="model-tree" data-testid="model-tree"
                    (onNodeDrop)="onNodeDrop($event)">
              <!-- Optimus UI's tree renders a node template only from pTemplate, not from #node. -->
              <ng-template pTemplate="default" let-node>
                <span class="tree-node" data-testid="model-tree-node" [attr.data-element-id]="node.data.id">
                  <i [class]="kindIcon(node.data)" aria-hidden="true"></i>
                  <a class="entity-link" data-testid="model-element-link"
                     [routerLink]="['/projects', projectName, 'model', 'elements', node.data.entityKey ?? node.data.id]">{{ node.data.name }}</a>
                  <span class="kind">{{ kindLabel(node.data) }}</span>
                  @if (node.data.technology) {
                    <span class="technology">· {{ node.data.technology }}</span>
                  }
                  @if (node.data.external) {
                    <span class="technology">· external</span>
                  }
                  @if (canEditElements()) {
                    <p-button [label]="'Add ' + childLabel(node.data)" icon="pi pi-plus" size="small"
                              [text]="true" data-testid="model-add-child"
                              [ariaLabel]="'Add ' + childLabel(node.data) + ' to ' + node.data.name"
                              (onClick)="onAddChild(node.data)" />
                  }
                </span>
              </ng-template>
            </p-tree>
          }
        </section>

        <section class="model-section" aria-labelledby="model-relationships-heading">
          <h2 id="model-relationships-heading" class="rq-section-title">Relationships</h2>
          @if (relationships().length === 0) {
            <p class="muted" data-testid="model-relationships-empty">No relationships yet. A relationship says one end uses or talks to another, and which use cases that realizes.</p>
          } @else {
            <p-table [value]="relationships()" data-testid="model-relationships">
              <ng-template #header>
                <tr><th scope="col">Relationship</th><th scope="col">Technology</th>
                    <th scope="col">Use cases</th><th scope="col">Status</th></tr>
              </ng-template>
              <ng-template #body let-r>
                <tr data-testid="model-relationship-row">
                  <td><a class="entity-link" data-testid="model-relationship-link"
                         [routerLink]="['/projects', projectName, 'model', 'relationships', r.entityKey ?? r.id]">{{ r.from.name }} → {{ r.to.name }}</a></td>
                  <td>{{ r.technology ?? '' }}</td>
                  <td>{{ r.useCases?.length ?? 0 }}</td>
                  <td><app-review-cell [review]="r.review" /></td>
                </tr>
              </ng-template>
            </p-table>
          }
        </section>

        <!-- #585: the C4 views Structurizr draws from the model, and what it found to fix. -->
        <app-c4-views [projectName]="projectName" [showFindings]="true" [refreshKey]="viewsRefresh()" />
      }
    </app-list-page>
  `,
  styles: [`
    .model-section { margin-bottom: 1.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .propose-message { padding: var(--rq-space-3); border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-border-radius-md); margin: 0 0 var(--rq-space-3); }
    .hint { font-size: 0.875rem; margin: 0 0 0.5rem; }
    .tree-node { display: inline-flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .kind, .technology { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .entity-link { color: var(--p-primary-color); text-decoration: underline; }
  `]
})
export class ModelPageComponent implements OnInit {
  readonly elements = signal<SolutionElementDto[]>([]);
  readonly relationships = signal<ModelRelationshipDto[]>([]);
  readonly tree = computed(() => buildElementTree(this.elements()));
  readonly loading = signal(true);
  /**
   * The toggle button is unfocusable (tabindex -1) and unnamed in Optimus UI; the treeitem's
   * aria-expanded already carries its state, so it is hidden from assistive tech, as in the
   * sidebar tree.
   */
  readonly treePt = { nodeToggleButton: { 'aria-hidden': 'true' } };
  readonly errorMessage = signal<string | null>(null);
  /** #585: bumped on every load, so the views and findings follow the model. */
  readonly viewsRefresh = signal(0);
  /** #587: starting a model proposal, and why one couldn't start. */
  readonly proposing = signal(false);
  readonly proposeMessage = signal<string | null>(null);
  readonly canEditElements = computed(() => this.permissionService.canEdit('SolutionElement'));
  readonly canEditRelationships = computed(() => this.permissionService.canEdit('ModelRelationship'));
  projectName = '';

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly elementService = inject(SolutionElementService);
  private readonly relationshipService = inject(ModelRelationshipService);
  private readonly permissionService = inject(PermissionService);
  private readonly projectService = inject(ProjectService);
  private readonly commandService = inject(CommandService);
  private readonly importService = inject(DocumentImportService);
  private readonly messageService = inject(MessageService);
  private readonly announcer = inject(AnnouncerService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const name = params.get('name') ?? '';
      if (name !== this.projectName) {
        this.projectName = name;
        await this.permissionService.loadForProject(name);
        await this.load();
      }
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const [elements, relationships] = await Promise.all([
        this.elementService.listElements(this.projectName),
        this.relationshipService.listRelationships(this.projectName),
      ]);
      this.elements.set(elements);
      this.relationships.set(relationships);
      this.viewsRefresh.update(n => n + 1);
    } catch {
      this.errorMessage.set('Failed to load the model.');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * #587: propose a C4 model from the requirements and open its review; or say why it can't run
   * here (AI off, no use cases yet).
   */
  async onPropose(): Promise<void> {
    this.proposing.set(true);
    this.proposeMessage.set(null);
    try {
      const availability = await this.importService.availability(this.projectName, 'MODEL');
      if (!availability.available) {
        this.proposeMessage.set(availability.reason ?? 'A model can\'t be proposed here.');
        return;
      }
      const result = await this.importService.startModel(this.projectName);
      if (!result.success || !result.entity) {
        this.proposeMessage.set(result.error ?? 'The proposal could not start.');
        return;
      }
      await this.router.navigate(['/projects', this.projectName, 'imports', result.entity.id]);
    } catch {
      this.proposeMessage.set('Could not tell whether a model can be proposed here.');
    } finally {
      this.proposing.set(false);
    }
  }

  kindLabel(e: SolutionElementDto): string {
    return SOLUTION_ELEMENT_KIND_LABELS[e.kind] ?? e.kind;
  }

  kindIcon(e: SolutionElementDto): string {
    return SOLUTION_ELEMENT_KIND_ICONS[e.kind] ?? 'pi pi-box';
  }

  /** "container" for a system: what Add on this node creates. */
  childLabel(e: SolutionElementDto): string {
    return SOLUTION_ELEMENT_KIND_LABELS[CHILD_KIND[e.kind]].toLowerCase();
  }

  onAddChild(parent: SolutionElementDto): void {
    this.onNewElement(CHILD_KIND[parent.kind], parent.id);
  }

  onNewElement(kind: string, parentId: number | null): void {
    const queryParams: Record<string, string | number> = { kind };
    if (parentId != null) queryParams['parentId'] = parentId;
    this.router.navigate(['/projects', this.projectName, 'model', 'elements', 'new'], { queryParams });
  }

  onNewRelationship(): void {
    this.router.navigate(['/projects', this.projectName, 'model', 'relationships', 'new']);
  }

  /**
   * A drop on a node puts the dragged element in it; a drop between nodes puts it beside them,
   * in their parent. The rules are checked first, so a bad drop never reaches the server; the
   * tree is never changed locally (accept() isn't called) and reloads from the server instead.
   */
  async onNodeDrop(event: TreeDropEvent): Promise<void> {
    const dragged = event.dragNode?.data;
    if (!dragged) return;
    const dropped = event.dropNode?.data ?? null;
    let newParent: SolutionElementDto | null = dropped;
    if (dropped && isSiblingDrop(event.originalEvent)) {
      const parentId = dropped.parent?.id ?? null;
      newParent = parentId == null ? null : this.elements().find(e => e.id === parentId) ?? null;
    }
    // #609: a drop on a node that can't hold it goes into the nearest ancestor that can.
    const resolved = resolveDrop(dragged, newParent, this.elements());
    if (resolved.problem != null) {
      this.messageService.add({ severity: 'warn', summary: "Can't move there", detail: resolved.problem });
      this.announcer.announce(resolved.problem);
      return;
    }
    newParent = resolved.parent;
    const result = await this.commandService.execute('MoveSolutionElement', {
      projectName: this.projectName,
      solutionElementId: dragged.id,
      parentId: newParent?.id ?? null,
    });
    if (result.success) {
      const detail = `${dragged.name} moved to ${newParent?.name ?? 'the top'}.`;
      this.messageService.add({ severity: 'success', summary: 'Moved', detail });
      this.announcer.announce(detail);
      this.projectService.notifyTreeChanged();
    } else {
      this.messageService.add({ severity: 'error', summary: 'Move refused',
        detail: refusalMessage(result, 'The move failed.') });
    }
    await this.load();
  }
}
