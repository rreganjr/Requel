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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { MultiSelect, MultiSelectModule } from '@openng/optimus-ui/multiselect';
import { SelectModule } from '@openng/optimus-ui/select';
import { refusalMessage } from '../../core/command.service';
import { TagService } from '../../core/tag.service';
import { TAGGABLE_TYPES, TAG_COLORS, TagCategoryDto, tagSlug } from '../../models/tag';
import { AppChipComponent } from '../../shared/app-chip';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../shared/validation-limits';
import { sluggable } from './global-tag-dialog';

/**
 * #641: makes a tag category, or changes the rules of one. The server takes a new category with a name it
 * has as a change to that one, so the name is checked here first. The name of an existing one stays: tags
 * carry it as text, and a new name would leave them without the rules. The host renders this only while it
 * is open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tag-category-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputText, MultiSelectModule, SelectModule,
    AppChipComponent, AppFieldComponent, AppFieldControlDirective, SubmitErrorComponent],
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancel()" [modal]="true" [focusOnShow]="true" [draggable]="false"
              [closable]="!saving()" [closeOnEscape]="false" [header]="category() ? 'Edit tag category' : 'New tag category'"
              closeAriaLabel="Close" [style]="{ width: '40rem' }" [breakpoints]="{ '700px': '95vw' }">
      <form class="rq-panel-fields" [formGroup]="form" data-testid="tag-category-dialog">
        <app-submit-error [message]="error()" testid="tag-category-dialog-error" />
        <app-field label="Category name" controlId="tag-category-name" [control]="form.controls.name" [submitted]="submitted()"
                   [stacked]="true" [divider]="false" [errorMessages]="nameErrors" [helperBelow]="true" [helper]="nameHint()">
          <input pInputText appFieldControl id="tag-category-name" formControlName="name" autocomplete="off" [readonly]="!!category()"
                 [attr.maxlength]="nameMaxLength" data-testid="tag-category-name" (keydown.enter)="$event.preventDefault(); save()" />
        </app-field>

        <div class="choice">
          <p-checkbox formControlName="exclusive" [binary]="true" inputId="tag-category-exclusive" data-testid="tag-category-exclusive" />
          <div>
            <label for="tag-category-exclusive">One value per item</label>
            <p class="hint">Each project item can use one tag from this category. Another one takes its place.</p>
          </div>
        </div>

        <app-field label="Allowed item types" controlId="tag-category-types" [stacked]="true" [divider]="false"
                   [helperBelow]="true" helper="Leave empty to allow every taggable item type.">
          <p-multiselect appFieldControl inputId="tag-category-types" formControlName="allowedEntityTypes" [options]="types()"
                         optionLabel="label" optionValue="value" display="chip" [filter]="false" [showToggleAll]="false" appendTo="body"
                         placeholder="Every item type" data-testid="tag-category-allowed" />
        </app-field>

        <app-field label="Allowed values" controlId="tag-category-values" [control]="form.controls.newValue" [submitted]="submitted()"
                   [stacked]="true" [divider]="false" [errorMessages]="valueErrors" [helperBelow]="true"
                   helper="Press Enter after each value. Leave empty to allow any value.">
          <div class="values">
            @for (value of values(); track value) {
              <app-chip tone="primary" [label]="value" [removable]="true" [removeAriaLabel]="'Remove ' + value"
                        data-testid="tag-category-value" (remove)="removeValue(value); newValue.focus()" />
            }
            <input #newValue appFieldControl id="tag-category-values" formControlName="newValue" autocomplete="off"
                   data-testid="tag-category-values" (input)="newValue.value.includes(',') && addValues()" (blur)="addValues()"
                   (keydown.enter)="$event.preventDefault(); addValues()" />
          </div>
        </app-field>

        <div class="color">
          <div>
            <label for="tag-category-color">Category color</label>
            <p class="hint">Optional</p>
          </div>
          <p-select inputId="tag-category-color" formControlName="color" [options]="colors()" optionLabel="label" optionValue="value"
                    appendTo="body" class="colors" data-testid="tag-category-color">
            <ng-template #selectedItem let-option><span class="swatch-row">
              @if (option.value) { <span class="swatch" [style.background]="option.value"></span> } {{ option.label }}</span></ng-template>
            <ng-template #item let-option><span class="swatch-row">
              @if (option.value) { <span class="swatch" [style.background]="option.value"></span> } {{ option.label }}</span></ng-template>
          </p-select>
        </div>
      </form>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" [disabled]="saving()" data-testid="tag-category-cancel"
                  (onClick)="cancel()" />
        <p-button [label]="category() ? 'Save category' : 'Create category'" [icon]="category() ? 'pi pi-check' : 'pi pi-plus'"
                  [loading]="saving()" data-testid="tag-category-save" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    app-submit-error:has(*) { margin-bottom: var(--rq-space-3); }
    .hint { margin: 0; color: var(--rq-text-muted-color); font-size: var(--rq-text-helper-size); line-height: var(--rq-text-helper-line); }
    .values { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2);
      padding: 0.35rem 0.6rem; border: 1px solid var(--p-inputtext-border-color); border-radius: var(--p-inputtext-border-radius);
      background: var(--p-inputtext-background); }
    .values:focus-within { border-color: var(--p-inputtext-focus-border-color); }
    .values:has([aria-invalid="true"]) { border-color: var(--p-inputtext-invalid-border-color); }
    .values input { flex: 1; min-width: 6rem; padding: 0.15rem 0; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; }
    .choice { display: flex; align-items: flex-start; gap: var(--rq-space-3); margin: var(--rq-space-4) 0 var(--rq-space-2); }
    .choice label, .color label { font-weight: var(--rq-font-weight-semibold); }
    .choice .hint, .color .hint { margin-top: 2px; }
    .color { display: flex; align-items: center; justify-content: space-between; gap: var(--rq-space-4); margin-top: var(--rq-space-4); }
    .color .colors { width: 11rem; }
    .swatch-row { display: inline-flex; align-items: center; gap: var(--rq-space-2); }
    .swatch { width: 1rem; height: 1rem; border-radius: var(--rq-radius-sm); }
  `],
})
export class TagCategoryDialogComponent implements OnInit {
  private readonly tagService = inject(TagService);

  /** The category to change; none makes a new one. */
  readonly category = input<TagCategoryDto | null>(null);
  /** The global categories there are, whose names are taken. */
  readonly categories = input<readonly TagCategoryDto[]>([]);
  readonly saved = output<TagCategoryDto | null>();
  readonly cancelled = output<void>();

  readonly form = new FormGroup({
    name: new FormControl('', { validators: sluggable, nonNullable: true }),
    exclusive: new FormControl(false, { nonNullable: true }),
    allowedEntityTypes: new FormControl<string[]>([], { nonNullable: true }),
    values: new FormControl<string[]>([], { nonNullable: true }),
    /** What is typed for the next value. */
    newValue: new FormControl('', { validators: control => control.value?.trim() ? sluggable(control) : null, nonNullable: true }),
    color: new FormControl('', { nonNullable: true }),
  });
  protected readonly nameErrors = { required: 'Enter a name with at least one letter or number.' };
  protected readonly valueErrors = { required: 'Enter a value with at least one letter or number.' };
  protected readonly nameMaxLength = ARTIFACT_NAME_MAX_LENGTH;
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  private readonly typesSelect = viewChild(MultiSelect);
  private readonly typed = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly slug = computed(() => tagSlug(this.typed().name ?? ''));
  protected readonly nameHint = computed(() => this.category() ? 'A category keeps its name, because its tags carry it.'
    : this.slug() ? `Saved as ${this.slug()}.` : '');
  protected readonly values = computed(() => this.typed().values ?? []);
  /** The choices, with any the category has that this page doesn't know. */
  readonly types = computed(() => withUnknown(TAGGABLE_TYPES, this.category()?.allowedEntityTypes ?? []));
  readonly colors = computed(() => [{ value: '', label: 'No color' },
    ...withUnknown(TAG_COLORS, this.category()?.color ? [this.category()!.color!] : [])]);

  ngOnInit(): void {
    const category = this.category();
    if (category) {
      this.form.setValue({ name: category.name, exclusive: category.exclusive, allowedEntityTypes: [...category.allowedEntityTypes],
        values: [...category.values], newValue: '', color: category.color ?? '' });
    }
  }

  /** Adds what was typed, as it is stored. Several can be typed or pasted with commas between them. */
  addValues(): void {
    const { values, newValue } = this.form.controls;
    const added = newValue.value.split(',').map(tagSlug).filter(Boolean);
    if (!added.length) return;
    values.setValue([...new Set([...values.value, ...added])]);
    newValue.setValue('');
  }

  removeValue(value: string): void {
    this.form.controls.values.setValue(this.values().filter(v => v !== value));
  }

  /** Picking a type with the mouse takes the focus off its list, which then doesn't close itself on Escape. */
  onEscape(): void {
    const types = this.typesSelect();
    if (types?.overlayVisible) types.hide(true);
    else this.cancel();
  }

  cancel(): void {
    if (!this.saving()) this.cancelled.emit();
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    if (this.saving()) return;
    this.addValues();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const category = this.category();
    if (!category && this.categories().some(c => c.name === this.slug())) {
      this.error.set(`There is already a category ${this.slug()}. Edit that one to change its rules.`);
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    try {
      const result = await this.tagService.editTagCategory({
        categoryId: category?.id, projectName: null, name: category?.name ?? value.name.trim(), exclusive: value.exclusive,
        color: value.color || null, allowedEntityTypes: value.allowedEntityTypes, values: value.values,
      });
      if (result.success) this.saved.emit(result.entity);
      else this.error.set(refusalMessage(result, "The category wasn't saved. Try again."));
    } catch {
      this.error.set("The category wasn't saved. Try again.");
    } finally {
      this.saving.set(false);
    }
  }
}

function withUnknown(known: readonly { value: string; label: string }[], used: readonly string[]) {
  return [...known, ...used.filter(value => !known.some(k => k.value === value)).map(value => ({ value, label: value }))];
}
