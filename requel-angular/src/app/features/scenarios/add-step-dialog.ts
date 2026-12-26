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
  ChangeDetectionStrategy, Component, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { startWith, switchMap } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { ScenarioDto, StepSummaryDto } from '../../models/scenario';
import { ActorRoleChoice, actionOf, actorOf } from '../../shared/actor-role';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { StepFieldsComponent, StepForm, stepForm } from './step-fields';
import { NameTaken, SequenceRow, linkedRow, nameTaken, newRow, roleOf } from './step-sequence';

/** How many steps the list shows at once; the search finds the rest. */
const SHOWN = 50;

/**
 * #628: Add step, at the place it was asked for: one of the project's steps, which links the same record,
 * or a new one. The row goes into the draft, and nothing is saved until the scenario is.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-add-step-dialog',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, IconField, InputIcon, InputText, SelectButtonModule, ErrorStateComponent,
    LoadingStateComponent, StepFieldsComponent],
  template: `
    <p-dialog [visible]="at() !== null" (visibleChange)="!$event && closed.emit()" header="Add step" [modal]="true"
              [focusOnShow]="false" [dismissableMask]="mode() === 'reuse'" closeAriaLabel="Close" appendTo="body" [style]="{ width: '40rem' }"
              [breakpoints]="{ '42rem': '95vw' }" data-testid="add-step-dialog" (onShow)="focusField()">
      @if (at() !== null) {
        <p class="place" data-testid="add-step-place">
          @if (after(); as row) { Insert after step {{ at() }}, <strong>{{ actionOf(row) }}</strong>. }
          @else if (rows().length) { Insert before step 1, <strong>{{ actionOf(rows()[0]) }}</strong>. }
          @else { This is the scenario's first step. }
        </p>
        <p-selectbutton [options]="modes" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="mode()"
                        (ngModelChange)="mode.set($event)" aria-label="Which step to add" data-testid="add-step-mode" />
        @if (mode() === 'reuse') {
          <p-iconfield class="search">
            <p-inputicon styleClass="pi pi-search" />
            <input pInputText id="add-step-search" class="w-full" type="text" [ngModel]="query()" (ngModelChange)="query.set($event)"
                   placeholder="Search the project's steps" aria-label="Search the project's steps" autocomplete="off"
                   data-testid="add-step-search" />
          </p-iconfield>
          @if (steps(); as all) {
            <p class="rq-visually-hidden" role="status">{{ found().length }} {{ found().length === 1 ? 'step' : 'steps' }}</p>
            @if (found().length) {
              <ul class="found" data-testid="add-step-list">
                @for (step of shown(); track step.id) {
                  <li class="found-step" data-testid="add-step-option">
                    <span class="found-text">
                      <span class="found-name">{{ actionLabel(step) }}</span>&ngsp;
                      <span class="found-meta">{{ meta(step) }}</span>
                    </span>
                    <p-button label="Reuse step" icon="pi pi-link" severity="secondary" [outlined]="true"
                              [ariaLabel]="'Reuse step ' + actionLabel(step)" data-testid="add-step-reuse" (onClick)="reuse(step)" />
                  </li>
                }
              </ul>
              @if (found().length > shown().length) {
                <p class="found-more">The first {{ shown().length }} of {{ found().length }} steps. Search to find another.</p>
              }
            } @else {
              <div class="none" data-testid="add-step-none">
                <p>{{ query().trim() ? 'No other step matches "' + query().trim() + '".'
                      : all.length ? 'Every step in this project is in this scenario already.' : 'This project has no steps to reuse yet.' }}</p>
                <button type="button" class="rq-action-link" data-testid="add-step-write-instead" (click)="writeInstead()">
                  <i class="pi pi-pencil" aria-hidden="true"></i> Write it as a new step
                </button>
              </div>
            }
          } @else if (failed()) {
            <app-error-state message="The project's steps could not be loaded." testid="add-step-error" (retry)="retry.emit()" />
          } @else {
            <app-loading-state label="Loading the project's steps…" testid="add-step-loading" />
          }
        } @else {
          <form class="write" (submit)="$event.preventDefault(); add(false)">
            <app-step-fields [form]="form()" [roleChoices]="roleChoices()" [submitted]="submitted()" idPrefix="add-step" />
            @if (taken(); as t) {
              <div class="taken" role="alert" data-testid="add-step-taken">
                <span>{{ t.message }}</span>
                @if (t.reuse; as step) {
                  <p-button label="Reuse step" icon="pi pi-link" size="small" severity="secondary" [outlined]="true"
                            data-testid="add-step-reuse-taken" (onClick)="reuse(step)" />
                }
              </div>
            }
            <!-- Enter in a field adds the step. -->
            <button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
          </form>
        }
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="add-step-cancel" (onClick)="closed.emit()" />
        @if (mode() === 'write') {
          <p-button label="Add and write another" severity="secondary" [outlined]="true" data-testid="add-step-another"
                    (onClick)="add(true)" />
          <p-button label="Add step" icon="pi pi-plus" data-testid="add-step-add" (onClick)="add(false)" />
        }
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .place { margin: 0 0 var(--rq-space-4); color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .place strong { color: var(--p-text-color); }
    /* The default grey is under AA on the toggle's own background. */
    p-selectbutton { --p-togglebutton-color: var(--p-text-secondary-color); }
    .search { display: block; margin: var(--rq-space-4) 0; }
    .found { max-height: 22rem; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
    .found-step { display: flex; align-items: center; justify-content: space-between; gap: var(--rq-space-4);
      padding: var(--rq-space-3) var(--rq-space-1); border-top: 1px solid var(--rq-card-border); }
    .found-text { display: flex; flex-direction: column; min-width: 0; }
    .found-name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .found-meta, .found-more { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .found-step p-button { flex: none; }
    .none { padding: var(--rq-space-4) 0; }
    .none p { margin: 0 0 var(--rq-space-2); }
    .write { margin-top: var(--rq-space-2); }
    .taken { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2);
      padding: var(--rq-space-3) var(--rq-space-4); border-radius: var(--rq-radius-md);
      background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg);
      /* The button takes the notice's own colour: the secondary grey is under AA on it. */
      --p-button-outlined-secondary-color: currentColor; --p-button-outlined-secondary-border-color: currentColor; }
  `],
})
export class AddStepDialogComponent {
  /** The place for the new row, or null while the dialog is closed. */
  readonly at = input.required<number | null>();
  readonly rows = input.required<readonly SequenceRow[]>();
  /** The project's steps, or null until they are loaded. */
  readonly steps = input.required<readonly StepSummaryDto[] | null>();
  readonly failed = input(false);
  readonly scenarios = input<readonly ScenarioDto[]>([]);
  readonly roleChoices = input.required<ActorRoleChoice[]>();
  readonly primaryActorName = input<string | null>(null);
  /** The type a new step starts with: the scenario's own. */
  readonly defaultType = input('Primary');

  /** A row to put in, and whether the dialog stays open for the next one. */
  readonly added = output<{ row: SequenceRow; another: boolean }>();
  readonly closed = output<void>();
  readonly retry = output<void>();

  readonly modes = [{ label: 'Reuse existing', value: 'reuse' as const }, { label: 'Write new', value: 'write' as const }];
  readonly mode = signal<'reuse' | 'write'>('reuse');
  readonly query = signal('');
  readonly submitted = signal(false);
  readonly form = signal<StepForm>(stepForm({ who: '', name: '', type: 'Primary', text: '' }));

  private readonly injector = inject(Injector);
  private readonly typedName = toSignal(toObservable(this.form).pipe(
    switchMap(form => form.controls.name.valueChanges.pipe(startWith(form.controls.name.value))), takeUntilDestroyed()),
    { initialValue: '' });
  /** Said as soon as it is known, since the save would be refused for it. */
  readonly taken = computed<NameTaken | null>(() => this.mode() !== 'write' ? null
    : nameTaken(this.typedName(), this.rows(), this.steps() ?? [], this.scenarios()));

  readonly after = computed(() => {
    const at = this.at();
    return at ? this.rows()[at - 1] ?? null : null;
  });

  /** The steps that match, without the ones this scenario has. */
  readonly found = computed(() => {
    const here = new Set(this.rows().map(r => r.stepId));
    const wanted = this.query().trim().toLowerCase();
    return (this.steps() ?? []).filter(s => !here.has(s.id)
      && (!wanted || s.name.toLowerCase().includes(wanted) || (s.displayName ?? '').toLowerCase().includes(wanted)));
  });
  readonly shown = computed(() => this.found().slice(0, SHOWN));

  constructor() {
    let open = false;
    effect(() => {
      const opened = this.at() !== null;
      if (opened && !open) untracked(() => this.start());
      open = opened;
    });
    // With nothing to reuse, start with writing one.
    effect(() => {
      if (this.at() !== null && this.steps()?.length === 0) untracked(() => this.mode.set('write'));
    });
  }

  private start(): void {
    this.query.set('');
    this.write('', this.defaultType());
  }

  /** An empty form, or one with the name that was searched for. */
  private write(name: string, type: string): void {
    this.form.set(stepForm({ who: '', name, type, text: '' }));
    this.submitted.set(false);
  }

  writeInstead(): void {
    this.write(this.query().trim(), this.defaultType());
    this.mode.set('write');
    this.focusField();
  }

  reuse(step: StepSummaryDto): void {
    this.added.emit({ row: linkedRow(step), another: false });
  }

  add(another: boolean): void {
    this.submitted.set(true);
    const form = this.form();
    if (form.invalid || this.taken()) {
      form.markAllAsTouched();
      return;
    }
    const content = form.getRawValue();
    this.added.emit({ row: newRow({ ...content, name: content.name.trim() }), another });
    if (another) {
      this.write('', content.type);
      this.focusField();
    }
  }

  /** The search, or the new step's name. The dialog is on the page's body, outside this component. */
  focusField(): void {
    const id = this.mode() === 'reuse' ? 'add-step-search' : 'add-step-name';
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  actionOf(row: SequenceRow): string {
    return actionOf(row.content.name, roleOf(row));
  }

  actionLabel(step: StepSummaryDto): string {
    return actionOf(step.name, step);
  }

  /** Who does the step, and where it is used. */
  meta(step: StepSummaryDto): string {
    const names = step.usedInNames ?? [];
    const used = names.length > 2 ? `${names[0]} and ${names.length - 1} other scenarios`
      : names.length ? names.join(' and ') : `${step.usedIn} ${step.usedIn === 1 ? 'scenario' : 'scenarios'}`;
    return [actorOf(step, this.primaryActorName()), `Used in ${used}`].filter(Boolean).join(' · ');
  }
}
