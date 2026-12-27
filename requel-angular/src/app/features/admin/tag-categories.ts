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
import { Component, ElementRef, OnInit, TemplateRef, ViewChild, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { refusalMessage } from '../../core/command.service';
import { TagService } from '../../core/tag.service';
import { TagCategoryDto, taggableTypeLabel } from '../../models/tag';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { afterConfirmation } from '../../shared/return-focus';
import { TagCategoryDialogComponent } from './tag-category-dialog';
import { TAGS_DESCRIPTION, TagsTabsComponent } from './tags-tabs';

/** A category as the list shows, filters and sorts it. */
type CategoryRow = TagCategoryDto & { types: string[]; typesText: string; valuesText: string };

/**
 * Admin surface for the global typed-category set (Phase 6): categories with no owning project, shared
 * across all projects. At /tag-categories behind the adminGuard; create and delete are additionally gated
 * server-side by SystemAdminUserRole. #641: the second tab of Tags. A category's rules can be edited, which
 * used to be done by adding one with the same name again.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tag-categories',
  standalone: true,
  imports: [ListPageComponent, TagsTabsComponent, AppDataTableComponent, AppTagComponent, SubmitErrorComponent, TagCategoryDialogComponent,
    ButtonModule, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Tags" layout="open" [fill]="true" [showSearch]="false" [description]="description" data-testid="tag-categories">
      <p-button actions label="New category" icon="pi pi-plus" data-testid="tag-category-new" (onClick)="openDialog(null)" />
      <app-tags-tabs tab="categories" />
      <app-submit-error [message]="errorMessage()" testid="tag-categories-error" />

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['tag category', 'tag categories']" [value]="categories()"
                      [columns]="columns" [loading]="loading()" [loadError]="loadError()" (retry)="load()"
                      [globalFilterFields]="['name', 'typesText', 'valuesText']" [rowActions]="rowActions" [rowClickable]="false"
                      actionsAriaLabel="Actions" [rowLabel]="rowLabel" testid="tag-category" rowTestid="tag-category-row"
                      emptyTitle="No tag categories yet" emptyMessage="A category sets which tags can go on which items." emptyIcon="pi-tags"
                      emptyActionLabel="New category" [showEmptyAction]="true" (emptyAction)="openDialog(null)" />
    </app-list-page>

    @if (dialog(); as open) {
      <app-tag-category-dialog [category]="open.category" [categories]="categories()" (saved)="onSaved()" (cancelled)="closeDialog()" />
    }
    <p-confirmDialog />

    <ng-template #nameCell let-c>
      <span class="name">
        @if (c.color) { <span class="swatch" [style.background]="c.color" aria-hidden="true"></span> }
        <strong data-testid="tag-category-row-name">{{ c.name }}</strong>
      </span>
      <span class="rule">{{ c.exclusive ? 'One per item' : 'Multiple allowed' }}</span>
    </ng-template>
    <ng-template #typesCell let-c>
      <span class="chips">
        @for (type of c.types; track type) { <app-tag tone="neutral" [label]="type" /> } @empty { <app-tag tone="neutral" label="Every item type" /> }
      </span>
    </ng-template>
    <ng-template #valuesCell let-c>
      <span class="chips">
        @for (value of c.values; track value) { <app-tag tone="neutral" [label]="value" /> } @empty { <app-tag tone="neutral" label="Any value" /> }
      </span>
    </ng-template>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-4); }
    .name { display: flex; align-items: center; gap: var(--rq-space-2); overflow-wrap: anywhere; }
    .swatch { flex: none; width: 0.75rem; height: 0.75rem; border-radius: 50%; }
    .rule { display: block; color: var(--p-text-secondary-color); }
    .chips { display: flex; flex-wrap: wrap; gap: var(--rq-space-1); }
  `]
})
export class TagCategoriesComponent implements OnInit {
  protected readonly description = TAGS_DESCRIPTION;
  readonly list = listState('tag-categories', { base: '', sort: 'name' });
  readonly categories = signal<CategoryRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Why the last delete failed. */
  readonly errorMessage = signal<string | null>(null);
  /** The open dialog, with the category it changes, or null in it for a new one. */
  readonly dialog = signal<{ category: TagCategoryDto | null } | null>(null);

  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<{ $implicit: CategoryRow }>;
  @ViewChild('typesCell', { static: true }) typesCell!: TemplateRef<{ $implicit: CategoryRow }>;
  @ViewChild('valuesCell', { static: true }) valuesCell!: TemplateRef<{ $implicit: CategoryRow }>;
  columns: DataTableColumn<CategoryRow>[] = [];
  readonly rowActions: RowAction<CategoryRow>[] = [
    { label: 'Edit category', icon: 'pi pi-pencil', command: c => this.openDialog(c) },
    { label: 'Delete category', icon: 'pi pi-trash', command: c => this.askDelete(c) }
  ];
  protected readonly rowLabel = (c: CategoryRow) => c.name;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor(private tagService: TagService, private messageService: MessageService, private confirmation: ConfirmationService) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'name', header: 'Category', sortable: true, cellTemplate: this.nameCell },
      { field: 'typesText', header: 'Item types', cellTemplate: this.typesCell },
      { field: 'valuesText', header: 'Allowed values', cellTemplate: this.valuesCell }
    ];
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      // No projectName => global categories only.
      this.categories.set((await this.tagService.getTypedCategories()).map(toRow));
    } catch {
      this.loadError.set('Failed to load the tag categories.');
    } finally {
      this.loading.set(false);
    }
  }

  openDialog(category: TagCategoryDto | null): void {
    this.dialog.set({ category });
  }

  closeDialog(): void {
    const name = this.dialog()?.category?.name;
    this.dialog.set(null);
    this.focusOpener(name);
  }

  async onSaved(): Promise<void> {
    this.errorMessage.set(null);
    const name = this.dialog()?.category?.name;
    this.messageService.add({ severity: 'success', summary: name ? 'Category saved' : 'Category created', life: 3000 });
    this.dialog.set(null);
    // The rows are new after this, and their buttons with them.
    await this.load();
    this.focusOpener(name);
  }

  private focusOpener(name: string | undefined): void {
    this.focusLater(name ? this.actionsOf(name) : '[data-testid="tag-category-new"] button');
  }

  askDelete(category: CategoryRow): void {
    this.confirmation.confirm({
      header: 'Delete this category?',
      message: `The rules of ${category.name} stop applying in every project. Tags in it stay as they are.`,
      acceptLabel: 'Delete', rejectLabel: 'Cancel', acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.deleteCategory(category),
      reject: () => this.focusLater(this.actionsOf(category.name)),
    });
  }

  async deleteCategory(category: TagCategoryDto): Promise<void> {
    this.errorMessage.set(null);
    const result = await this.tagService.deleteTagCategory(category.id);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Category deleted', life: 3000 });
      await this.load();
    } else {
      this.errorMessage.set(refusalMessage(result, 'Failed to delete the category.'));
    }
    this.focusLater('[data-testid="data-table-search"]');
  }

  private actionsOf(name: string): string {
    return `button[aria-label="Actions for ${name}"]`;
  }

  /** Once the dialog is gone, the focus goes back into the page. */
  private focusLater(selector: string): void {
    setTimeout(() => afterConfirmation(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus()));
  }
}

function toRow(category: TagCategoryDto): CategoryRow {
  // The server keeps both as sets, in no order of its own.
  const types = category.allowedEntityTypes.map(taggableTypeLabel).sort();
  const values = [...category.values].sort();
  return { ...category, types, typesText: types.join(', '), values, valuesText: values.join(', ') };
}
