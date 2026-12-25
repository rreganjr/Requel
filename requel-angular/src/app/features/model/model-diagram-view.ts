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
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MenuModule } from '@openng/optimus-ui/menu';
import { SelectModule } from '@openng/optimus-ui/select';
import { DiagramService } from '../../core/diagram.service';
import { C4DrawingDto, C4ViewDto, C4ViewType } from '../../models/diagram';
import { EntityReferenceDto } from '../../models/entity-reference';
import { EmptyStateComponent } from '../../shared/empty-state';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { C4CanvasComponent } from './c4-canvas';
import { describeItem, shows, whyNotDrawn } from './model-items';
import { ModelTreeComponent } from './model-tree';
import { ModelWorkspace, focusOnArrival, systemKey } from './model-workspace';

const VIEW_LABELS: Readonly<Record<C4ViewType, string>> = { context: 'System context', container: 'Containers' };

/**
 * #621: the model's C4 diagrams (#585), with the elements beside them. An item selected in either is
 * selected in both, and what can be done with it is under the diagram. On a narrow screen the
 * elements fold away above the diagram.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-model-diagram-view',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonModule, MenuModule, SelectModule, EmptyStateComponent, ErrorStateComponent,
    LoadingStateComponent, C4CanvasComponent, ModelTreeComponent],
  template: `
    <div class="columns">
      <section class="rq-panel side" aria-labelledby="model-side-title">
        <h2 id="model-side-title" class="rq-subheading side-title">Solution elements</h2>
        <button type="button" class="side-toggle" [attr.aria-expanded]="treeOpen()" aria-controls="model-side-body"
                (click)="treeOpen.set(!treeOpen())" data-testid="model-tree-toggle">
          <span>Solution elements</span>
          <i [class]="'pi ' + (treeOpen() ? 'pi-chevron-up' : 'pi-chevron-down')" aria-hidden="true"></i>
        </button>
        <div id="model-side-body" class="side-body" [class.is-open]="treeOpen()">
          @if (model.elements().length) {
            <app-model-tree />
          } @else {
            <p class="muted side-empty">No solution elements yet.</p>
          }
          <a class="rq-action-link side-foot" [routerLink]="[]" [queryParams]="model.params({ tab: 'elements' })"
             data-testid="model-manage-elements">Manage elements <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
        </div>
      </section>

      <section class="rq-panel" aria-label="Diagram" data-testid="c4-diagram">
        @if (model.viewsState() === 'failed') {
          <app-error-state class="pad" message="Failed to load the diagrams." detail="The other tabs still work."
                           testid="c4-views-error" (retry)="model.load()" />
        } @else if (model.viewsState() === 'loading') {
          <app-loading-state class="pad" label="Loading the diagrams…" testid="c4-views-loading" [lines]="6" />
        } @else if (!model.view()) {
          <app-empty-state icon="pi-share-alt" title="No diagram yet" testid="c4-none"
                           message="There is a diagram for each system this project builds. Add one, or clear External on a system that is yours." />
        } @else {
          <div class="toolbar">
            <div class="pick">
              <span class="rq-label">System</span>
              <p-select [options]="systems()" optionLabel="label" optionValue="value" [ngModel]="system()"
                        (ngModelChange)="showSystem($event)" ariaLabel="System" appendTo="body" data-testid="c4-system-select" />
            </div>
            <div class="pick">
              <span class="rq-label">C4 view</span>
              <p-select [options]="types()" optionLabel="label" optionValue="value" [ngModel]="model.view()!.type"
                        (ngModelChange)="showType($event)" ariaLabel="C4 view" appendTo="body" data-testid="c4-view-select" />
            </div>
            <span class="tools">
              <p-button [label]="sourceOpen() ? 'Hide source' : 'Show source'" icon="pi pi-code" severity="secondary"
                        [outlined]="true" [disabled]="!drawing()" (onClick)="sourceOpen.set(!sourceOpen())"
                        data-testid="diagram-toggle-source" />
              <button type="button" class="p-button p-component p-button-outlined p-button-secondary" aria-haspopup="menu"
                      [attr.aria-expanded]="exportOpen()" (click)="exportMenu.toggle($event)" data-testid="c4-export">
                <i class="pi pi-download" aria-hidden="true"></i> Export <i class="pi pi-chevron-down" aria-hidden="true"></i>
              </button>
              <p-menu #exportMenu [model]="exports" [popup]="true" appendTo="body" (onShow)="exportOpen.set(true)"
                      (onHide)="exportOpen.set(false)" />
            </span>
          </div>
          @if (exportError()) {
            <app-error-state class="pad" message="The download failed." testid="c4-export-error" [retryable]="false" />
          }
          @if (loadFailed()) {
            <app-error-state class="pad" message="Failed to load this diagram." detail="The other tabs still work."
                             testid="diagram-error" (retry)="read(model.view())" />
          } @else {
            @if (drawError(); as why) {
              <app-error-state class="pad" [message]="'The diagram could not be drawn: ' + why" [retryable]="false"
                               detail="Its source is below. The other tabs still work." testid="diagram-error" />
            } @else if (!drawing()) {
              <app-loading-state class="pad" label="Loading the diagram…" testid="diagram-loading" [lines]="6" />
            }
            <app-c4-canvas [drawing]="drawing()" [selected]="model.selected()?.ref ?? null" (picked)="pick($event)"
                           (failed)="drawError.set($event)" />
          }
        }
        <div class="selection" data-testid="model-selection">
          @if (model.selected(); as item) {
            <i [class]="item.icon + ' selection-icon'" aria-hidden="true"></i>
            <div class="selection-text">
              <strong data-testid="model-selection-name">{{ item.ref.name }}</strong>
              <span class="muted">{{ describe(item) }}</span>
              @if (model.viewsState() === 'ready' && !inView()) {
                <span class="muted" data-testid="model-selection-elsewhere">{{ elsewhere() }}</span>
              }
            </div>
            <div class="selection-actions">
              @if (!inView() && model.viewOf(item); as view) {
                <a class="rq-action-link" [routerLink]="[]" [queryParams]="model.params({ item, view })"
                   (click)="model.follow($event, 'diagram')"
                   data-testid="model-show-in-diagram"><i class="pi pi-eye" aria-hidden="true"></i> Show in diagram</a>
              }
              @if (findings()) {
                <a class="rq-action-link" [routerLink]="[]" [queryParams]="model.params({ tab: 'findings', item })"
                   (click)="model.follow($event, 'findings')"
                   data-testid="model-selection-findings">{{ findings() }} <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
              }
              @if (item.element) {
                <a class="rq-action-link" [routerLink]="[]" [queryParams]="model.params({ tab: 'elements', item })"
                   (click)="model.follow($event, 'elements')"
                   data-testid="model-selection-details">Details <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
              } @else if (item.relationship) {
                <a class="rq-action-link" [routerLink]="[]" [queryParams]="model.params({ tab: 'relationships', item })"
                   (click)="model.follow($event, 'relationships')"
                   data-testid="model-selection-details">In relationships <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
              }
              <a class="p-button p-component p-button-outlined p-button-secondary" [routerLink]="model.editorRoute(item)"
                 [state]="model.list.linkState()" data-testid="model-selection-edit">
                <i [class]="'pi ' + (model.canEdit(item) ? 'pi-pencil' : 'pi-arrow-right')" aria-hidden="true"></i>
                {{ model.editLabel(item) }}</a>
            </div>
          } @else {
            <span class="muted" data-testid="model-selection-none">Select something in the diagram or the list to work with it.</span>
          }
        </div>
        @if (drawing() && (sourceOpen() || drawError())) {
          <pre class="source" tabindex="0" role="region" aria-label="Diagram source" data-testid="diagram-source">{{ drawing()!.text }}</pre>
        }
      </section>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .columns { display: grid; grid-template-columns: minmax(15rem, 20rem) minmax(0, 1fr); gap: var(--rq-space-4); align-items: start; }
    .side-title { padding: var(--rq-space-4) var(--rq-space-4) var(--rq-space-3); }
    .side-toggle { display: none; }
    .side-empty { margin: 0; padding: 0 var(--rq-space-4) var(--rq-space-4); }
    .side-foot { width: 100%; box-sizing: border-box; padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .pad { display: block; margin: var(--rq-space-4); }
    .toolbar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
      border-bottom: 1px solid var(--rq-card-border); }
    .pick { display: flex; flex-direction: column; gap: var(--rq-space-1); min-width: 0; }
    .pick p-select { max-width: 16rem; }
    button.p-button { gap: var(--rq-space-2); }
    .tools { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); margin-left: auto; }
    .source { margin: 0; padding: var(--rq-space-3) var(--rq-space-4); max-height: 20rem; overflow: auto; font-size: 0.85rem;
      border-top: 1px solid var(--rq-card-border); background: var(--p-content-hover-background); }
    .source:focus-visible { outline-offset: -2px; }
    .selection { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-3); min-height: 2.75rem;
      padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .selection-icon { font-size: 1.35rem; color: var(--p-text-secondary-color); }
    .selection-text { display: flex; flex-direction: column; flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
    .selection-text strong { font-size: var(--rq-font-size-lg); }
    .selection-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-4); }
    .muted { color: var(--p-text-secondary-color); }

    @media (max-width: 64rem) {
      .columns { grid-template-columns: minmax(0, 1fr); }
      .side-title { display: none; }
      .side-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 2.75rem;
        padding: var(--rq-space-2) var(--rq-space-4); border: 0; background: none; color: inherit; font: inherit;
        font-weight: var(--rq-font-weight-bold); cursor: pointer; }
      .side-toggle:focus-visible { outline-offset: -2px; }
      .side-body:not(.is-open) { display: none; }
      .side-body { padding-top: var(--rq-space-2); }
    }
  `],
})
export class ModelDiagramViewComponent {
  protected readonly model = inject(ModelWorkspace);
  private readonly diagrams = inject(DiagramService);

  readonly drawing = signal<C4DrawingDto | null>(null);
  readonly loadFailed = signal(false);
  /** Why Mermaid could not draw it; its source is shown instead. */
  readonly drawError = signal<string | null>(null);
  readonly exportError = signal(false);
  readonly sourceOpen = signal(false);
  readonly exportOpen = signal(false);
  /** On a narrow screen: whether the elements are unfolded. */
  readonly treeOpen = signal(false);
  private generation = 0;

  readonly exports: MenuItem[] = [
    { label: 'PlantUML', icon: 'pi pi-file', command: () => void this.export('plantuml') },
    { label: 'C4-PlantUML', icon: 'pi pi-file', command: () => void this.export('c4plantuml') },
  ];

  readonly system = computed(() => { const view = this.model.view(); return view ? systemKey(view) : null; });
  readonly systems = computed(() => {
    const names = new Map(this.model.views().map(v => [systemKey(v), v.system.name]));
    return [...names].map(([value, label]) => ({ value, label }));
  });
  readonly types = computed(() => this.model.views().filter(v => systemKey(v) === this.system())
    .map(v => ({ value: v.type, label: VIEW_LABELS[v.type] ?? v.type })));

  readonly inView = computed(() => shows(this.model.view(), this.model.selected()));
  readonly elsewhere = computed(() => {
    const item = this.model.selected();
    return !item ? '' : this.model.viewOf(item) ? 'Not in this diagram.' : whyNotDrawn(item);
  });
  readonly findings = computed(() => {
    const count = this.model.findingsOf(this.model.selected()).length;
    return count ? `${count} ${count === 1 ? 'finding' : 'findings'}` : '';
  });
  protected readonly describe = describeItem;

  constructor() {
    focusOnArrival('diagram', '.rq-selected[role="button"]');
    // The view is a new object after each read of the model, so a change to the model is drawn too.
    effect(() => {
      const view = this.model.view();
      untracked(() => void this.read(view));
    });
  }

  async read(view: C4ViewDto | null): Promise<void> {
    const generation = ++this.generation;
    this.loadFailed.set(false);
    this.exportError.set(false);
    const shown = this.shownView;
    if (!view || shown?.type !== view.type || shown.system.id !== view.system.id) {
      // Another diagram: the old one must not pass for it. The same one stays until it is redrawn.
      this.drawing.set(null);
      this.drawError.set(null);
    }
    this.shownView = view;
    if (view?.system.id == null) return;
    try {
      const drawing = await this.diagrams.c4Drawing(this.model.projectName(), view.system.id, view.type);
      if (generation === this.generation) this.drawing.set(drawing);
    } catch {
      if (generation !== this.generation) return;
      this.drawing.set(null);
      this.loadFailed.set(true);
    }
  }
  private shownView: C4ViewDto | null = null;

  pick(ref: EntityReferenceDto): void {
    const item = this.model.index().of(ref);
    if (item) this.model.select(item);
  }

  /** Another system, in the same kind of view when it has one. */
  showSystem(key: string): void {
    const views = this.model.views().filter(v => systemKey(v) === key);
    this.show(views.find(v => v.type === this.model.view()?.type) ?? views[0]);
  }

  showType(type: C4ViewType): void {
    this.show(this.model.views().find(v => v.type === type && systemKey(v) === this.system()));
  }

  private show(view: C4ViewDto | undefined): void {
    if (view) this.model.go({ view });
  }

  private async export(format: 'plantuml' | 'c4plantuml'): Promise<void> {
    const view = this.model.view();
    if (view?.system.id == null) return;
    const generation = this.generation;
    this.exportError.set(false);
    try {
      const d = await this.diagrams.c4View(this.model.projectName(), view.system.id, view.type, format);
      this.diagrams.download(d, `${view.system.name}-${view.type}${format === 'c4plantuml' ? '-c4' : ''}`);
    } catch {
      // Not over another diagram that was picked meanwhile.
      if (generation === this.generation) this.exportError.set(true);
    }
  }
}
