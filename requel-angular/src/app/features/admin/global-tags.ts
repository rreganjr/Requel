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
import { Component, ElementRef, OnInit, TemplateRef, ViewChild, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { SelectModule } from '@openng/optimus-ui/select';
import { refusalMessage } from '../../core/command.service';
import { TagService } from '../../core/tag.service';
import { TagCategoryDto, TagDto, tagCreator, tagLabel } from '../../models/tag';
import { AppDataTableComponent, DataTableColumn, RowAction } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ListPageComponent } from '../../shared/list-page';
import { listState } from '../../shared/list-state';
import { afterConfirmation } from '../../shared/return-focus';
import { GlobalTagDialogComponent } from './global-tag-dialog';
import { TAGS_DESCRIPTION, TagsTabsComponent } from './tags-tabs';

/** A tag as the list shows, filters and sorts it. */
type TagRow = TagDto & { label: string; addedBy: string };

/** The category filter's value for tags in no category; a category is a slug, so it is never this. */
const UNCATEGORIZED = '(none)';

/**
 * Admin surface for the global (system) tag set: tags with no owning project, shared across all projects.
 * At /global-tags behind the adminGuard; the create and delete commands are additionally gated server-side
 * by SystemAdminUserRole. #641: the first tab of Tags, laid out as the project lists are (#632).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-global-tags',
  standalone: true,
  imports: [ListPageComponent, TagsTabsComponent, AppDataTableComponent, SubmitErrorComponent, GlobalTagDialogComponent, ButtonModule,
    SelectModule, ConfirmDialogModule, FormsModule],
  providers: [ConfirmationService],
  template: `
    <app-list-page title="Tags" layout="open" [fill]="true" [showSearch]="false" [description]="description" data-testid="global-tags">
      <p-button actions label="New global tag" icon="pi pi-plus" data-testid="global-tag-new" (onClick)="creating.set(true)" />
      <app-tags-tabs tab="tags" />
      <app-submit-error [message]="errorMessage()" testid="global-tags-error" />

      <app-data-table scrollHeight="flex" [list]="list" [noun]="['global tag', 'global tags']" [value]="shown()"
                      [totalRows]="tags().length" [columns]="columns" [loading]="loading()" [loadError]="loadError()" (retry)="load()"
                      [globalFilterFields]="['label', 'addedBy']" [rowActions]="rowActions" [rowClickable]="false"
                      actionsAriaLabel="Actions" [rowLabel]="rowLabel" testid="global-tag" rowTestid="global-tag-row"
                      emptyTitle="No global tags yet" emptyMessage="A global tag can go on items in every project." emptyIcon="pi-tag"
                      emptyActionLabel="New global tag" [showEmptyAction]="true" (emptyAction)="creating.set(true)">
        <p-select toolbarActions [options]="categories()" optionLabel="label" optionValue="value" [ngModel]="category()"
                  (ngModelChange)="list.set({ category: $event || null })" ariaLabel="Category" data-testid="global-tag-category-filter" />
      </app-data-table>
    </app-list-page>

    @if (creating()) {
      <app-global-tag-dialog [tags]="tags()" [categories]="rules()" (created)="onCreated()" (cancelled)="closeDialog()" />
    }
    <p-confirmDialog />

    <ng-template #labelCell let-t><strong class="tag" data-testid="global-tag-name">{{ t.label }}</strong></ng-template>
    <ng-template #categoryCell let-t>{{ t.category ?? '—' }}</ng-template>
    <ng-template #addedByCell let-t>{{ t.addedBy || '—' }}</ng-template>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .tag { display: block; min-width: 9rem; overflow-wrap: anywhere; }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-4); }
  `]
})
export class GlobalTagsComponent implements OnInit {
  protected readonly description = TAGS_DESCRIPTION;
  readonly list = listState('global-tags', { base: '', sort: 'label', filters: ['category'] });
  readonly tags = signal<TagRow[]>([]);
  /** The global categories, for the rules a new tag has to follow. */
  readonly rules = signal<TagCategoryDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Why the last delete failed. */
  readonly errorMessage = signal<string | null>(null);
  readonly creating = signal(false);

  readonly categories = computed(() => {
    const names = [...new Set(this.tags().map(t => t.category ?? ''))];
    return [{ label: 'All categories', value: '' },
      ...names.filter(Boolean).sort().map(name => ({ label: name, value: name })),
      ...(names.includes('') ? [{ label: 'No category', value: UNCATEGORIZED }] : [])];
  });
  readonly category = computed(() => {
    const value = this.list.param('category');
    return this.categories().find(c => c.value === value)?.value ?? '';
  });
  readonly shown = computed(() => this.category()
    ? this.tags().filter(t => (t.category ?? UNCATEGORIZED) === this.category()) : this.tags());

  @ViewChild('labelCell', { static: true }) labelCell!: TemplateRef<{ $implicit: TagRow }>;
  @ViewChild('categoryCell', { static: true }) categoryCell!: TemplateRef<{ $implicit: TagRow }>;
  @ViewChild('addedByCell', { static: true }) addedByCell!: TemplateRef<{ $implicit: TagRow }>;
  columns: DataTableColumn<TagRow>[] = [];
  readonly rowActions: RowAction<TagRow>[] = [
    { label: 'Delete tag', icon: 'pi pi-trash', command: t => this.askDelete(t) }
  ];
  protected readonly rowLabel = (t: TagRow) => t.label;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor(private tagService: TagService, private messageService: MessageService, private confirmation: ConfirmationService) {}

  ngOnInit(): void {
    this.columns = [
      { field: 'label', header: 'Tag', sortable: true, cellTemplate: this.labelCell },
      { field: 'category', header: 'Category', sortable: true, cellTemplate: this.categoryCell },
      { field: 'addedBy', header: 'Added by', sortable: true, cellTemplate: this.addedByCell }
    ];
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      // No projectName => global ones only. Without the categories a new tag is still checked by the server.
      const [tags, rules] = await Promise.all([
        this.tagService.getTagsForProject(), this.tagService.getTypedCategories().catch(() => [])]);
      this.tags.set(tags.map(t => ({ ...t, label: tagLabel(t), addedBy: tagCreator(t) })));
      this.rules.set(rules);
    } catch {
      this.loadError.set('Failed to load global tags.');
    } finally {
      this.loading.set(false);
    }
  }

  closeDialog(): void {
    this.creating.set(false);
    this.focusLater('[data-testid="global-tag-new"] button');
  }

  async onCreated(): Promise<void> {
    this.errorMessage.set(null);
    this.messageService.add({ severity: 'success', summary: 'Global tag created', life: 3000 });
    this.closeDialog();
    await this.load();
  }

  /** A global tag can be on items in any project, and deleting it takes it off all of them. */
  askDelete(tag: TagRow): void {
    this.confirmation.confirm({
      header: 'Delete this tag?',
      message: `${tag.label} is removed from every item that has it, in every project. This cannot be undone.`,
      acceptLabel: 'Delete', rejectLabel: 'Cancel', acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.deleteTag(tag),
      reject: () => this.focusLater(`button[aria-label="Actions for ${tag.label}"]`),
    });
  }

  async deleteTag(tag: TagDto): Promise<void> {
    this.errorMessage.set(null);
    const result = await this.tagService.deleteTag(tag.id);
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: 'Global tag deleted', life: 3000 });
      await this.load();
    } else {
      this.errorMessage.set(refusalMessage(result, 'Failed to delete the global tag.'));
    }
    this.focusLater('[data-testid="data-table-search"]');
  }

  /** Once the dialog is gone, the focus goes back into the page. */
  private focusLater(selector: string): void {
    setTimeout(() => afterConfirmation(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus()));
  }
}
