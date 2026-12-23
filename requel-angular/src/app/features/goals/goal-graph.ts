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
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto } from '../../models/diagram';
import { DiagramComponent } from '../../shared/app-diagram';

/**
 * #577: the goal editor's Graph section: this goal and the goals within 1 to 3 relations of it,
 * each relation's from goal beneath its to goal. Collapsed until opened; nothing is fetched before
 * that.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-graph',
  standalone: true,
  imports: [SelectButtonModule, FormsModule, DiagramComponent],
  template: `
    <section class="goal-graph" data-testid="goal-graph">
      <h2 class="rq-section-title goal-graph-heading">
        <button type="button" class="goal-graph-toggle" data-testid="goal-graph-toggle"
                [attr.aria-expanded]="open()" aria-controls="goal-graph-body"
                (click)="open.set(!open())">
          <i class="pi" [class.pi-chevron-down]="open()" [class.pi-chevron-right]="!open()" aria-hidden="true"></i>
          Graph
        </button>
      </h2>
      @if (open() && !related()) {
        <p id="goal-graph-body" class="goal-graph-none" data-testid="goal-graph-none">This goal isn't related to any other goal.</p>
      } @else if (open()) {
        <div id="goal-graph-body">
          <div class="goal-graph-depth">
            <span id="goal-graph-depth-label">Show goals up to</span>
            <p-selectbutton [options]="depths" optionLabel="label" optionValue="value"
                            [ngModel]="depth()" (ngModelChange)="depth.set($event)" [allowEmpty]="false"
                            aria-labelledby="goal-graph-depth-label goal-graph-depth-unit" data-testid="goal-graph-depth" />
            <span id="goal-graph-depth-unit">relations away</span>
          </div>
          <app-diagram [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? 'Goal graph'"
                       [loading]="loading()" [error]="error()"
                       downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                       testid="goal-graph-diagram" />
        </div>
      }
    </section>
  `,
  styles: [`
    .goal-graph { margin-top: 1.5rem; }
    .goal-graph-heading { margin: 0 0 0.5rem; }
    .goal-graph-toggle {
      display: inline-flex; align-items: center; gap: 0.5rem; padding: 0; border: 0;
      background: none; color: inherit; font: inherit; cursor: pointer;
    }
    .goal-graph-toggle:focus-visible { outline: 2px solid var(--p-focus-ring-color); outline-offset: 2px; }
    .goal-graph-toggle .pi { font-size: 0.85em; }
    .goal-graph-depth { display: inline-flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
    .goal-graph-none { color: var(--p-text-secondary-color); margin: 0; }
  `],
})
export class GoalGraphComponent {
  private readonly diagrams = inject(DiagramService);

  readonly projectName = input.required<string>();
  readonly goalId = input.required<number>();
  /** Base of the download's file name: the goal's key, or its name. */
  readonly fileStem = input.required<string>();
  /** Anything that changes identity when the editor reloads; an open section refetches then. */
  readonly refreshKey = input<unknown>(null);
  /** #609: false when the goal has no relations either way: nothing to draw, so nothing is fetched. */
  readonly related = input(true);

  readonly depths = [1, 2, 3].map(n => ({ label: String(n), value: n }));
  readonly open = signal(false);
  readonly depth = signal(1);
  readonly diagram = signal<DiagramDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private generation = 0;

  constructor() {
    effect(() => {
      const open = this.open();
      const request = { project: this.projectName(), goalId: this.goalId(), depth: this.depth() };
      this.refreshKey();
      if (open && this.related()) untracked(() => void this.load(request));
    });
  }

  private async load(r: { project: string; goalId: number; depth: number }): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set(null);
    this.diagram.set(null);
    try {
      const dto = await this.diagrams.goalGraph(r.project, 'mermaid', r.goalId, r.depth);
      if (generation === this.generation) this.diagram.set(dto);
    } catch (e) {
      if (generation === this.generation) this.error.set(DiagramService.errorMessage(e));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async downloadPlantUml(): Promise<void> {
    try {
      const depth = this.depth();
      const dto = await this.diagrams.goalGraph(this.projectName(), 'plantuml', this.goalId(), depth);
      this.diagrams.download(dto, `${this.fileStem()}-goals-${depth}`);
    } catch (e) {
      this.error.set(DiagramService.errorMessage(e));
    }
  }
}
