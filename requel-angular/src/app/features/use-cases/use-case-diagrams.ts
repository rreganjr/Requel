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
import { DiagramDto, ScenarioDiagramType } from '../../models/diagram';
import { DiagramComponent } from '../../shared/app-diagram';

interface DiagramRequest {
  project: string;
  useCaseId: number;
  type: ScenarioDiagramType;
  scenarioId: number | null;
}

/**
 * The diagram of a use case's selected scenario (#576), beside its steps since #625: Activity or
 * Sequence, with a PlantUML download of the one shown. The scenario comes from the page, so the steps
 * and the diagram are always of the same one. A diagram that can't be drawn says why here, and the
 * steps still work.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-diagrams',
  standalone: true,
  imports: [SelectButtonModule, FormsModule, DiagramComponent],
  template: `
    <div class="uc-diagrams" data-testid="use-case-diagrams">
      <app-diagram [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? ''"
                   [loading]="loading()" [error]="error()"
                   downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                   [testid]="'use-case-diagram-' + type()">
        <p-selectbutton toolbar [options]="types" optionLabel="label" optionValue="value" [allowEmpty]="false"
                        [ngModel]="type()" (ngModelChange)="type.set($event)"
                        aria-label="Diagram" data-testid="use-case-diagram-type">
          <ng-template #item let-option>
            <span [attr.data-testid]="'use-case-diagram-tab-' + option.value">{{ option.label }}</span>
          </ng-template>
        </p-selectbutton>
      </app-diagram>
    </div>
  `,
  styles: [`
    /* The default grey is under AA on the toggle's own background. */
    :host { display: block; --p-togglebutton-color: var(--p-text-secondary-color); }
    [toolbar] { margin-right: auto; }
  `],
})
export class UseCaseDiagramsComponent {
  private readonly diagrams = inject(DiagramService);

  readonly projectName = input.required<string>();
  readonly useCaseId = input.required<number>();
  /** The scenario to draw; null for the primary one. */
  readonly scenarioId = input<number | null>(null);
  /** Base of the download's file name; the type is added to it. */
  readonly fileStem = input.required<string>();
  /** Anything that changes identity when the page reloads: the diagram is fetched again. */
  readonly refreshKey = input<unknown>(null);

  readonly types: { label: string; value: ScenarioDiagramType }[] = [
    { label: 'Activity', value: 'activity' }, { label: 'Sequence', value: 'sequence' },
  ];
  readonly type = model<ScenarioDiagramType>('activity');
  readonly diagram = signal<DiagramDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private generation = 0;

  constructor() {
    effect(() => {
      const request = {
        project: this.projectName(), useCaseId: this.useCaseId(), type: this.type(), scenarioId: this.scenarioId(),
      };
      this.refreshKey();
      untracked(() => void this.load(request));
    });
  }

  private async load(r: DiagramRequest): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set(null);
    this.diagram.set(null);
    try {
      const dto = await this.diagrams.scenarioDiagram(r.project, r.useCaseId, r.type, 'mermaid', r.scenarioId);
      if (generation === this.generation) this.diagram.set(dto);
    } catch (e) {
      if (generation === this.generation) this.error.set(DiagramService.errorMessage(e));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async downloadPlantUml(): Promise<void> {
    const type = this.type();
    const generation = this.generation;
    try {
      const dto = await this.diagrams.scenarioDiagram(this.projectName(), this.useCaseId(), type,
        'plantuml', this.scenarioId());
      this.diagrams.download(dto, `${this.fileStem()}-${type}`);
    } catch (e) {
      // Not over another diagram that was picked meanwhile.
      if (generation === this.generation) this.error.set(DiagramService.errorMessage(e));
    }
  }
}
