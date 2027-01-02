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
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ImportCandidateDto, ImportPayload, effectivePayload } from '../../models/document-import';
import { isModelItem } from './review-text';

/** The fields the edit dialog changes. */
export interface EditDraft {
  name: string;
  text: string;
  primaryActor: string;
  /** A use case's steps, one per line. */
  steps: string;
  /** #587: a container's system. */
  parent: string;
  technology: string;
  external: boolean;
  /** #587: a relationship's use cases, comma separated. */
  useCases: string;
}

/**
 * #503: edits what an import candidate would add before including it; the fields follow its type.
 * It hands the edit to the review, which saves it and closes the dialog, or gives back the reason.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-edit-dialog',
  standalone: true,
  imports: [ButtonModule, CheckboxModule, DialogModule, FormsModule, InputTextModule, SubmitErrorComponent, TextareaModule],
  template: `
    @let type = candidate().entityType;
    @let d = draft();
    <p-dialog [visible]="true" (visibleChange)="!$event && closed.emit()" [modal]="true" [focusOnShow]="true"
              header="Edit, then include" closeAriaLabel="Close" [style]="{ width: '36rem' }">
      <form (ngSubmit)="submit()" data-testid="import-edit-dialog">
        <app-submit-error [message]="missing() ?? error()" testid="import-edit-error" />
        @if (type !== 'ModelRelationship') {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-name">Name</label>
            <input id="import-edit-name" name="name" pInputText [(ngModel)]="d.name" maxlength="255"
                   data-testid="import-edit-name" />
          </div>
        }
        <div class="field rq-stack rq-gap-1">
          <label class="rq-label" for="import-edit-text">{{ type === 'Actor' || model() ? 'Description' : 'Text' }}</label>
          <textarea id="import-edit-text" name="text" pTextarea rows="4" [(ngModel)]="d.text"
                    data-testid="import-edit-text"></textarea>
        </div>
        @if (type === 'UseCase' || type === 'Story') {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-actor">Primary actor</label>
            <input id="import-edit-actor" name="primaryActor" pInputText [(ngModel)]="d.primaryActor"
                   data-testid="import-edit-actor" />
          </div>
        }
        @if (type === 'SolutionElement' && container()) {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-parent">System</label>
            <input id="import-edit-parent" name="parent" pInputText [(ngModel)]="d.parent"
                   data-testid="import-edit-parent" />
          </div>
        }
        @if (model()) {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-technology">Technology</label>
            <input id="import-edit-technology" name="technology" pInputText [(ngModel)]="d.technology"
                   maxlength="255" data-testid="import-edit-technology" />
          </div>
        }
        @if (type === 'SolutionElement' && !container()) {
          <div class="field checkbox rq-stack rq-gap-1">
            <p-checkbox inputId="import-edit-external" name="external" [binary]="true" [(ngModel)]="d.external"
                        data-testid="import-edit-external" />
            <label for="import-edit-external">External: a system the solution uses but doesn't build</label>
          </div>
        }
        @if (type === 'ModelRelationship') {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-use-cases">Use cases it realizes, comma separated</label>
            <input id="import-edit-use-cases" name="useCases" pInputText [(ngModel)]="d.useCases"
                   data-testid="import-edit-use-cases" />
          </div>
        }
        @if (stepsKept()) {
          <p class="field rq-quiet" data-testid="import-edit-steps-kept">This use case keeps its current steps, so the
            proposed ones aren't edited here.</p>
        } @else if (type === 'UseCase') {
          <div class="field rq-stack rq-gap-1">
            <label class="rq-label" for="import-edit-steps">Steps, one per line</label>
            <textarea id="import-edit-steps" name="steps" pTextarea rows="6" [(ngModel)]="d.steps"
                      data-testid="import-edit-steps"></textarea>
          </div>
        }
        <div class="rq-row rq-end">
          <p-button label="Cancel" [text]="true" type="button" (onClick)="closed.emit()" />
          <p-button label="Save and include" type="submit" [loading]="saving()" data-testid="import-edit-save" />
        </div>
      </form>
    </p-dialog>
  `,
  styles: [`
    .field { margin: 0 0 var(--rq-space-3); }
    .field.checkbox { flex-direction: row; align-items: center; gap: var(--rq-space-2); }
  `],
})
export class ReviewEditDialogComponent {
  readonly candidate = input.required<ImportCandidateDto>();
  readonly saving = input(false);
  /** Why the last save didn't go through. */
  readonly error = input<string | null>(null);

  /** The edited candidate, to save and include. */
  readonly save = output<ImportPayload>();
  readonly closed = output<void>();

  readonly missing = signal<string | null>(null);
  readonly model = computed(() => isModelItem(this.candidate()));
  /** #718: an update leaves the use case's own steps, so there are none to edit. */
  readonly stepsKept = computed(() => !!this.candidate().stepsKept);
  readonly container = computed(() => effectivePayload(this.candidate()).kind === 'CONTAINER');
  readonly draft = linkedSignal<EditDraft>(() => {
    const p = effectivePayload(this.candidate());
    return { name: p.name ?? '', text: p.text ?? '', primaryActor: p.primaryActor ?? '',
      steps: (p.steps ?? []).map(s => s.name).join('\n'), parent: p.parent ?? '',
      technology: p.technology ?? '', external: !!p.external, useCases: (p.useCases ?? []).join(', ') };
  });

  submit(): void {
    const c = this.candidate();
    const d = this.draft();
    if (!d.name.trim()) {
      this.missing.set('A name is required.');
      return;
    }
    this.missing.set(null);
    const base = effectivePayload(c);
    const edited: ImportPayload = { ...base, name: d.name.trim(), text: d.text.trim() };
    if (c.entityType === 'UseCase' || c.entityType === 'Story') {
      edited.primaryActor = d.primaryActor.trim() || undefined;
    }
    if (this.model()) {
      edited.technology = d.technology.trim() || null;
    }
    if (c.entityType === 'SolutionElement') {
      if (this.container()) {
        edited.parent = d.parent.trim() || null;
      } else {
        edited.external = d.external;
      }
    }
    if (c.entityType === 'ModelRelationship') {
      edited.name = base.name; // named by its ends, which don't change
      edited.useCases = d.useCases.split(',').map(u => u.trim()).filter(Boolean);
    }
    if (c.entityType === 'UseCase' && !this.stepsKept()) {
      const roles = new Map((base.steps ?? []).map(s => [s.name, s.actorRole ?? null]));
      edited.steps = d.steps.split('\n').map(line => line.trim()).filter(Boolean)
        .map(name => ({ name, actorRole: roles.get(name) ?? null }));
    }
    this.save.emit(edited);
  }
}
