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
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { DiagramService } from '../../core/diagram.service';
import { DiagramDto, ScenarioDiagramType } from '../../models/diagram';
import { ScenarioDto } from '../../models/scenario';
import { DiagramComponent } from '../../shared/app-diagram';

/** Value of the scenario select for the primary scenario (scenarioId left off the request). */
const PRIMARY = 0;

/**
 * #576: the use case editor's Diagrams section. Collapsed until opened, and nothing is fetched
 * before that. Activity and Sequence tabs draw one scenario of the use case (the primary unless
 * another is picked); Download PlantUML saves the same diagram as PlantUML text.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-use-case-diagrams',
  standalone: true,
  imports: [ButtonModule, SelectModule, TabsModule, FormsModule, DiagramComponent],
  template: `
    <section class="uc-diagrams" data-testid="use-case-diagrams">
      <h2 class="rq-section-title uc-diagrams-heading">
        <button type="button" class="uc-diagrams-toggle" data-testid="use-case-diagrams-toggle"
                [attr.aria-expanded]="open()" aria-controls="use-case-diagrams-body"
                (click)="open.set(!open())">
          <i class="pi" [class.pi-chevron-down]="open()" [class.pi-chevron-right]="!open()" aria-hidden="true"></i>
          Diagrams
        </button>
      </h2>
      @if (open()) {
        <div id="use-case-diagrams-body" class="uc-diagrams-body">
          @if (!hasPrimaryScenario()) {
            <p class="uc-diagrams-hint" data-testid="use-case-diagrams-hint">
              Add a primary scenario to see this use case's activity and sequence diagrams.
            </p>
          } @else {
            @if (scenarioOptions().length > 1) {
              <label class="uc-diagrams-scenario">
                <span>Scenario</span>
                <p-select [options]="scenarioOptions()" optionLabel="label" optionValue="value"
                          [ngModel]="scenarioId()" (ngModelChange)="scenarioId.set($event)"
                          ariaLabel="Scenario to diagram" data-testid="use-case-diagram-scenario" />
              </label>
            }
            <p-tabs [value]="tab()" (valueChange)="tab.set($any($event))">
              <p-tablist>
                <p-tab value="activity" data-testid="use-case-diagram-tab-activity">Activity</p-tab>
                <p-tab value="sequence" data-testid="use-case-diagram-tab-sequence">Sequence</p-tab>
              </p-tablist>
              <p-tabpanels>
                @for (t of tabs; track t) {
                  <p-tabpanel [value]="t">
                    @if (tab() === t) {
                      <app-diagram [text]="diagram()?.text ?? null" [title]="diagram()?.title ?? ''"
                                   [loading]="loading()" [error]="error()"
                                   downloadLabel="Download PlantUML" (download)="downloadPlantUml()"
                                   [testid]="'use-case-diagram-' + t" />
                    }
                  </p-tabpanel>
                }
              </p-tabpanels>
            </p-tabs>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .uc-diagrams { margin-top: 1.5rem; }
    .uc-diagrams-heading { margin: 0 0 0.5rem; }
    .uc-diagrams-toggle {
      display: inline-flex; align-items: center; gap: 0.5rem; padding: 0; border: 0;
      background: none; color: inherit; font: inherit; cursor: pointer;
    }
    .uc-diagrams-toggle:focus-visible { outline: 2px solid var(--p-focus-ring-color); outline-offset: 2px; }
    .uc-diagrams-toggle .pi { font-size: 0.85em; }
    .uc-diagrams-hint { color: var(--p-text-muted-color); font-style: italic; margin: 0.5rem 0; }
    .uc-diagrams-scenario { display: inline-flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
  `],
})
export class UseCaseDiagramsComponent {
  private readonly diagrams = inject(DiagramService);

  readonly projectName = input.required<string>();
  readonly useCaseId = input.required<number>();
  /** Base of the download's file name: the use case's key, or its name. */
  readonly fileStem = input.required<string>();
  /** The primary scenario's name; null when the use case has none. */
  readonly primaryScenarioName = input<string | null>(null);
  readonly additionalScenarios = input<ScenarioDto[]>([]);
  /** Anything that changes identity when the editor reloads; an open section refetches then. */
  readonly refreshKey = input<unknown>(null);

  readonly tabs: ScenarioDiagramType[] = ['activity', 'sequence'];
  readonly open = signal(false);
  readonly tab = signal<ScenarioDiagramType>('activity');
  readonly scenarioId = signal<number>(PRIMARY);
  readonly diagram = signal<DiagramDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly hasPrimaryScenario = computed(() => this.primaryScenarioName() != null);
  readonly scenarioOptions = computed(() => [
    { label: `Primary: ${this.primaryScenarioName() ?? ''}`, value: PRIMARY },
    ...this.additionalScenarios().map(s => ({ label: s.displayName ?? s.name, value: s.id })),
  ]);

  private generation = 0;

  constructor() {
    // A picked scenario that is no longer on the use case falls back to the primary.
    effect(() => {
      const id = this.scenarioId();
      if (id !== PRIMARY && !this.additionalScenarios().some(s => s.id === id)) {
        this.scenarioId.set(PRIMARY);
      }
    });
    effect(() => {
      const open = this.open();
      const hasPrimary = this.hasPrimaryScenario();
      const request = {
        project: this.projectName(), useCaseId: this.useCaseId(), type: this.tab(),
        scenarioId: this.scenarioId(),
      };
      this.refreshKey();
      if (open && hasPrimary) untracked(() => void this.load(request));
    });
  }

  private async load(r: { project: string; useCaseId: number; type: ScenarioDiagramType; scenarioId: number }): Promise<void> {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set(null);
    this.diagram.set(null);
    try {
      const dto = await this.diagrams.scenarioDiagram(r.project, r.useCaseId, r.type, 'mermaid',
        r.scenarioId === PRIMARY ? null : r.scenarioId);
      if (generation === this.generation) this.diagram.set(dto);
    } catch (e) {
      if (generation === this.generation) this.error.set(DiagramService.errorMessage(e));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async downloadPlantUml(): Promise<void> {
    const type = this.tab();
    const id = this.scenarioId();
    try {
      const dto = await this.diagrams.scenarioDiagram(this.projectName(), this.useCaseId(), type,
        'plantuml', id === PRIMARY ? null : id);
      const picked = this.additionalScenarios().find(s => s.id === id);
      const scenario = picked ? `-${picked.entityKey ?? picked.id}` : '';
      this.diagrams.download(dto, `${this.fileStem()}${scenario}-${type}`);
    } catch (e) {
      this.error.set(DiagramService.errorMessage(e));
    }
  }
}
