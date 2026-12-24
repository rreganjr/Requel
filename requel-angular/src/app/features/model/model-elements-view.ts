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
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { EntityReferenceDto } from '../../models/entity-reference';
import { ModelRelationshipDto } from '../../models/model-relationship';
import { CHILD_KIND, SOLUTION_ELEMENT_KIND_LABELS, hasTechnology } from '../../models/solution-element';
import { EmptyStateComponent } from '../../shared/empty-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { ReviewCellComponent } from '../../shared/review-cell';
import { ModelItem, describeItem, sameItem, whyNotDrawn } from './model-items';
import { ModelTreeComponent } from './model-tree';
import { ModelWorkspace, focusOnArrival } from './model-workspace';
import { MoveElementDialogComponent } from './move-element-dialog';

/**
 * #621: the solution elements (#582), and beside them all there is to know about the selected one:
 * what it is in, its details, what is in it, its relationships and its findings, each with the way to
 * work on it. On a narrow screen the element takes the list's place, with a link back.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-elements-view',
  standalone: true,
  imports: [RouterLink, ButtonModule, EmptyStateComponent, ErrorStateComponent, ReviewCellComponent, ModelTreeComponent,
    MoveElementDialogComponent],
  template: `
    <div class="columns" [class.has-selection]="item()">
      <section class="rq-panel side" aria-labelledby="model-elements-title">
        <h2 id="model-elements-title" class="rq-subheading side-title">Solution elements</h2>
        @if (model.elements().length) {
          @if (model.canEditElements()) {
            <p class="hint">Drag an element onto another to move it there, or select it and use Move to…</p>
          }
          <app-model-tree [detailed]="true" [movable]="model.canEditElements()" />
        } @else {
          <app-empty-state icon="pi-server" title="No solution elements yet" testid="model-elements-empty"
                           message="Start with a system: something this project builds or uses."
                           actionLabel="New system" [showAction]="model.canEditElements()" (action)="model.newElement(null)" />
        }
      </section>

      @if (item(); as item) {
        @let element = item.element!;
        <section class="rq-panel detail" aria-labelledby="model-element-name" data-testid="model-inspector">
          <header class="block head">
            <div class="head-text">
              <a class="rq-action-link back" [routerLink]="[]" [queryParams]="model.params({ tab: 'elements', item: null })"
                 (click)="backToList()" data-testid="model-back-to-elements">
                <i class="pi pi-arrow-left" aria-hidden="true"></i> All elements</a>
              <p class="crumb" data-testid="model-inspector-place">
                @for (above of ancestors(); track above.key) {
                  <a class="crumb-link" [routerLink]="[]" [queryParams]="model.params({ item: above })">{{ above.ref.name }}</a>
                  <i class="pi pi-chevron-right" aria-hidden="true"></i>
                }
                <span>{{ item.kind }}</span>
              </p>
              <h2 id="model-element-name" tabindex="-1" class="rq-heading name" data-testid="model-inspector-name">{{ item.ref.name }}</h2>
              @if (item.ref.entityKey) { <code class="rq-key">{{ item.ref.entityKey }}</code> }
            </div>
            <div class="actions">
              @if (model.viewOf(item); as view) {
                <a class="p-button p-component p-button-outlined p-button-secondary" [routerLink]="[]"
                   [queryParams]="model.params({ tab: 'diagram', item, view })"
                   (click)="model.follow($event, 'diagram')" data-testid="model-show-in-diagram">
                  <i class="pi pi-eye" aria-hidden="true"></i> Show in diagram</a>
              }
              <a class="p-button p-component" [routerLink]="model.editorRoute(item)" [state]="model.list.linkState()"
                 data-testid="model-inspector-edit">
                <i [class]="'pi ' + (model.canEdit(item) ? 'pi-pencil' : 'pi-arrow-right')" aria-hidden="true"></i>
                {{ model.editLabel(item) }}</a>
            </div>
            @if (model.viewsState() === 'ready' && !model.viewOf(item)) {
              <p class="muted not-drawn" data-testid="model-not-drawn">{{ notDrawn(item) }}</p>
            }
          </header>

          <dl class="block facts">
            <div>
              <dt>Description</dt>
              <dd data-testid="model-inspector-text">
                @if (element.text?.trim()) { <span class="text">{{ element.text }}</span> } @else { <span class="missing">Missing description</span> }
              </dd>
            </div>
            @if (withTechnology()) {
              <div>
                <dt>Technology</dt>
                <dd data-testid="model-inspector-technology">
                  @if (element.technology) { {{ element.technology }} } @else { <span class="missing">Missing technology</span> }
                </dd>
              </div>
            }
          </dl>

          <div class="block">
            <div class="block-head">
              <h3 class="rq-subheading">{{ childrenTitle() }}</h3>
              @if (model.canEditElements()) {
                <p-button [label]="'Add ' + childLabel()" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true"
                          [ariaLabel]="'Add ' + childLabel() + ' to ' + item.ref.name" (onClick)="model.newElement(element)"
                          data-testid="model-add-child" />
              }
            </div>
            @if (children().length) {
              <ul class="cards">
                @for (child of children(); track child.key) {
                  <li class="card">
                    <span class="rq-icon-tile" aria-hidden="true"><i [class]="child.icon"></i></span>
                    <span class="card-text">
                      <a class="rq-item-link" [routerLink]="[]" [queryParams]="model.params({ item: child })"
                         data-testid="model-child-link">{{ child.ref.name }}</a>
                      <span class="muted">{{ child.kind }}{{ child.element?.technology ? ' · ' + child.element!.technology : '' }}</span>
                    </span>
                  </li>
                }
              </ul>
            } @else {
              <p class="muted none">Nothing inside it yet.</p>
            }
          </div>

          <div class="block">
            <div class="block-head">
              <h3 class="rq-subheading">Relationships
                @if (model.relationshipsState() === 'ready') { <span class="rq-tab-count">{{ relationships().length }}</span> }</h3>
              @if (model.canEditRelationships()) {
                <p-button label="New relationship" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true"
                          [ariaLabel]="'New relationship from ' + item.ref.name" (onClick)="model.newRelationship(element)"
                          data-testid="model-inspector-new-relationship" />
              }
            </div>
            @if (model.relationshipsState() === 'failed') {
              <app-error-state severity="warn" message="Failed to load the relationships." testid="model-inspector-relationships-error"
                               (retry)="model.load()" />
            } @else if (relationships().length) {
              <ul class="cards">
                @for (r of relationships(); track r.id) {
                  <li class="card" data-testid="model-inspector-relationship">
                    <span class="rq-icon-tile" aria-hidden="true"><i class="pi pi-share-alt"></i></span>
                    <span class="card-text">
                      <span class="card-name">
                        <a class="rq-item-link" [routerLink]="relationshipRoute(r)" [state]="model.list.linkState()">{{ r.from.name }} → {{ r.to.name }}</a>
                        <app-review-cell [review]="r.review" />
                      </span>
                      @if (r.useCases?.length) {
                        <span class="muted">Realizes
                          @for (u of r.useCases; track u.id; let last = $last) {
                            <a class="use-case" [routerLink]="useCaseRoute(u)">{{ u.name }}</a>{{ last ? '' : ', ' }}
                          }
                        </span>
                      } @else if (r.text) {
                        <span class="muted one-line">{{ r.text }}</span>
                      }
                    </span>
                  </li>
                }
              </ul>
              <a class="rq-action-link more" [routerLink]="[]" [queryParams]="model.params({ tab: 'relationships', at: item })"
                 (click)="model.follow($event, 'relationships')"
                 data-testid="model-inspector-all-relationships">See them in Relationships <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
            } @else {
              <p class="muted none">No relationships at this element.</p>
            }
          </div>

          <footer class="block foot">
            @if (model.canEditElements() && element.kind !== 'SYSTEM') {
              <p-button label="Move to…" icon="pi pi-arrows-alt" severity="secondary" [text]="true" (onClick)="mover.open()"
                        data-testid="element-move" />
            }
            @if (findings()) {
              <a class="rq-action-link" [routerLink]="[]" [queryParams]="model.params({ tab: 'findings', item })"
                 (click)="model.follow($event, 'findings')"
                 data-testid="model-inspector-findings">Review {{ findings() }} <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
            } @else if (model.findingsState() === 'ready') {
              <span class="muted" data-testid="model-inspector-no-findings">No findings</span>
            }
          </footer>
        </section>
      } @else if (model.elements().length) {
        <section class="rq-panel detail choose" data-testid="model-choose">
          @if (model.selected(); as other) {
            <p class="muted">{{ other.ref.name }} is {{ other.relationship ? 'a relationship' : 'an actor' }}, not a solution element.
              Select an element to see its details.</p>
          } @else {
            <p class="muted">Select an element to see its details.</p>
          }
        </section>
      }
    </div>
    <app-move-element-dialog #mover [projectName]="model.projectName()" [element]="item()?.element ?? null"
                             [elements]="model.elements()" (moved)="model.load()" (refused)="refuse($event)" />
  `,
  styles: [`
    :host { display: block; }
    .columns { display: grid; grid-template-columns: minmax(16rem, 23rem) minmax(0, 1fr); gap: var(--rq-space-4); align-items: start; }
    .side-title { padding: var(--rq-space-4) var(--rq-space-4) var(--rq-space-2); }
    .hint { margin: 0; padding: 0 var(--rq-space-4) var(--rq-space-3); font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .block { margin: 0; padding: var(--rq-space-4); }
    .block + .block { border-top: 1px solid var(--rq-card-border); }
    .head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--rq-space-3); }
    .head-text { flex: 1 1 14rem; min-width: 0; }
    .crumb { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); margin: 0 0 var(--rq-space-1);
      color: var(--p-text-secondary-color); }
    .crumb .pi { font-size: 0.65rem; }
    .crumb-link { color: inherit; }
    .name { overflow-wrap: anywhere; }
    .name:focus { outline: none; }
    .actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .not-drawn { flex: 1 1 100%; margin: 0; font-size: var(--rq-font-size-sm); }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--rq-space-4); background: var(--rq-tint-bg); }
    dt { font-weight: var(--rq-font-weight-bold); }
    dd { margin: var(--rq-space-1) 0 0; overflow-wrap: anywhere; }
    .text { white-space: pre-line; }
    .missing { color: var(--rq-tag-warning-fg); }
    .block-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2); margin-bottom: var(--rq-space-3); }
    .cards { display: flex; flex-direction: column; gap: var(--rq-space-2); margin: 0; padding: 0; list-style: none; }
    .card { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-md); }
    .card-text { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
    .card-name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); }
    .one-line { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden; }
    .use-case { color: inherit; }
    .more { margin-top: var(--rq-space-2); }
    .none { margin: 0; }
    .muted { color: var(--p-text-secondary-color); }
    .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2); }
    .foot > :last-child { margin-left: auto; }
    .choose { padding: var(--rq-space-6) var(--rq-space-4); }
    .choose p { margin: 0; }
    .back { display: none; margin-bottom: var(--rq-space-2); }

    @media (max-width: 64rem) {
      .columns { grid-template-columns: minmax(0, 1fr); }
      .has-selection .side, .choose { display: none; }
      .back { display: inline-flex; }
    }
  `],
})
export class ModelElementsViewComponent {
  protected readonly model = inject(ModelWorkspace);
  private readonly messageService = inject(MessageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The selected item when it is an element; an actor or a relationship has no details here. */
  readonly item = computed(() => { const item = this.model.selected(); return item?.element ? item : null; });
  readonly ancestors = computed<ModelItem[]>(() => {
    const above: ModelItem[] = [];
    for (let at = this.parentOf(this.item()); at && !above.includes(at); at = this.parentOf(at)) above.unshift(at);
    return above;
  });
  readonly children = computed<ModelItem[]>(() => {
    const id = this.item()?.element?.id;
    return id == null ? [] : this.model.index().items.filter(i => i.element?.parent?.id === id);
  });
  readonly relationships = computed<ModelRelationshipDto[]>(() => {
    const ref = this.item()?.ref;
    return this.model.relationships().filter(r => sameItem(r.from, ref) || sameItem(r.to, ref));
  });
  readonly findings = computed(() => {
    const count = this.model.findingsOf(this.item()).length;
    return count ? `${count} ${count === 1 ? 'finding' : 'findings'}` : '';
  });
  readonly withTechnology = computed(() => hasTechnology(this.item()?.element?.kind));
  private readonly childKind = computed(() => {
    const kind = this.item()?.element?.kind;
    return kind ? SOLUTION_ELEMENT_KIND_LABELS[CHILD_KIND[kind]] : '';
  });
  readonly childLabel = computed(() => this.childKind().toLowerCase());
  readonly childrenTitle = computed(() => this.childKind() + 's');
  protected readonly describe = describeItem;
  protected readonly notDrawn = whyNotDrawn;
  /** Set by the way back on a narrow screen, where the list was hidden until then. */
  private readonly focusTree = signal(false);

  constructor() {
    focusOnArrival('elements', '#model-element-name');
    let shown = this.model.selected()?.key;
    effect(() => {
      const key = this.item()?.key;
      if (key === shown) return;
      shown = key;
      const toTree = untracked(() => this.focusTree());
      this.focusTree.set(false);
      // On a narrow screen what was clicked has just gone: the focus follows to what took its place.
      setTimeout(() => this.focusIfNarrow(key ? '.back' : toTree ? '[role="treeitem"]' : ''));
    });
  }

  private parentOf(item: ModelItem | null): ModelItem | undefined {
    return this.model.index().of(item?.element?.parent);
  }

  backToList(): void {
    this.focusTree.set(true);
  }

  relationshipRoute(r: ModelRelationshipDto): string[] | null {
    const item = this.model.index().of({ entityType: 'ModelRelationship', id: r.id, name: r.name });
    return item ? this.model.editorRoute(item) : null;
  }

  useCaseRoute(u: EntityReferenceDto): unknown[] {
    return ['/projects', this.model.projectName(), 'use-cases', u.entityKey ?? u.id];
  }

  refuse(why: string): void {
    this.messageService.add({ severity: 'error', summary: 'Move refused', detail: why });
  }

  /** The way back only shows on a narrow screen, so its being there says which kind this is. */
  private focusIfNarrow(selector: string): void {
    const target = selector ? this.host.nativeElement.querySelector<HTMLElement>(selector) : null;
    const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 64rem)').matches;
    if (narrow && target?.offsetParent) target.focus();
  }
}
