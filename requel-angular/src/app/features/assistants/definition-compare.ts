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
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  DefinitionScope, ProjectDefinitionDto, coverageLabel, revertNote,
} from '../../models/assistant-definition';
import { AppTagComponent } from '../../shared/app-tag';
import { DiffPart, wordDiff } from '../document-import/review-text';

/** One of the two definitions, as its column shows it. */
interface Side {
  key: 'current' | 'target';
  title: string;
  version: number;
  role: string;
  instructions: DiffPart[];
}

/** A setting both have, with each one's value. */
interface Setting { label: string; current: string; target: string }

/**
 * #638: a scope's copy of an AI definition beside the one that would apply if it were reverted. The
 * words that differ in the instructions are marked in each, and the other settings are listed with
 * the ones that differ marked. It says which is active now and which would be.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-definition-compare',
  standalone: true,
  imports: [NgTemplateOutlet, AppTagComponent],
  template: `
    <p class="note" data-testid="definition-compare-note">{{ note() }}</p>
    <div class="sides">
      @for (s of sides(); track s.key) {
        <section class="rq-panel" [attr.aria-labelledby]="'compare-' + s.key" [attr.data-testid]="'compare-' + s.key">
          <header>
            <h2 [id]="'compare-' + s.key" class="rq-heading">{{ s.title }}
              <app-tag [tone]="s.key === 'current' ? 'primary' : 'neutral'" [label]="'v' + s.version" /></h2>
            <p>{{ s.role }}</p>
          </header>
          <div class="body">
            <h3 class="rq-subheading">Instructions</h3>
            <p class="instructions"><ng-container [ngTemplateOutlet]="text" [ngTemplateOutletContext]="{ $implicit: s.instructions }" /></p>
            <h3 class="rq-subheading">Settings</h3>
            <dl>
              @for (row of settings(); track row.label) {
                <div [class.differs]="row.current !== row.target">
                  <dt>{{ row.label }}@if (row.current !== row.target) { <span class="flag">differs</span> }</dt>
                  <dd>{{ row[s.key] }}</dd>
                </div>
              }
            </dl>
          </div>
        </section>
      }
    </div>
    <p class="legend" data-testid="definition-compare-legend">{{ legend() }}</p>
    <ng-template #text let-parts>@for (part of parts; track $index) {@if (part.changed) {<mark>{{ part.text }}</mark>} @else {{{ part.text }}}}</ng-template>
  `,
  styles: [`
    :host { display: block; }
    p, dl, dd { margin: 0; }
    .note { margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4); border: 1px solid var(--rq-tag-info-border);
      border-radius: var(--rq-radius-md); background: var(--rq-tag-info-bg); color: var(--rq-tag-info-fg); }
    .sides { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: var(--rq-space-4); }
    section { min-width: 0; }
    header { padding: var(--rq-space-4); border-bottom: 1px solid var(--rq-card-border); }
    header h2 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    header p, dt, .legend { color: var(--p-text-secondary-color); }
    .body { padding: var(--rq-space-4); overflow-wrap: anywhere; }
    .instructions { margin: var(--rq-space-2) 0 var(--rq-space-4); white-space: pre-wrap; line-height: 1.6; }
    mark { padding: 0 1px; border-radius: 2px; background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); }
    dl > div { padding: var(--rq-space-2); border-radius: var(--rq-radius-md); }
    dl > .differs { background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); }
    .differs dt { color: inherit; }
    dt { font-size: var(--rq-font-size-sm); }
    .flag { margin-left: var(--rq-space-2); font-weight: var(--rq-font-weight-semibold); }
    dd { white-space: pre-line; }
    .legend { margin-top: var(--rq-space-3); }
  `],
})
export class DefinitionCompareComponent {
  readonly definition = input.required<ProjectDefinitionDto>();
  readonly target = input.required<ProjectDefinitionDto>();
  readonly scope = input.required<DefinitionScope>();

  readonly note = computed(() => revertNote(this.definition(), this.target()));
  readonly sides = computed<Side[]>(() => {
    const [current, target] = [this.definition(), this.target()];
    const words = wordDiff(current.instructions, target.instructions);
    const { kind, name } = this.scope();
    // The switch goes by key, so a revert doesn't turn it on.
    const off = current.enabled === false;
    return [
      { key: 'current', title: kind === 'organization' ? 'Organization override' : 'Project override', version: current.version,
        role: off ? `${name}'s definition, switched off now` : `Current definition for ${name}`, instructions: words.current },
      { key: 'target', title: target.source === 'ORGANIZATION' ? 'Organization' : 'Bundled', version: target.version,
        role: off ? `What a revert brings back, still switched off` : `Definition used if this ${kind} reverts its override`, instructions: words.proposed },
    ];
  });
  readonly settings = computed<Setting[]>(() => {
    const row = (label: string, value: (d: ProjectDefinitionDto) => string): Setting =>
      ({ label, current: value(this.definition()), target: value(this.target()) });
    return [
      row('Name', d => d.displayName),
      row('Applies to', scopeText),
      row('Context it reads', d => [...d.contextProviders].sort().join(', ') || 'None'),
      row('Finding types', d => d.vocabulary.map(v => v.description ? `${v.type}: ${v.description}` : v.type).sort().join('\n') || 'None'),
      row('Where it runs', d => d.localOnly ? 'Local AI provider only' : 'Any AI provider the project allows'),
    ];
  });
  readonly legend = computed(() => {
    const words = this.sides().some(s => s.instructions.some(p => p.changed));
    const settings = this.settings().some(s => s.current !== s.target);
    return words || settings ? 'Marked words and settings differ between the two.' : 'The two are the same.';
  });
}

/** The types a definition names, or what naming none means for its kind. */
function scopeText(d: ProjectDefinitionDto): string {
  if (d.scope.length) return coverageLabel(d.scope);
  return d.kind === 'POLICY' ? 'Every item type' : 'What no other definition covers';
}
