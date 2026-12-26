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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { Textarea } from '@openng/optimus-ui/textarea';
import { GoalService } from '../../../core/goal.service';
import { ACTOR_KIND_LABELS } from '../../../models/actor';
import { DRAFT_ITEM_TYPES, DraftItem, DraftItemType, DraftStep, draftItemName, draftItemType, newDraftItem, removedWith }
  from '../../../models/domain-draft';
import { GoalRelationTypeDto } from '../../../models/goal';
import { AppFieldComponent, AppFieldControlDirective } from '../../../shared/app-field';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../../shared/validation-limits';
import { DomainDraftStore } from './domain-draft-store';
import { DomainLinksComponent } from './domain-links';
import { DomainStepsComponent } from './domain-steps';

const CONSTRAINT = 'constraint';

/** What each kind of solution element sits in. A system sits in nothing. */
const PARENT_KINDS: Record<string, string[]> = { SYSTEM: [], CONTAINER: ['SYSTEM'], COMPONENT: ['CONTAINER'], MODULE: ['COMPONENT', 'MODULE'] };

/** The types that have a list of links to others. */
const LINKS: Record<'actors' | 'goals' | 'stories' | 'scenarios' | 'useCases', DraftItemType[]> = {
  actors: ['STORY', 'USE_CASE'], goals: ['ACTOR', 'STORY', 'USE_CASE', 'STAKEHOLDER'], stories: ['USE_CASE'],
  scenarios: ['STORY', 'USE_CASE'], useCases: ['MODEL_RELATIONSHIP'],
};

interface Choice { label: string; value: string }

/**
 * #646: an item of a domain's draft, new or not, with the fields its type has. Saving gives it to the page,
 * which puts it in the draft; nothing is sent.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-item-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, DialogModule, ButtonModule, InputText, SelectModule, Textarea, AppFieldComponent,
    AppFieldControlDirective, DomainLinksComponent, DomainStepsComponent],
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancelled.emit()" [modal]="true" [focusOnShow]="true" appendTo="body"
              [header]="title()" closeAriaLabel="Close" [style]="{ width: '44rem' }" [breakpoints]="{ '760px': '96vw' }">
      <form id="domain-item-form" [formGroup]="form" (ngSubmit)="save()" data-testid="draft-item-dialog">
        <p class="note" data-testid="draft-item-note"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ note() }}</p>
        @if (!item()) {
          <app-field label="Type" controlId="draftItemType" [stacked]="true" [divider]="false">
            <p-select appFieldControl inputId="draftItemType" [options]="types" optionLabel="label" optionValue="type" appendTo="body"
                      [formControl]="type" data-testid="draft-item-type" />
          </app-field>
        }
        @if (kindOf() === 'MODEL_RELATIONSHIP') {
          <div class="pair">
            <app-field label="From" controlId="draftItemFrom" [control]="form.controls.from" [submitted]="submitted()" [stacked]="true" [divider]="false">
              <p-select appFieldControl inputId="draftItemFrom" [options]="ends()" optionLabel="label" optionValue="value" appendTo="body"
                        placeholder="Choose where it starts" formControlName="from" data-testid="draft-item-from" />
            </app-field>
            <app-field label="To" controlId="draftItemTo" [control]="form.controls.to" [submitted]="submitted()" [stacked]="true" [divider]="false"
                       [errorMessages]="{ actors: 'A relationship joins two actors only through a solution element.', same: 'Choose another end.' }">
              <p-select appFieldControl inputId="draftItemTo" [options]="ends()" optionLabel="label" optionValue="value" appendTo="body"
                        placeholder="Choose where it ends" formControlName="to" data-testid="draft-item-to" />
            </app-field>
          </div>
        } @else {
          <app-field label="Name" [control]="form.controls.name" [submitted]="submitted()" [stacked]="true" [divider]="false"
                     [errorMessages]="{ duplicate: duplicateMessage() }">
            <input appFieldControl pInputText formControlName="name" [attr.maxlength]="nameMax" data-testid="draft-item-name" />
          </app-field>
        }
        <app-field [label]="kindOf() === 'GLOSSARY_TERM' ? 'Definition' : 'Description'" [stacked]="true" [divider]="false">
          <textarea appFieldControl pTextarea rows="3" formControlName="text" data-testid="draft-item-text"></textarea>
        </app-field>

        @switch (kindOf()) {
          @case ('GOAL') {
            <label class="check"><input type="checkbox" formControlName="constraint" data-testid="draft-item-constraint" />
              This goal is a constraint the project has to respect</label>
            @if (item() && relations().length > 0) {
              <div data-testid="draft-item-relations">
                <p class="rq-label">Relations to other goals</p>
                <ul>
                  @for (relation of relations(); track $index) {
                    <li>{{ relationLabel(relation.type) }} {{ nameOf(relation.goal) }}
                      <p-button icon="pi pi-times" severity="secondary" [text]="true" [rounded]="true"
                                [ariaLabel]="'Remove the relation to ' + nameOf(relation.goal)" (onClick)="removeRelation($index)" /></li>
                  }
                </ul>
              </div>
            }
            @if (others('GOAL').length > 0 && relationTypes().length > 0) {
              <div class="pair relation">
                <p-select [options]="relationTypes()" optionLabel="label" optionValue="value" appendTo="body" [formControl]="relationType"
                          placeholder="Relation" ariaLabel="Relation to another goal" />
                <p-select [options]="others('GOAL')" optionLabel="label" optionValue="value" appendTo="body" [formControl]="relationGoal"
                          placeholder="Goal" ariaLabel="The other goal" />
                <p-button label="Add relation" severity="secondary" [outlined]="true" [disabled]="!relationType.value || !relationGoal.value"
                          (onClick)="addRelation()" />
              </div>
            }
          }
          @case ('ACTOR') {
            <app-field label="Kind" helper="Person, or another system such as a payment provider." controlId="draftItemKind" [stacked]="true" [divider]="false">
              <p-select appFieldControl inputId="draftItemKind" [options]="actorKinds" optionLabel="label" optionValue="value" appendTo="body"
                        formControlName="kind" data-testid="draft-item-kind" />
            </app-field>
          }
          @case ('STORY') {
            <div class="pair">
              <app-field label="Story type" controlId="draftItemStoryType" [stacked]="true" [divider]="false">
                <p-select appFieldControl inputId="draftItemStoryType" [options]="storyTypes" optionLabel="label" optionValue="value" appendTo="body"
                          formControlName="storyType" />
              </app-field>
              <app-field label="Primary actor" [optional]="true" controlId="draftItemActor" [stacked]="true" [divider]="false">
                <p-select appFieldControl inputId="draftItemActor" [options]="others('ACTOR')" optionLabel="label" optionValue="value" appendTo="body"
                          [showClear]="true" placeholder="None" formControlName="primaryActor" data-testid="draft-item-actor" />
              </app-field>
            </div>
          }
          @case ('USE_CASE') {
            <div class="pair">
              <app-field label="Primary actor" helper="Who the use case is for." controlId="draftItemActor" [control]="form.controls.primaryActor"
                         [submitted]="submitted()" [stacked]="true" [divider]="false" [errorMessages]="{ required: actorMissing() }">
                <p-select appFieldControl inputId="draftItemActor" [options]="others('ACTOR')" optionLabel="label" optionValue="value" appendTo="body"
                          placeholder="Choose an actor" formControlName="primaryActor" data-testid="draft-item-actor" />
              </app-field>
              <app-field label="Main scenario" [optional]="true" controlId="draftItemScenario" [stacked]="true" [divider]="false">
                <p-select appFieldControl inputId="draftItemScenario" [options]="others('SCENARIO')" optionLabel="label" optionValue="value"
                          appendTo="body" [showClear]="true" placeholder="None" formControlName="scenario" data-testid="draft-item-scenario" />
              </app-field>
            </div>
          }
          @case ('SCENARIO') {
            <app-domain-steps [(steps)]="steps" [actors]="others('ACTOR')" [scenarios]="others('SCENARIO')" />
          }
          @case ('GLOSSARY_TERM') {
            <app-field label="Synonym of" [optional]="true" controlId="draftItemTerm" [stacked]="true" [divider]="false">
              <p-select appFieldControl inputId="draftItemTerm" [options]="others('GLOSSARY_TERM')" optionLabel="label" optionValue="value"
                        appendTo="body" [showClear]="true" placeholder="None" formControlName="canonicalTerm" />
            </app-field>
          }
          @case ('SOLUTION_ELEMENT') {
            <div class="pair">
              <app-field label="Kind" controlId="draftItemElementKind" [stacked]="true" [divider]="false">
                <p-select appFieldControl inputId="draftItemElementKind" [options]="elementKinds" optionLabel="label" optionValue="value"
                          appendTo="body" formControlName="kind" data-testid="draft-item-element-kind" />
              </app-field>
              @if (value().kind !== 'SYSTEM') {
                <app-field label="Inside" controlId="draftItemParent" [control]="form.controls.parent" [submitted]="submitted()" [stacked]="true"
                           [divider]="false" [errorMessages]="{ required: parentMissing() }">
                  <p-select appFieldControl inputId="draftItemParent" [options]="parents()" optionLabel="label" optionValue="value" appendTo="body"
                            placeholder="Choose what it is part of" formControlName="parent" data-testid="draft-item-parent" />
                </app-field>
              }
            </div>
          }
        }
        @if (kindOf() === 'SOLUTION_ELEMENT' || kindOf() === 'MODEL_RELATIONSHIP') {
          <app-field label="Technology" [optional]="true" [stacked]="true" [divider]="false">
            <input appFieldControl pInputText formControlName="technology" maxlength="255" />
          </app-field>
        }
        @if (kindOf() === 'SOLUTION_ELEMENT' && value().kind === 'SYSTEM') {
          <label class="check"><input type="checkbox" formControlName="external" /> Someone else runs this system</label>
        }
        @if (has('actors')) { <app-domain-links label="Actors" [options]="others('ACTOR')" [(value)]="actors" testid="draft-item-actors" /> }
        @if (has('goals')) { <app-domain-links label="Goals" [options]="others('GOAL')" [(value)]="goals" testid="draft-item-goals" /> }
        @if (has('stories')) { <app-domain-links label="Stories" [options]="others('STORY')" [(value)]="stories" /> }
        @if (has('scenarios')) {
          <app-domain-links [label]="kindOf() === 'USE_CASE' ? 'Other scenarios' : 'Scenarios'" [options]="otherScenarios()" [(value)]="scenarios" />
        }
        @if (has('useCases')) { <app-domain-links label="Use cases it realizes" [options]="others('USE_CASE')" [(value)]="useCases" /> }
        @if (kindOf() !== 'GLOSSARY_TERM') {
          <app-field label="Tags" [optional]="true" helper="Separate them with commas. For a tag with a category, enter category:value."
                     [stacked]="true" [divider]="false">
            <input appFieldControl pInputText formControlName="tags" data-testid="draft-item-tags" />
          </app-field>
        }
      </form>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" data-testid="draft-item-cancel" (onClick)="cancelled.emit()" />
        <p-button [label]="item() ? 'Update item' : 'Add item'" icon="pi pi-check" data-testid="draft-item-save" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    form { display: grid; gap: var(--rq-space-2); grid-template-columns: minmax(0, 1fr); }
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .note { color: var(--p-text-secondary-color); }
    .note .pi { color: var(--p-primary-color); }
    .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 0 var(--rq-space-4); align-items: start; }
    .pair.relation { gap: var(--rq-space-2); align-items: center; }
    input[pInputText], textarea, p-select { width: 100%; }
    .check { display: flex; align-items: center; gap: var(--rq-space-2); min-height: 2.5rem; }
    .check input { flex: none; width: 1.1rem; height: 1.1rem; margin: 0; accent-color: var(--p-primary-color); }
  `],
})
export class DomainItemDialogComponent implements OnInit {
  private readonly content = inject(DomainDraftStore).content;
  private readonly goalService = inject(GoalService);

  /** The item to change, or null for a new one. */
  readonly item = input.required<DraftItem | null>();
  /** Who gets the item: every project, or one that chooses an answer. */
  readonly note = input.required<string>();
  readonly saved = output<DraftItem>();
  readonly cancelled = output<void>();

  readonly types = DRAFT_ITEM_TYPES;
  readonly nameMax = ARTIFACT_NAME_MAX_LENGTH;
  readonly actorKinds: Choice[] = (['PERSON', 'SYSTEM'] as const).map(value => ({ value, label: ACTOR_KIND_LABELS[value] }));
  readonly elementKinds: Choice[] = [{ value: 'SYSTEM', label: 'System' }, { value: 'CONTAINER', label: 'Container' },
    { value: 'COMPONENT', label: 'Component' }, { value: 'MODULE', label: 'Module' }];
  readonly storyTypes: Choice[] = [{ value: 'Success', label: 'Success' }, { value: 'Exception', label: 'Exception' }];

  readonly type = new FormControl<DraftItemType>('GOAL', { nonNullable: true });
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: c => this.checkName(c) }),
    text: new FormControl('', { nonNullable: true }),
    tags: new FormControl('', { nonNullable: true }),
    constraint: new FormControl(false, { nonNullable: true }),
    kind: new FormControl<string | null>(null),
    technology: new FormControl('', { nonNullable: true }),
    external: new FormControl(false, { nonNullable: true }),
    parent: new FormControl<string | null>(null, c => this.checkParent(c)),
    storyType: new FormControl<string | null>('Success'),
    canonicalTerm: new FormControl<string | null>(null),
    primaryActor: new FormControl<string | null>(null, c => this.requiredFor(c, 'USE_CASE')),
    scenario: new FormControl<string | null>(null),
    from: new FormControl<string | null>(null, c => this.requiredFor(c, 'MODEL_RELATIONSHIP')),
    to: new FormControl<string | null>(null, c => this.checkTo(c)),
  });
  readonly actors = signal<string[]>([]);
  readonly goals = signal<string[]>([]);
  readonly stories = signal<string[]>([]);
  readonly scenarios = signal<string[]>([]);
  readonly useCases = signal<string[]>([]);
  readonly steps = signal<DraftStep[]>([]);
  readonly relations = signal<{ type: string; goal: string }[]>([]);
  readonly relationType = new FormControl<string | null>(null);
  readonly relationGoal = new FormControl<string | null>(null);
  readonly relationTypes = signal<GoalRelationTypeDto[]>([]);
  readonly submitted = signal(false);

  readonly value = signal(this.form.getRawValue());
  readonly kindOf = toSignal(this.type.valueChanges, { initialValue: this.type.value });
  readonly title = computed(() => this.item() ? `Edit ${draftItemType(this.kindOf()).label.toLowerCase()}` : 'Add item');

  /** Both ends of a relationship: actors and solution elements, itself never one. */
  readonly ends = computed(() => [...this.others('ACTOR'), ...this.others('SOLUTION_ELEMENT')]);
  readonly parents = computed(() => {
    const kinds = PARENT_KINDS[this.value().kind ?? ''] ?? [];
    const inside = new Set(this.item() ? removedWith(this.content()!, this.item()!.id).map(i => i.id) : []);
    return this.others('SOLUTION_ELEMENT').filter(o =>
      !inside.has(o.value) && kinds.includes(this.content()!.items.find(i => i.id === o.value)?.kind ?? ''));
  });
  readonly otherScenarios = computed(() => this.others('SCENARIO').filter(o => this.kindOf() !== 'USE_CASE' || o.value !== this.value().scenario));

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.value.set(this.form.getRawValue()));
    this.type.valueChanges.pipe(takeUntilDestroyed()).subscribe(type => {
      // what is typed so far stays; the kinds differ from type to type
      this.form.patchValue({ kind: type === 'SOLUTION_ELEMENT' ? 'SYSTEM' : type === 'ACTOR' ? 'PERSON' : null });
      this.checkAgain();
    });
    this.form.controls.kind.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      queueMicrotask(() => {
        if (this.type.value === 'SOLUTION_ELEMENT' && !this.parents().some(o => o.value === this.form.value.parent)) {
          this.form.patchValue({ parent: null });
        }
        this.checkAgain();
      });
    });
    this.form.controls.from.valueChanges.pipe(takeUntilDestroyed()).subscribe(() =>
      queueMicrotask(() => this.form.controls.to.updateValueAndValidity()));
  }

  ngOnInit(): void {
    const item = this.item();
    if (item) {
      this.type.setValue(item.type);
      this.form.setValue({
        name: item.name ?? '', text: item.text ?? '', constraint: item.type === 'GOAL' && item.tags.includes(CONSTRAINT),
        tags: item.tags.filter(t => item.type !== 'GOAL' || t !== CONSTRAINT).join(', '),
        kind: item.type === 'ACTOR' ? item.kind ?? 'PERSON' : item.kind, technology: item.technology ?? '', external: item.external,
        parent: item.parent, storyType: item.storyType, canonicalTerm: item.canonicalTerm, primaryActor: item.primaryActor,
        scenario: item.type === 'USE_CASE' ? item.scenarios[0] ?? null : null, from: item.from, to: item.to,
      });
      this.actors.set(item.actors);
      this.goals.set(item.goals);
      this.stories.set(item.stories);
      this.scenarios.set(item.type === 'USE_CASE' ? item.scenarios.slice(1) : item.scenarios);
      this.useCases.set(item.useCases);
      this.steps.set(item.steps);
      this.relations.set(item.relations);
    }
    this.goalService.getRelationTypes().then(types => this.relationTypes.set(types), () => undefined);
  }

  has(field: 'actors' | 'goals' | 'stories' | 'scenarios' | 'useCases'): boolean {
    return LINKS[field].includes(this.kindOf());
  }

  /** The domain's other items of a type, by name. */
  others(type: DraftItemType): Choice[] {
    const content = this.content()!;
    return content.items.filter(i => i.type === type && i.id !== this.item()?.id)
      .map(i => ({ value: i.id, label: draftItemName(content, i) })).sort((a, b) => a.label.localeCompare(b.label));
  }

  nameOf(id: string): string {
    const item = this.content()!.items.find(i => i.id === id);
    return item ? draftItemName(this.content()!, item) : id;
  }

  relationLabel(type: string): string {
    return this.relationTypes().find(t => t.value === type)?.label ?? type;
  }

  addRelation(): void {
    const added = { type: this.relationType.value!, goal: this.relationGoal.value! };
    // the project keeps one relation from a goal to another
    this.relations.update(all => [...all.filter(r => r.goal !== added.goal), added]);
    this.relationGoal.reset();
  }

  removeRelation(index: number): void {
    this.relations.update(all => all.filter((_, i) => i !== index));
  }

  duplicateMessage(): string {
    return `The domain already has a ${draftItemType(this.kindOf()).label.toLowerCase()} with this name.`;
  }

  actorMissing(): string {
    return this.others('ACTOR').length > 0 ? 'Choose who the use case is for.' : 'Add an actor to the domain first.';
  }

  parentMissing(): string {
    return this.parents().length > 0 ? 'Choose what it is part of.' : 'Add what it is part of to the domain first.';
  }

  save(): void {
    this.submitted.set(true);
    this.checkAgain();
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const type = this.type.value;
    const value = this.form.getRawValue();
    const text = (s: string) => s.trim() || null;
    const own = <T>(types: DraftItemType[], v: T, none: T): T => types.includes(type) ? v : none;
    const tags = [...new Set(value.tags.split(',').map(t => t.trim()).filter(Boolean))].filter(t => type !== 'GOAL' || t !== CONSTRAINT);
    this.saved.emit({
      ...(this.item() ?? newDraftItem(type)),
      name: own(['MODEL_RELATIONSHIP'], null, text(value.name)),
      text: text(value.text),
      tags: own(['GLOSSARY_TERM'], [], type === 'GOAL' && value.constraint ? [CONSTRAINT, ...tags] : tags),
      // a kind the file doesn't give stays that way until someone chooses the other one
      kind: type === 'ACTOR' && this.item() && this.item()!.kind === null && value.kind === 'PERSON' ? null
        : own(['ACTOR', 'SOLUTION_ELEMENT'], value.kind, null),
      technology: own(['SOLUTION_ELEMENT', 'MODEL_RELATIONSHIP'], text(value.technology), null),
      external: type === 'SOLUTION_ELEMENT' && value.kind === 'SYSTEM' && value.external,
      parent: type === 'SOLUTION_ELEMENT' && value.kind !== 'SYSTEM' ? value.parent : null,
      storyType: own(['STORY'], value.storyType, null),
      canonicalTerm: own(['GLOSSARY_TERM'], value.canonicalTerm, null),
      primaryActor: own(['STORY', 'USE_CASE'], value.primaryActor, null),
      actors: own(LINKS.actors, this.actors(), []),
      goals: own(LINKS.goals, this.goals(), []),
      stories: own(LINKS.stories, this.stories(), []),
      scenarios: type === 'USE_CASE' ? [...(value.scenario ? [value.scenario] : []), ...this.scenarios().filter(s => s !== value.scenario)]
        : own(LINKS.scenarios, this.scenarios(), []),
      steps: own(['SCENARIO'], this.steps().filter(s => s.scenario || s.name?.trim()), []),
      from: own(['MODEL_RELATIONSHIP'], value.from, null),
      to: own(['MODEL_RELATIONSHIP'], value.to, null),
      useCases: own(LINKS.useCases, this.useCases(), []),
      relations: own(['GOAL'], this.relations(), []),
    });
  }

  private checkAgain(): void {
    for (const control of Object.values(this.form.controls)) control.updateValueAndValidity({ emitEvent: false });
    this.form.updateValueAndValidity();
  }

  // The validators run once while the form is being made, before `item` and `form` can be read.

  private checkName(control: AbstractControl<string | null>): ValidationErrors | null {
    const type = this.type.value;
    if (type === 'MODEL_RELATIONSHIP') return null;
    const name = control.value?.trim().toLowerCase();
    if (!name) return { required: true };
    if (!this.form) return null;
    // two elements can share a name in different places
    const taken = this.content()?.items.some(i => i.type === type && i.id !== this.item()?.id && i.name?.trim().toLowerCase() === name
      && (type !== 'SOLUTION_ELEMENT' || i.parent === this.form.controls.parent.value));
    return taken ? { duplicate: true } : null;
  }

  private checkParent(control: AbstractControl<string | null>): ValidationErrors | null {
    const kind = this.form?.controls.kind.value;
    return this.type.value === 'SOLUTION_ELEMENT' && kind && kind !== 'SYSTEM' && !control.value ? { required: true } : null;
  }

  private requiredFor(control: AbstractControl<string | null>, type: DraftItemType): ValidationErrors | null {
    return this.type.value === type && !control.value ? { required: true } : null;
  }

  private checkTo(control: AbstractControl<string | null>): ValidationErrors | null {
    const missing = this.requiredFor(control, 'MODEL_RELATIONSHIP');
    if (missing || this.type.value !== 'MODEL_RELATIONSHIP' || !this.form) return missing;
    const from = this.form.controls.from.value;
    if (from === control.value) return { same: true };
    const isActor = (id: string | null) => this.content()?.items.find(i => i.id === id)?.type === 'ACTOR';
    return isActor(from) && isActor(control.value) ? { actors: true } : null;
  }
}
