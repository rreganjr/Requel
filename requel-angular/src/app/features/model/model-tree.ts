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
import {
  ChangeDetectionStrategy, Component, ElementRef, afterEveryRender, afterRenderEffect, computed, inject, input, linkedSignal, signal, viewChild,
} from '@angular/core';
import { MessageService, PrimeTemplate, TreeDragDropService, TreeNode } from '@openng/optimus-ui/api';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { TreeModule } from '@openng/optimus-ui/tree';
import { AnnouncerService } from '../../core/announcer.service';
import { CommandService, refusalMessage } from '../../core/command.service';
import { ProjectService } from '../../core/project.service';
import { SOLUTION_ELEMENT_KIND_ICONS, SOLUTION_ELEMENT_KIND_LABELS, SolutionElementDto } from '../../models/solution-element';
import { revealIn } from './reveal';
import { buildElementTree, filterElements, isSiblingDrop, resolveDrop } from './model-rules';
import { ModelWorkspace } from './model-workspace';

/** Optimus UI's tree drop event, with validateDrop on (the tree waits for accept()). */
interface TreeDropEvent {
  originalEvent?: Event;
  dragNode?: TreeNode<SolutionElementDto> | null;
  dropNode?: TreeNode<SolutionElementDto> | null;
}

/**
 * #621: the solution elements to find and select, beside the diagram and on the Elements tab. The
 * filter keeps what an element that matches is in. On the Elements tab an element can also be dragged
 * to where it belongs (#584).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-tree',
  standalone: true,
  imports: [IconField, InputIcon, InputText, TreeModule, PrimeTemplate],
  // p-tree's drag and drop needs its own service; without it the first drag throws.
  providers: [TreeDragDropService],
  template: `
    <div class="search"><p-iconfield>
      <p-inputicon styleClass="pi pi-search" />
      <input pInputText type="search" placeholder="Find an element" aria-label="Find an element by name or key"
             autocomplete="off" [value]="query()" (input)="query.set($any($event.target).value)"
             data-testid="model-tree-search" />
    </p-iconfield></div>
    <div #scroller class="scroller">
      @if (nodes().length) {
        <!-- A click on the selected node would clear it, in the tree's own copy of the selection. -->
        <p-tree #tree [value]="nodes()" selectionMode="single" [metaKeySelection]="false" [(selection)]="treeSelection"
                (onNodeSelect)="pick($event.node)" (onNodeUnselect)="tree.selection.set($event.node)"
                [draggableNodes]="movable()" [droppableNodes]="movable()"
                [validateDrop]="true" draggableScope="model-elements" droppableScope="model-elements"
                ariaLabel="Solution elements" styleClass="model-tree" data-testid="model-tree"
                (onNodeDrop)="onNodeDrop($event)">
          <!-- Optimus UI's tree renders a node template only from pTemplate, not from #node. -->
          <ng-template pTemplate="default" let-node>
            <span class="tree-node" data-testid="model-tree-node" [attr.data-element-id]="node.data.id">
              <i [class]="kindIcon(node.data)" aria-hidden="true"></i>
              <span class="text">
                <span class="name" data-testid="model-tree-name">{{ node.data.name }}</span>
                @if (detailed()) {
                  <span class="kind">{{ kindLabel(node.data) }}{{ node.data.external ? ' · external' : '' }}</span>
                }
              </span>
              @if (!detailed() && node.data.external) {
                <span class="external">External</span>
              }
            </span>
          </ng-template>
        </p-tree>
      } @else {
        <p class="none" role="status" data-testid="model-tree-none">No element matches “{{ query().trim() }}”.</p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .search { padding: 0 var(--rq-space-4) var(--rq-space-3); }
    .search input { width: 100%; }
    .scroller { position: relative; max-height: 34rem; overflow-y: auto; }
    .none { margin: 0; padding: var(--rq-space-3) var(--rq-space-4); color: var(--p-text-secondary-color); }
    .tree-node { display: flex; align-items: center; gap: var(--rq-space-2); min-width: 0; width: 100%; }
    .text { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; }
    .name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .kind { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); }
    .external { flex: none; padding: 0 var(--rq-space-2); border-radius: var(--rq-radius-md); font-size: var(--rq-font-size-xs);
      font-weight: var(--rq-font-weight-semibold); background: var(--rq-tag-neutral-bg); color: var(--rq-tag-neutral-fg); }
    :host ::ng-deep .p-tree { padding: 0 var(--rq-space-2) var(--rq-space-2); background: none; }
    :host ::ng-deep .p-tree-node-label { flex: 1 1 auto; min-width: 0; }
    :host ::ng-deep .p-tree-node-content { border-left: 3px solid transparent; }
    :host ::ng-deep .p-tree-node-content.p-tree-node-selected { border-left-color: var(--p-primary-color);
      background: var(--rq-tint-bg); color: var(--p-primary-color); }
    :host ::ng-deep .p-tree-node-selected .kind { color: var(--p-text-secondary-color); }
  `],
})
export class ModelTreeComponent {
  protected readonly model = inject(ModelWorkspace);
  private readonly commandService = inject(CommandService);
  private readonly projectService = inject(ProjectService);
  private readonly messageService = inject(MessageService);
  private readonly announcer = inject(AnnouncerService);

  /** Says what kind each element is on a second line. */
  readonly detailed = input(false);
  /** Lets an element be dragged to another parent. */
  readonly movable = input(false);

  readonly query = signal('');
  readonly nodes = computed(() => buildElementTree(filterElements(this.model.elements(), this.query())));
  /** The selected node, by the page's selection. The tree also sets it when it is clicked. */
  readonly treeSelection = linkedSignal<TreeNode<SolutionElementDto> | TreeNode<SolutionElementDto>[] | null | undefined>(
    () => findNode(this.nodes(), this.model.selected()?.element?.id));
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  constructor() {
    // The toggle button is unfocusable (tabindex -1) and unnamed in Optimus UI; the treeitem's
    // aria-expanded already carries its state, so it is hidden from assistive tech. The tree's own
    // `pt` option only reaches the top level.
    afterEveryRender(() => this.scroller().nativeElement.querySelectorAll('.p-tree-node-toggle-button:not([aria-hidden])')
      .forEach(button => button.setAttribute('aria-hidden', 'true')));
    // An element selected somewhere else, in the diagram or from a link, comes into view here.
    afterRenderEffect(() => {
      const id = this.model.selected()?.element?.id;
      const scroller = this.scroller().nativeElement;
      const node = id == null ? null : scroller.querySelector<HTMLElement>(`[data-element-id="${id}"]`);
      if (node) revealIn(scroller, node);
    });
  }

  pick(node: TreeNode<SolutionElementDto>): void {
    const e = node.data;
    if (e) this.model.select(this.model.index().of({ entityType: 'SolutionElement', id: e.id, name: e.name }) ?? null);
  }

  kindLabel(e: SolutionElementDto): string {
    return SOLUTION_ELEMENT_KIND_LABELS[e.kind] ?? e.kind;
  }

  kindIcon(e: SolutionElementDto): string {
    return SOLUTION_ELEMENT_KIND_ICONS[e.kind] ?? 'pi pi-box';
  }

  /**
   * A drop on a node puts the dragged element in it; a drop between nodes puts it beside them,
   * in their parent. The rules are checked first, so a bad drop never reaches the server; the
   * tree is never changed locally (accept() isn't called) and reloads from the server instead.
   */
  async onNodeDrop(event: TreeDropEvent): Promise<void> {
    const dragged = event.dragNode?.data;
    if (!dragged) return;
    const elements = this.model.elements();
    const dropped = event.dropNode?.data ?? null;
    let newParent: SolutionElementDto | null = dropped;
    if (dropped && isSiblingDrop(event.originalEvent)) {
      const parentId = dropped.parent?.id ?? null;
      newParent = parentId == null ? null : elements.find(e => e.id === parentId) ?? null;
    }
    // #609: a drop on a node that can't hold it goes into the nearest ancestor that can.
    const resolved = resolveDrop(dragged, newParent, elements);
    if (resolved.problem != null) {
      this.messageService.add({ severity: 'warn', summary: "Can't move there", detail: resolved.problem });
      this.announcer.announce(resolved.problem);
      return;
    }
    newParent = resolved.parent;
    const result = await this.commandService.execute('MoveSolutionElement', {
      projectName: this.model.projectName(),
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
    await this.model.load();
  }
}

function findNode(nodes: TreeNode<SolutionElementDto>[], id: number | undefined): TreeNode<SolutionElementDto> | null {
  if (id == null) return null;
  for (const node of nodes) {
    const found = node.data?.id === id ? node : findNode(node.children ?? [], id);
    if (found) return found;
  }
  return null;
}
