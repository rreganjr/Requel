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
import { ChangeDetectionStrategy, Component, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto } from '../../models/diagram';
import { DiagramComponent } from '../../shared/app-diagram';

/**
 * #577, #627: a goal and the goals within 1 to 3 relations of it, each relation's from goal beneath its
 * to goal, with this goal picked out. The page shows it only for a goal that has relations.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-graph',
  standalone: true,
  imports: [SelectButtonModule, FormsModule, DiagramComponent],
  template: `
    <app-diagram [framed]="true" [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? 'Goal graph'"
                 [loading]="loading()" [error]="error()"
                 downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                 testid="goal-graph-diagram">
      <div toolbar class="depth">
        <span id="goal-graph-depth-label">Relations away</span>
        <p-selectbutton [options]="depths" optionLabel="label" optionValue="value"
                        [ngModel]="depth()" (ngModelChange)="depth.set($event)" [allowEmpty]="false"
                        ariaLabelledBy="goal-graph-depth-label" data-testid="goal-graph-depth" />
      </div>
    </app-diagram>
  `,
  styles: [`
    /* The default grey is under AA on the toggle's own background. */
    :host { display: block; --p-togglebutton-color: var(--p-text-secondary-color); }
    .depth { display: inline-flex; align-items: center; gap: var(--rq-space-2); margin-right: auto; font-weight: var(--rq-font-weight-semibold); }
    /* The server marks this goal, with a heavier border; Mermaid's own colours are by the diagram's id. */
    :host ::ng-deep .diagram-svg .node.focus > :is(rect, polygon) {
      fill: var(--rq-tag-primary-bg) !important; stroke: var(--p-primary-color) !important;
    }
  `],
})
export class GoalGraphComponent {
  private readonly diagrams = inject(DiagramService);

  readonly projectName = input.required<string>();
  readonly goalId = input.required<number>();
  /** Base of the download's file name: the goal's key, or its name. */
  readonly fileStem = input.required<string>();
  /** Anything that changes identity when the page reads the goal again; the graph is fetched again then. */
  readonly refreshKey = input<unknown>(null);

  readonly depths = [1, 2, 3].map(n => ({ label: String(n), value: n }));
  readonly depth = model(1);
  readonly diagram = signal<DiagramDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private generation = 0;

  constructor() {
    effect(() => {
      const request = { project: this.projectName(), goalId: this.goalId(), depth: this.depth() };
      this.refreshKey();
      untracked(() => void this.load(request));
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
    const generation = this.generation;
    const depth = this.depth();
    try {
      const dto = await this.diagrams.goalGraph(this.projectName(), 'plantuml', this.goalId(), depth);
      this.diagrams.download(dto, `${this.fileStem()}-goals-${depth}`);
    } catch (e) {
      // Not over another graph that was picked meanwhile.
      if (generation === this.generation) this.error.set(DiagramService.errorMessage(e));
    }
  }
}
