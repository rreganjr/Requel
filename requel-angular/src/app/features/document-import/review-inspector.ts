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
  ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ButtonModule } from '@openng/optimus-ui/button';
import { AppTagComponent } from '../../shared/app-tag';
import { ImportCandidateDto, ImportDecision, ImportSessionDto, effectivePayload, isApplied } from '../../models/document-import';
import { candidateState, isModelItem, isUnresolved, isUpdate, stepText, typeName, wordDiff } from './review-text';

/**
 * #619: the selected candidate of an import's review: what it would add or change, what backs it,
 * and the buttons that include, edit or exclude it. An update shows the project's text beside the
 * proposed one with the changed words marked, and (#718) a use case's current steps beside the
 * proposed ones; a #587 model item says why it is needed, which
 * requirements it comes from and what the AI invented.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-inspector',
  standalone: true,
  imports: [AppTagComponent, ButtonModule, NgTemplateOutlet],
  template: `
    <button type="button" class="rq-action-link back" data-testid="import-back-to-list" (click)="back.emit()">
      <i class="pi pi-arrow-left" aria-hidden="true"></i> Back to candidates
    </button>
    @let c = candidate();
    @let p = payload();
    <section class="rq-panel" aria-labelledby="import-inspector-name" data-testid="import-inspector">
      <header class="part">
        <p class="type rq-quiet">{{ typeName(c.entityType) }}</p>
        <h2 #heading class="rq-heading" id="import-inspector-name" tabindex="-1">{{ p.name }}</h2>
        <div class="tags rq-wrap">
          @if (c.unchanged) {
            <app-tag tone="neutral" label="Unchanged" data-testid="import-candidate-unchanged" />
          } @else if (update() || (model() && c.matchedEntityId != null)) {
            <app-tag tone="info" [label]="model() ? 'Already in the project' : 'Updates existing'"
                     data-testid="import-candidate-update" />
          }
          @if (c.inferred && session().mode === 'PROPOSE') {
            <app-tag tone="warning" label="Inferred" data-testid="import-candidate-inferred" />
          }
          @if (model() && c.invented?.length) {
            <app-tag tone="warning" [label]="'Invented: ' + c.invented!.join(', ')"
                     data-testid="import-candidate-invented" />
          }
          @if (c.editedPayload) {
            <app-tag tone="neutral" label="Edited" data-testid="import-candidate-edited" />
          }
          @if (applied() || unresolved()) {
            <app-tag [tone]="state().tone" [label]="state().label" data-testid="import-candidate-outcome" />
          }
        </div>
      </header>

      <div #body class="part body rq-stack rq-gap-3 rq-focus-inset" tabindex="0" role="region" aria-label="Details">
        @if (c.applyMessage) {
          <div class="rq-strip" [class.problem]="unresolved()" data-testid="import-candidate-message">
            <h3 class="rq-label">{{ applied() ? 'When it was applied' : 'Not applied' }}</h3>
            <p class="rq-quiet">{{ c.applyMessage }}</p>
          </div>
        }
        @if (diff(); as d) {
          <div class="compare" data-testid="import-candidate-compare">
            <div class="side">
              <h3 class="rq-label">Current</h3>
              @if (d.renamed) { <p class="side-name rq-item-name">{{ c.matchedEntityName }}</p> }
              <p>
                @for (part of d.current; track $index) {
                  @if (part.changed) { <del>{{ part.text }}</del> } @else { <span>{{ part.text }}</span> }
                } @empty { <span class="rq-quiet">No text</span> }
              </p>
            </div>
            <div class="side">
              <h3 class="rq-label">Proposed</h3>
              @if (d.renamed) { <p class="side-name rq-item-name">{{ p.name }}</p> }
              <p>
                @for (part of d.proposed; track $index) {
                  @if (part.changed) { <ins>{{ part.text }}</ins> } @else { <span>{{ part.text }}</span> }
                } @empty { <span class="rq-quiet">No text</span> }
              </p>
            </div>
          </div>
        } @else if (p.text) {
          <p class="text">{{ p.text }}</p>
        }

        @if (c.entityType === 'SolutionElement') {
          <p data-testid="import-candidate-element">
            {{ p.kind === 'CONTAINER' ? 'Container in ' + (p.parent ?? '?') : p.external ? 'External system' : 'System' }}@if (p.technology) {, {{ p.technology }}}
          </p>
        }
        @if (c.entityType === 'ModelRelationship') {
          <p data-testid="import-candidate-relationship">
            {{ p.from?.name }} → {{ p.to?.name }}@if (p.technology) {, over {{ p.technology }}}
          </p>
          @if (p.useCases?.length) { <p>Realizes: {{ p.useCases!.join(', ') }}</p> }
        }
        @if (p.storyType) {
          <p data-testid="import-candidate-story-type">{{ p.storyType }} story@if (replaced().storyType; as now) {, instead of {{ now }}}</p>
        }
        @if (p.primaryActor) {
          <p data-testid="import-candidate-actor">Primary actor: {{ p.primaryActor }}@if (replaced().primaryActor; as now) {, instead of {{ now }}}</p>
        }
        @if (currentSteps(); as now) {
          <div class="compare">
            <div class="side">
              <h3 class="rq-label">Current steps</h3>
              <ol class="steps" data-testid="import-candidate-current-steps">
                @for (step of now; track $index) { <li>{{ stepText(step, c.matchedPayload?.primaryActor) }}</li> }
              </ol>
            </div>
            <div class="side">
              <h3 class="rq-label">Proposed steps</h3>
              <ng-container [ngTemplateOutlet]="proposedSteps" />
            </div>
          </div>
          <p class="rq-quiet" data-testid="import-candidate-steps-note">{{ c.stepsNote }}</p>
        } @else if (p.steps?.length) {
          <ng-container [ngTemplateOutlet]="proposedSteps" />
        }
        @if (p.goals?.length) { <p>Serves: {{ p.goals!.join(', ') }}</p> }
        @if (p.actors?.length) { <p>Also involves: {{ p.actors!.join(', ') }}</p> }

        @if (c.reason) {
          <div class="rq-strip" data-testid="import-candidate-reason"><h3 class="rq-label">Why it's needed</h3><p class="rq-quiet">{{ c.reason }}</p></div>
        }
        @if (model()) {
          <div class="rq-strip" data-testid="import-candidate-sources">
            <h3 class="rq-label">From the requirements</h3>
            <p class="rq-quiet rq-wrap">
              @for (k of c.sources ?? []; track k) { <code class="rq-key">{{ k }}</code> }
              @empty { <span class="rq-quiet">It names no requirement.</span> }
            </p>
            @if (c.sources?.length && c.sourcesFound === false) {
              <ng-container [ngTemplateOutlet]="unfound"
                [ngTemplateOutletContext]="{ $implicit: 'A key isn\\'t in the requirements: check what this really comes from.' }" />
            }
          </div>
        }
        @if (c.assumption) {
          <div class="rq-strip" data-testid="import-candidate-assumption"><h3 class="rq-label">Assumption</h3><p class="rq-quiet">{{ c.assumption }}</p></div>
        }
        @if (c.sourceExcerpt) {
          <div class="rq-strip" data-testid="import-candidate-excerpt">
            <h3 class="rq-label">{{ excerptFrom() }}</h3>
            <blockquote class="rq-quiet">“{{ c.sourceExcerpt }}”</blockquote>
            @if (!c.excerptFound) {
              <ng-container [ngTemplateOutlet]="unfound" [ngTemplateOutletContext]="{ $implicit: 'Not found in the '
                + (session().mode === 'PROPOSE' ? 'idea' : 'document') + ': check that this requirement is really there.' }" />
            }
          </div>
        }
      </div>

      @if (editable() && !applied()) {
        <div class="part actions rq-wrap">
          <button #include pButton type="button" class="include" [attr.aria-pressed]="c.decision === 'ACCEPTED'"
                  data-testid="import-candidate-accept" (click)="decide.emit('ACCEPTED')">
            <i class="pi pi-check" pButtonIcon aria-hidden="true"></i><span pButtonLabel>Include</span>
          </button>
          <button pButton type="button" severity="secondary" [outlined]="true"
                  data-testid="import-candidate-edit" (click)="edit.emit()">
            <i class="pi pi-pencil" pButtonIcon aria-hidden="true"></i><span pButtonLabel>Edit</span>
          </button>
          <button pButton type="button" severity="secondary" [text]="true" class="exclude"
                  [attr.aria-pressed]="c.decision === 'REJECTED'"
                  data-testid="import-candidate-reject" (click)="decide.emit('REJECTED')">
            <i class="pi pi-times" pButtonIcon aria-hidden="true"></i><span pButtonLabel>Exclude</span>
          </button>
          @if (c.decision !== 'PENDING') {
            <button pButton type="button" severity="secondary" [text]="true" class="later"
                    data-testid="import-candidate-reset" (click)="decideLater()">
              <span pButtonLabel>Decide later</span>
            </button>
          }
        </div>
      }
    </section>
    <ng-template #proposedSteps>
      <ol class="steps" data-testid="import-candidate-steps">
        @for (step of p.steps; track $index) { <li>{{ stepText(step, p.primaryActor) }}</li> }
      </ol>
    </ng-template>
    <ng-template #unfound let-note>
      <p class="unfound" data-testid="import-candidate-unfound">
        <i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ note }}</p>
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    /* #703: no higher than the page gives it. The text scrolls, between the name and the buttons. */
    section { display: flex; flex-direction: column; max-height: var(--review-detail-max, none); }
    .body { flex: 0 1 auto; min-height: 5rem; overflow-y: auto; }
    header, .actions { flex: none; }
    p, h3, blockquote { margin: 0; }
    h3 { margin-bottom: var(--rq-space-1); }
    .back { display: none; margin-bottom: var(--rq-space-3); }
    .part { padding: var(--rq-space-4) var(--rq-space-6); overflow-wrap: anywhere; }
    .part + .part { border-top: 1px solid var(--rq-card-border); }
    .type { font-weight: var(--rq-font-weight-semibold); }
    .tags:has(*) { margin-top: var(--rq-space-2); }
    .text, .side p, .rq-strip p { white-space: pre-line; }
    .rq-strip.problem { background: var(--rq-tag-warning-bg); }
    .rq-strip.problem > p, .rq-strip.problem > h3 { color: var(--rq-tag-warning-fg); }
    .compare { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap: var(--rq-space-3); }
    .side { padding: var(--rq-space-3) var(--rq-space-4); border: 1px solid var(--rq-card-border);
      border-radius: var(--rq-radius-lg); }
    .side p { white-space: pre-wrap; }
    del, ins { padding: 0 0.1em; border-radius: var(--rq-radius-sm); }
    del { background: var(--rq-tag-danger-bg); color: var(--rq-tag-danger-fg); }
    ins { background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); }
    .steps { margin: 0; padding-left: var(--rq-space-6); }
    .rq-strip > .unfound { margin-top: var(--rq-space-2); color: var(--rq-tag-warning-fg);
      font-weight: var(--rq-font-weight-semibold); }
    .actions .include[aria-pressed='true'], .actions .include[aria-pressed='true']:hover { background: var(--rq-tag-success-bg); border-color: currentColor; color: var(--rq-tag-success-fg); }
    .actions .exclude[aria-pressed='true'], .actions .exclude[aria-pressed='true']:hover { background: var(--rq-tag-neutral-bg); border-color: currentColor; }
    .later { margin-left: auto; }

    @media (max-width: 64rem) {
      .back { display: inline-flex; }
      .part { padding: var(--rq-space-4); }
    }
  `],
})
export class ReviewInspectorComponent {
  readonly session = input.required<ImportSessionDto>();
  readonly candidate = input.required<ImportCandidateDto>();
  /** Whether the user may decide; without it the candidate is only shown. */
  readonly editable = input(false);

  readonly decide = output<ImportDecision>();
  readonly edit = output<void>();
  /** On a narrow window the inspector takes the list's place: go back to the list. */
  readonly back = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly include = viewChild<ElementRef<HTMLElement>>('include');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');

  readonly payload = computed(() => effectivePayload(this.candidate()));
  readonly model = computed(() => isModelItem(this.candidate()));
  readonly update = computed(() => isUpdate(this.candidate()));
  readonly applied = computed(() => isApplied(this.candidate()));
  readonly unresolved = computed(() => isUnresolved(this.candidate()));
  readonly state = computed(() => candidateState(this.candidate()));
  readonly excerptFrom = computed(() => {
    const s = this.session();
    return s.mode === 'PROPOSE' ? 'From your idea' : `From ${s.fileName ?? s.sourceTitle}`;
  });
  /** The current and proposed text of an update, or null for anything else. */
  readonly diff = computed(() => {
    const c = this.candidate();
    if (!this.update()) return null;
    return { ...wordDiff(c.matchedEntityText ?? '', this.payload().text ?? ''),
      renamed: !!c.matchedEntityName && c.matchedEntityName !== this.payload().name };
  });

  /** #718: what the matched item has besides its name and text, while the two are compared. */
  private readonly current = computed(() => {
    const c = this.candidate();
    return !this.applied() && (this.update() || c.stepsKept) ? c.matchedPayload ?? null : null;
  });
  /** #718: the use case's own steps, when the candidate proposes some too. */
  readonly currentSteps = computed(() => {
    const steps = this.current()?.steps ?? [];
    return steps.length && this.payload().steps?.length ? steps : null;
  });
  /** #718: the story type and primary actor that the update takes away. */
  readonly replaced = computed(() => {
    const now = this.current();
    const p = this.payload();
    return { storyType: other(now?.storyType, p.storyType), primaryActor: other(now?.primaryActor, p.primaryActor) };
  });

  readonly typeName = typeName;
  readonly stepText = stepText;

  private readonly candidateId = computed(() => this.candidate().id);

  constructor() {
    // Another candidate's text starts at its top, however far the last one was scrolled.
    effect(() => {
      this.candidateId();
      const body = this.body()?.nativeElement;
      if (body) body.scrollTop = 0;
    });
  }

  /** The button goes away with the decision it takes back, so the focus moves to Include. */
  decideLater(): void {
    this.include()?.nativeElement.focus();
    this.decide.emit('PENDING');
  }

  /** On a narrow window, where the list has just made way for the inspector, moves the focus to it. */
  focusIfAlone(): void {
    if (this.host.nativeElement.querySelector<HTMLElement>('.back')?.offsetParent) {
      this.heading().nativeElement.focus();
    }
  }

  /** Back to the Edit button once the edit dialog closes. */
  focusEdit(): void {
    this.host.nativeElement.querySelector<HTMLElement>('[data-testid="import-candidate-edit"]')?.focus();
  }
}

/** The current value when it isn't the proposed one, as names are matched: whatever their case. */
function other(current: string | undefined, proposed: string | undefined): string | null {
  return current && current.trim().toLowerCase() !== proposed?.trim().toLowerCase() ? current : null;
}
