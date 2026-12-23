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
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { DiagramComponent } from '../../shared/app-diagram';
import { DiagramService } from '../../core/diagram.service';
import { entityRoute } from '../../shared/entity-routes';
import { C4FindingDto, C4ViewDto, DiagramDto } from '../../models/diagram';

/**
 * #585: the solution model's C4 views, drawn by Structurizr in the server: a picker of the views
 * there are, the view as Mermaid, and downloads in PlantUML and C4-PlantUML. On the Model page it
 * also lists Structurizr's findings, each linking to what it is about. Findings are advice;
 * nothing waits on them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-c4-views',
  standalone: true,
  imports: [DiagramComponent, FormsModule, RouterLink, ButtonModule, SelectModule],
  template: `
    @if (views().length) {
      <section class="c4-views" data-testid="c4-views" aria-labelledby="c4-views-heading">
        <div class="c4-header">
          <h2 id="c4-views-heading" class="rq-section-title">Views</h2>
          @if (views().length > 1) {
            <p-select [options]="viewOptions()" optionLabel="label" optionValue="value"
                      [ngModel]="selectedIndex()" (ngModelChange)="selectedIndex.set($event)"
                      ariaLabel="View" appendTo="body" data-testid="c4-view-select" />
          }
          <p-button label="Download PlantUML" icon="pi pi-download" size="small" severity="secondary"
                    [text]="true" [disabled]="!selected()" (onClick)="downloadAs('plantuml')"
                    data-testid="c4-download-plantuml" />
        </div>
        <app-diagram [text]="diagram()?.text ?? null" [title]="selected()?.title ?? ''"
                     [loading]="loading()" [error]="error()"
                     downloadLabel="Download C4-PlantUML" (download)="downloadAs('c4plantuml')"
                     testid="c4-diagram" />
        @if (showFindings()) {
          <div class="c4-findings" data-testid="c4-findings">
            <h3 class="c4-findings-title">Findings</h3>
            @if (findings().length) {
              <ul>
                @for (f of findings(); track $index) {
                  <li data-testid="c4-finding">
                    <span class="severity" [class]="'severity severity-' + f.severity.toLowerCase()">{{ severityLabel(f) }}</span>
                    @if (findingLink(f); as link) {
                      <a class="entity-link" [routerLink]="link">{{ f.subject?.name }}</a>:
                    }
                    {{ f.message }}
                  </li>
                }
              </ul>
            } @else {
              <p class="muted" data-testid="c4-findings-none">Structurizr found nothing to fix.</p>
            }
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .c4-views { margin-top: 1.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .c4-header { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .c4-header h2 { margin: 0; margin-right: auto; }
    .c4-findings ul { margin: 0; padding-left: 1.25rem; }
    .c4-findings li { margin: 0.25rem 0; }
    .c4-findings-title { margin: 0.5rem 0; font-size: 1rem; }
    .severity { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; margin-right: 0.25rem; }
    .severity-error { color: var(--rq-tag-danger-fg); }
    .severity-warning { color: var(--rq-tag-warning-fg); }
    .entity-link { color: var(--p-primary-color); text-decoration: underline; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `],
})
export class C4ViewsComponent {
  readonly projectName = input.required<string>();
  /** Only this system's views; null for every system's. */
  readonly systemId = input<number | null>(null);
  readonly showFindings = input(false);
  /** Bump to reload, after the model changed. */
  readonly refreshKey = input(0);

  private readonly diagrams = inject(DiagramService);

  readonly allViews = signal<C4ViewDto[]>([]);
  readonly findings = signal<C4FindingDto[]>([]);
  readonly views = computed(() => {
    const system = this.systemId();
    return system == null ? this.allViews() : this.allViews().filter(v => v.system.id === system);
  });
  readonly viewOptions = computed(() => this.views().map((v, i) => ({ label: v.title, value: i })));
  readonly selectedIndex = signal(0);
  readonly selected = computed<C4ViewDto | null>(() => this.views().at(this.selectedIndex()) ?? this.views().at(0) ?? null);
  readonly diagram = signal<DiagramDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private generation = 0;

  private readonly loadViews = effect(() => {
    const project = this.projectName();
    this.refreshKey();
    const findings = this.showFindings();
    untracked(() => void this.reload(project, findings));
  });

  private readonly loadDiagram = effect(() => {
    const view = this.selected();
    untracked(() => void this.draw(view));
  });

  private async reload(project: string, findings: boolean): Promise<void> {
    try {
      const [views, found] = await Promise.all([
        this.diagrams.c4Views(project),
        findings ? this.diagrams.c4Findings(project) : Promise.resolve([] as C4FindingDto[]),
      ]);
      this.allViews.set(views);
      this.findings.set(found);
      if (this.selectedIndex() >= this.views().length) this.selectedIndex.set(0);
    } catch {
      this.allViews.set([]);
      this.findings.set([]);
    }
  }

  private async draw(view: C4ViewDto | null): Promise<void> {
    const generation = ++this.generation;
    if (!view || view.system.id == null) {
      this.diagram.set(null);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const d = await this.diagrams.c4View(this.projectName(), view.system.id, view.type);
      if (generation === this.generation) this.diagram.set(d);
    } catch {
      if (generation === this.generation) this.error.set('the view could not be loaded.');
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async downloadAs(format: 'plantuml' | 'c4plantuml'): Promise<void> {
    const view = this.selected();
    if (!view || view.system.id == null) return;
    try {
      const d = await this.diagrams.c4View(this.projectName(), view.system.id, view.type, format);
      this.diagrams.download(d, `${view.system.name}-${view.type}${format === 'c4plantuml' ? '-c4' : ''}`);
    } catch {
      this.error.set('the download failed.');
    }
  }

  severityLabel(f: C4FindingDto): string {
    return f.severity === 'ERROR' ? 'Error' : f.severity === 'WARNING' ? 'Warning' : 'Info';
  }

  findingLink(f: C4FindingDto): unknown[] | null {
    const s = f.subject;
    return s ? entityRoute(this.projectName(), s.entityType, s.id, s.entityKey) : null;
  }
}
