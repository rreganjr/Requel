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
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, TemplateRef,
  ViewChild, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { DictionaryWordDto } from '../models/dictionary';
import { FieldViolation } from '../models/command';
import { AppDataTableComponent, DataTableColumn } from './app-data-table';
import { InlineErrorComponent } from './app-inline-error';
import { applyCommandErrors, clearServerErrors, notBlank } from './form-errors';
import { ListState } from './list-state';

/** The width of the server's lemma columns; the command refuses anything longer. */
export const MAX_DICTIONARY_WORD_LENGTH = 80;

/** One token: the spell checker only ever asks about single words (issue #319). */
export function singleWord(): ValidatorFn {
  return control => {
    const v = typeof control.value === 'string' ? control.value.trim() : '';
    return /\s/.test(v) ? { singleWord: true } : null;
  };
}

/**
 * A spell-check word list with an add row and per-word remove (issue #319), shared by a
 * project's Dictionary page and the admin Installation Dictionary page.
 * <p>
 * Presentational: it validates and emits, and the page runs the command. On success the page
 * calls {@link clearAdd}; on failure {@link showAddErrors}, which routes a `lemma` violation to
 * the field and returns anything else for the page-level error. Remove asks first.
 * <p>
 * #634: with a `[list]` it has the project lists' layout (#632), with a filter on the left, the add
 * row beside it and the state in the URL. Without one, as on the admin page, it is as it was.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-dictionary-word-list',
  standalone: true,
  imports: [NgTemplateOutlet, ReactiveFormsModule, AppDataTableComponent, ButtonModule, InputText,
            InlineErrorComponent, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `
    @if (!list && canAdd) {
      <fieldset class="rq-fieldset" [attr.data-testid]="testid + '-add-form'" [formGroup]="addForm">
        <legend>Add word</legend>
        <div class="add-row"><ng-container [ngTemplateOutlet]="addRow" [ngTemplateOutletContext]="{ placeholder: 'word', label: 'Add Word' }" /></div>
      </fieldset>
    }

    <app-data-table [list]="list" [noun]="['word', 'words']" [loadError]="loadError" (retry)="retry.emit()"
                    [value]="words" [columns]="columns" [loading]="loading"
                    [showToolbar]="false" [rowClickable]="false" [defaultActions]="false"
                    [testid]="testid" [rowTestid]="testid + '-row'"
                    emptyTitle="No words yet" [emptyMessage]="emptyMessage" emptyIcon="pi-language">
      @if (list && canAdd) {
        <div toolbarActions class="add-row add-beside" role="group" aria-label="Add a word" [attr.data-testid]="testid + '-add-form'">
          <ng-container [ngTemplateOutlet]="addRow" [ngTemplateOutletContext]="{ placeholder: 'Enter one word', label: 'Add word' }" />
        </div>
      }
      @if (canRemove) {
        <ng-template #rowActions let-w>
          @if (list) {
            <p-button label="Remove" [outlined]="true" size="small" [attr.data-testid]="testid + '-remove'"
                      [ariaLabel]="'Remove ' + w.lemma" [loading]="removing === w.id" [disabled]="removing !== null"
                      (onClick)="confirmRemove(w)" />
          } @else {
            <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small"
                      [attr.data-testid]="testid + '-remove'" [ariaLabel]="'Remove ' + w.lemma"
                      (onClick)="confirmRemove(w)" />
          }
        </ng-template>
      }
    </app-data-table>

    <ng-template #addRow let-placeholder="placeholder" let-label="label">
      <input pInputText [formControl]="addForm.controls.lemma" [placeholder]="placeholder"
             aria-label="Word to add" [attr.data-testid]="testid + '-word'" class="word-input" autocomplete="off"
             [attr.aria-invalid]="lemmaErr.message() ? 'true' : null"
             [attr.aria-describedby]="lemmaErr.message() ? errorId : null"
             (keyup.enter)="submit()" />
      <p-button [label]="label" icon="pi pi-plus" [attr.data-testid]="testid + '-add'"
                [loading]="adding" (onClick)="submit()" />
      <app-inline-error #lemmaErr [control]="addForm.controls.lemma" [id]="errorId"
                        [submitted]="submitted()" [overrides]="messages"
                        [testid]="testid + '-word-error'" />
    </ng-template>
    <ng-template #lemmaCell let-w><span [class.lemma]="list" [attr.data-testid]="testid + '-lemma'">{{ w.lemma }}</span></ng-template>
    <p-confirmDialog />
  `,
  styles: [`
    .add-row { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .word-input { max-width: 260px; }
    .add-row .rq-field-error { flex-basis: 100%; margin: 0; }
    .add-beside { margin-bottom: 0; }
    .lemma { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
  `]
})
export class DictionaryWordListComponent implements OnInit {
  @Input() words: DictionaryWordDto[] = [];
  @Input() loading = false;
  @Input() canAdd = false;
  @Input() canRemove = false;
  /** data-testid stem for every element this renders. */
  @Input() testid = 'dictionary';
  @Input() emptyMessage = '';
  /** True while the page's add command is in flight. */
  @Input() adding = false;
  /** #634: the list's URL state, for the project lists' layout; the inputs below go with it. */
  @Input() list: ListState | null = null;
  /** Why the words could not be loaded, shown in place of them with a Retry. */
  @Input() loadError: string | null = null;
  /** The id of the word being removed; no other can be meanwhile. */
  @Input() removing: number | null = null;

  /** The trimmed word, once it passes the client-side rule. */
  @Output() add = new EventEmitter<string>();
  /** The word to remove, once the user confirmed. */
  @Output() remove = new EventEmitter<DictionaryWordDto>();
  @Output() retry = new EventEmitter<void>();

  readonly addForm = new FormGroup({
    lemma: new FormControl('', { nonNullable: true, validators: [
      notBlank(), singleWord(), Validators.maxLength(MAX_DICTIONARY_WORD_LENGTH)] }),
  });
  protected readonly submitted = signal(false);
  protected readonly messages = {
    required: 'Enter a word.',
    singleWord: 'One word only, with no spaces.',
    maxlength: `At most ${MAX_DICTIONARY_WORD_LENGTH} characters.`,
  };

  @ViewChild(AppDataTableComponent) private table?: AppDataTableComponent<DictionaryWordDto>;
  @ViewChild('lemmaCell', { static: true }) lemmaCell!: TemplateRef<{ $implicit: DictionaryWordDto }>;
  columns: DataTableColumn<DictionaryWordDto>[] = [];

  private readonly confirmationService = inject(ConfirmationService);

  get errorId(): string {
    return this.testid + '-word-error';
  }

  ngOnInit(): void {
    this.columns = [{ field: 'lemma', header: 'Word', sortable: true, cellTemplate: this.lemmaCell }];
  }

  submit(): void {
    if (this.adding) return;
    this.submitted.set(true);
    clearServerErrors(this.addForm);
    const control = this.addForm.controls.lemma;
    // maxLength counts the raw value; the rule is about the trimmed word.
    control.setValue(control.value.trim());
    if (this.addForm.invalid) {
      control.markAsTouched();
      return;
    }
    this.add.emit(control.value);
  }

  /** The page's add succeeded: empty the field for the next word. */
  clearAdd(): void {
    this.addForm.reset({ lemma: '' });
    this.submitted.set(false);
  }

  /** The page's add failed: show a `lemma` violation on the field, return the rest. */
  showAddErrors(violations: FieldViolation[] | null | undefined): string[] {
    return applyCommandErrors(this.addForm, violations);
  }

  /** #634: a word was removed, and the button that had the focus with it. */
  focusFilter(): void {
    this.table?.focusFilter();
  }

  confirmRemove(word: DictionaryWordDto): void {
    this.confirmationService.confirm({
      message: `Remove "${word.lemma}"? Text that uses it will be flagged again the next time it is analyzed.`,
      header: 'Remove Word',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Remove',
      rejectLabel: 'Cancel',
      accept: () => this.remove.emit(word),
    });
  }
}
