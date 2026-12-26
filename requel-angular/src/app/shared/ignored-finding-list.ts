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
  ChangeDetectionStrategy, Component, TemplateRef, computed, inject, input, output, viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { SelectModule } from '@openng/optimus-ui/select';
import { IgnoredFindingDto } from '../models/dictionary';
import { AppDataTableComponent, DataTableColumn } from './app-data-table';
import { AppTagComponent } from './app-tag';
import { entityRoute, entityTypeLabel } from './entity-routes';
import { ListState } from './list-state';

/** Readable names for the assistants' finding types. */
const FINDING_TYPES: Readonly<Record<string, string>> = {
  'unknown-word': 'Spelling', 'vague-word': 'Vague word', 'complex-text': 'Complex text',
  'glossary-term': 'Glossary term',
};

/** Ignoring a glossary candidate ignores it in the whole project, and so does stopping (#268). */
const PROJECT_WIDE = 'glossary-term';

/** A finding type in words; one without a name here goes by its own, as "Something new". */
export function findingTypeLabel(type: string): string {
  const words = FINDING_TYPES[type] ?? type.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** An ignore as the list shows, filters and sorts it. */
export interface IgnoredFindingRow extends IgnoredFindingDto {
  wording: string;
  typeName: string;
  /** The item's name. */
  item: string;
  /** The item's page, or null for a type without one and for an item that is gone. */
  link: string[] | null;
  /** The item's type, and the field when there is one. */
  place: string;
  projectWide: boolean;
}

/**
 * The assistant findings ignored in a project (issue #320), in the project lists' layout (#634): what was
 * ignored, on which item and field, and by whom. Presentational, like DictionaryWordListComponent: it confirms
 * and emits, and the page runs the command. Records from before a field was kept show without it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-ignored-finding-list',
  standalone: true,
  imports: [AppDataTableComponent, AppTagComponent, ButtonModule, ConfirmDialogModule, SelectModule, FormsModule, RouterLink],
  providers: [ConfirmationService],
  template: `
    <app-data-table [list]="list()" [noun]="['ignored finding', 'ignored findings']" [value]="shown()" [totalRows]="rows().length"
                    [columns]="columns()" [loading]="loading()" [loadError]="loadError()" (retry)="retry.emit()"
                    [globalFilterFields]="['wording', 'item', 'createdBy']" [rowClickable]="false" [defaultActions]="false"
                    [testid]="testid()" [rowTestid]="testid() + '-row'"
                    emptyTitle="Nothing ignored" emptyMessage="Findings you resolve with Ignore appear in this list."
                    emptyIcon="pi-eye-slash">
      @if (types().length > 2) {
        <p-select toolbarActions class="types" [options]="types()" optionLabel="label" optionValue="value" [ngModel]="type()"
                  (ngModelChange)="list().set({ type: $event || null })" ariaLabel="Finding type" [attr.data-testid]="testid() + '-type'" />
      }
      @if (canRemove()) {
        <ng-template #rowActions let-f>
          <p-button label="Stop ignoring" icon="pi pi-eye" [outlined]="true" size="small" [attr.data-testid]="testid() + '-remove'"
                    [ariaLabel]="'Stop ignoring ' + (f.wording || 'the finding') + ' on ' + f.item" [loading]="removing() === f.id"
                    [disabled]="removing() !== null" (onClick)="confirmRemove(f)" />
        </ng-template>
      }
    </app-data-table>

    <ng-template #wordingCell let-f>
      @if (f.wording) { <span class="wording" [attr.data-testid]="testid() + '-subject'">{{ f.wording }}</span> }
      @else { <span class="quiet" [attr.data-testid]="testid() + '-subject'">Not recorded</span> }
    </ng-template>
    <ng-template #typeCell let-f><app-tag tone="neutral" [label]="f.typeName" /></ng-template>
    <ng-template #itemCell let-f>
      <div class="item">
        @if (f.link; as link) {
          <a class="rq-item-link" [routerLink]="link" [state]="list().linkState()" [attr.data-row]="f.id" (click)="list().remember(f.id)"
             [attr.data-testid]="testid() + '-entity'">{{ f.item }}</a>
        } @else {
          <span [attr.data-testid]="testid() + '-entity'">{{ f.item }}</span>
        }
        <span class="quiet" [attr.data-testid]="testid() + '-place'">{{ f.place }}</span>
        <!-- On a narrow page, in place of their columns. -->
        <span class="quiet folded">{{ f.typeName }}@if (f.createdBy) {, ignored by {{ f.createdBy }}}</span>
        @if (f.projectWide) { <span class="quiet" [attr.data-testid]="testid() + '-scope'">Ignored in the whole project</span> }
      </div>
    </ng-template>
    <ng-template #byCell let-f>{{ f.createdBy || '—' }}</ng-template>
    <p-confirmDialog />
  `,
  styles: [`
    .types { min-width: 11rem; }
    .wording { font-weight: var(--rq-font-weight-semibold); }
    .wording, .item { overflow-wrap: anywhere; }
    .item { min-width: 10rem; }
    .item > span { display: block; }
    .quiet { color: var(--p-text-secondary-color); }
    .item > .folded { display: none; }
    :host ::ng-deep .dt-actions-col .p-button-label { white-space: nowrap; }
    /* A narrow page keeps what was ignored, where, and the button, which is its icon there. */
    app-data-table { container-type: inline-size; }
    @container (min-width: 44.01rem) {
      :host ::ng-deep .dt-actions-col .p-button-icon { display: none; }
    }
    @container (max-width: 44rem) {
      .item { min-width: 0; }
      .item > .folded { display: block; }
      :host ::ng-deep .folds, :host ::ng-deep .dt-actions-col .p-button-label { display: none; }
      :host ::ng-deep app-data-table.dt-list .p-datatable-thead > tr > th { white-space: normal; padding-inline: var(--rq-space-2); }
      :host ::ng-deep app-data-table.dt-list .p-datatable-tbody > tr > td { padding-inline: var(--rq-space-2); }
    }
  `],
})
export class IgnoredFindingListComponent {
  readonly findings = input.required<IgnoredFindingDto[]>();
  /** The list's URL state: the text, `type`, the sort and the page. */
  readonly list = input.required<ListState>();
  readonly projectName = input.required<string>();
  readonly loading = input(false);
  /** Why they could not be loaded, shown in place of them with a Retry. */
  readonly loadError = input<string | null>(null);
  readonly canRemove = input(false);
  /** The id of the ignore being removed; no other can be meanwhile. */
  readonly removing = input<number | null>(null);
  /** data-testid stem for every element this renders. */
  readonly testid = input('ignored-findings');

  /** The ignore to remove, once the user confirmed. */
  readonly remove = output<IgnoredFindingDto>();
  readonly retry = output<void>();

  private readonly wordingCell = viewChild.required<TemplateRef<{ $implicit: IgnoredFindingRow }>>('wordingCell');
  private readonly typeCell = viewChild.required<TemplateRef<{ $implicit: IgnoredFindingRow }>>('typeCell');
  private readonly itemCell = viewChild.required<TemplateRef<{ $implicit: IgnoredFindingRow }>>('itemCell');
  private readonly byCell = viewChild.required<TemplateRef<{ $implicit: IgnoredFindingRow }>>('byCell');
  private readonly table = viewChild.required(AppDataTableComponent);
  private readonly confirmationService = inject(ConfirmationService);

  readonly columns = computed<DataTableColumn<IgnoredFindingRow>[]>(() => [
    { field: 'wording', header: 'Ignored wording', sortable: true, cellTemplate: this.wordingCell() },
    { field: 'typeName', header: 'Finding type', sortable: true, cellTemplate: this.typeCell(), class: 'folds' },
    { field: 'item', header: 'Where it was ignored', sortable: true, cellTemplate: this.itemCell() },
    { field: 'createdBy', header: 'Ignored by', sortable: true, cellTemplate: this.byCell(), class: 'folds' },
  ]);
  readonly rows = computed<IgnoredFindingRow[]>(() => this.findings().map(f => {
    const type = entityTypeLabel(f.entityType);
    return { ...f, wording: f.subject ?? '', typeName: findingTypeLabel(f.findingType),
      item: f.entityName ?? `Deleted ${type.toLowerCase()}`,
      link: f.entityName === null ? null : entityRoute(this.projectName(), f.entityType, f.entityId, f.entityKey),
      place: f.propertyName ? `${type} · ${f.propertyName}` : type, projectWide: f.findingType === PROJECT_WIDE };
  }));
  /** The finding types there are, for the filter; blank for all of them. */
  readonly types = computed(() => [{ label: 'All finding types', value: '' },
    ...[...new Set(this.findings().map(f => f.findingType))].map(value => ({ label: findingTypeLabel(value), value }))
      .sort((a, b) => a.label.localeCompare(b.label))]);
  readonly type = computed(() => this.types().find(t => t.value === this.list().param('type'))?.value ?? '');
  readonly shown = computed(() => this.type() ? this.rows().filter(f => f.findingType === this.type()) : this.rows());

  /** An ignore was removed, and the button that had the focus with it. */
  focusFilter(): void {
    this.table().focusFilter();
  }

  confirmRemove(f: IgnoredFindingRow): void {
    const wording = f.wording ? `“${f.wording}”` : 'this finding';
    this.confirmationService.confirm({
      // An item that is gone has nothing to check.
      message: f.projectWide
        ? `Stop ignoring ${wording} in the whole project? Every ignore of it goes. `
          + (f.entityName === null ? 'Items are checked again when they are next analyzed.'
            : `${f.item} is checked again now, and other items when they are next analyzed.`) + ' The finding returns where it still applies.'
        : f.entityName === null ? `Stop ignoring ${wording} on a ${f.item.charAt(0).toLowerCase() + f.item.slice(1)}?`
        : `Stop ignoring ${wording} on ${f.item}? That item is checked again, and the finding returns if it still applies.`,
      header: 'Stop ignoring',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Stop ignoring',
      rejectLabel: 'Cancel',
      accept: () => this.remove.emit(f),
    });
  }
}
