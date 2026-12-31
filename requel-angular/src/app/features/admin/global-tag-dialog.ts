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
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { refusalMessage } from '../../core/command.service';
import { TagService } from '../../core/tag.service';
import { TagCategoryDto, TagDto, tagLabel, tagSlug } from '../../models/tag';
import { AppFieldComponent, AppFieldControlDirective } from '../../shared/app-field';
import { SubmitErrorComponent } from '../../shared/app-submit-error';

/** Something the server keeps as a slug, so it needs a letter or a digit. */
export function sluggable(control: AbstractControl): ValidationErrors | null {
  return tagSlug(String(control.value ?? '')) ? null : { required: true };
}

/**
 * #641: makes a global tag: a value, in a category or not. A category with allowed values offers those and
 * takes no other. A tag there already is one of the same name, which the server would hand back as if it
 * were new, is refused here. The host renders it only while it is open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-global-tag-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputText, AppFieldComponent, AppFieldControlDirective, SubmitErrorComponent],
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    <p-dialog [visible]="true" (visibleChange)="!$event && cancel()" [modal]="true" [focusOnShow]="true" [draggable]="false"
              [closable]="!saving()" [closeOnEscape]="false" header="New global tag" closeAriaLabel="Close"
              [style]="{ width: '34rem' }" [breakpoints]="{ '640px': '95vw' }">
      <!-- The buttons are in the dialog's foot, outside the form, so Enter is handled here. -->
      <form class="rq-panel-fields" [formGroup]="form" (keydown.enter)="$event.preventDefault(); save()" data-testid="global-tag-dialog">
        <app-submit-error [message]="error()" testid="global-tag-dialog-error" />
        <app-field label="Category" controlId="global-tag-category" [stacked]="true" [divider]="false" [optional]="true">
          <input pInputText appFieldControl id="global-tag-category" formControlName="category" list="global-tag-categories"
                 autocomplete="off" data-testid="global-tag-category" />
          <datalist id="global-tag-categories">@for (c of categoryNames(); track c) { <option [value]="c"></option> }</datalist>
        </app-field>
        <app-field label="Tag" controlId="global-tag-value" [control]="form.controls.value" [submitted]="submitted()" [stacked]="true"
                   [divider]="false" [errorMessages]="valueErrors" [helperBelow]="true" [helper]="hint()">
          <input pInputText appFieldControl id="global-tag-value" formControlName="value" list="global-tag-values"
                 autocomplete="off" data-testid="global-tag-value" />
          <datalist id="global-tag-values">@for (v of allowed(); track v) { <option [value]="v"></option> }</datalist>
        </app-field>
      </form>
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [outlined]="true" [disabled]="saving()" data-testid="global-tag-cancel"
                  (onClick)="cancel()" />
        <p-button label="Create tag" icon="pi pi-plus" [loading]="saving()" data-testid="global-tag-create" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    app-submit-error:has(*) { margin-bottom: var(--rq-space-3); }
  `],
})
export class GlobalTagDialogComponent {
  private readonly tagService = inject(TagService);

  /** The global tags there are, and the categories with rules. */
  readonly tags = input<readonly TagDto[]>([]);
  readonly categories = input<readonly TagCategoryDto[]>([]);
  readonly created = output<TagDto | null>();
  readonly cancelled = output<void>();

  readonly form = new FormGroup({
    category: new FormControl('', { nonNullable: true }),
    value: new FormControl('', { validators: sluggable, nonNullable: true }),
  });
  protected readonly valueErrors = { required: 'Enter a tag with at least one letter or number.' };
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  private readonly typed = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly category = computed(() => tagSlug(this.typed().category ?? '') || null);
  private readonly value = computed(() => tagSlug(this.typed().value ?? ''));
  readonly categoryNames = computed(() => [...new Set([
    ...this.categories().map(c => c.name), ...this.tags().map(t => t.category ?? '').filter(Boolean)])].sort());
  /** The values the category takes; none when it takes any. */
  readonly allowed = computed(() => [...this.categories().find(c => c.name === this.category())?.values ?? []].sort());
  protected readonly takesValue = computed(() => !this.allowed().length || this.allowed().includes(this.value()));
  readonly label = computed(() => this.value() ? tagLabel({ category: this.category(), value: this.value() }) : null);

  /** What will be saved, or which values the category takes. */
  protected readonly hint = computed(() => !this.takesValue() ? this.allowedText()
    : this.label() ? `Saved as ${this.label()}.` : '');
  private readonly allowedText = computed(() => `${this.category()} allows only ${this.allowed().join(', ')}.`);

  cancel(): void {
    if (!this.saving()) this.cancelled.emit();
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const [category, value] = [this.category(), this.value()];
    if (this.tags().some(t => t.category === category && t.value === value)) {
      this.error.set(`There is already a global tag ${this.label()}.`);
      return;
    }
    if (!this.takesValue()) {
      this.error.set(this.allowedText());
      return;
    }
    this.saving.set(true);
    try {
      const result = await this.tagService.editTag(null, category, value);
      if (result.success) this.created.emit(result.entity);
      else this.error.set(refusalMessage(result, "The tag wasn't created. Try again."));
    } catch {
      this.error.set("The tag wasn't created. Try again.");
    } finally {
      this.saving.set(false);
    }
  }
}
