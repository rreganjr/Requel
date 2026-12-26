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
import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { SelectModule } from '@openng/optimus-ui/select';
import { DEFINITION_RISK } from '../../models/assistant-definition';
import { PERMISSION_TYPES, PermissionGroupKey, PermissionMatrix, PermissionType, permissionLabel } from './permission-matrix';

export const PERMISSION_GROUPS: readonly { label: string; value: PermissionGroupKey }[] = [
  { label: 'Requirements', value: 'requirements' },
  { label: 'Solution model', value: 'model' },
  { label: 'Project', value: 'project' },
  { label: 'All item types', value: 'all' },
];

let nextId = 0;

/**
 * A project user's permissions as a table: a row for each item type, a box for each permission (#75,
 * #631). A permission that comes with another one says Included in place of its box.
 *
 * The {@link PermissionMatrix} holds what is ticked. The filter only leaves rows out, so what is ticked
 * in a row that doesn't show is kept, and saved. The page puts its Save button in the `[tableAction]`
 * slot.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stakeholder-permissions',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, CheckboxModule, SelectModule],
  template: `
    <section class="rq-panel rq-form-panel" [attr.aria-labelledby]="id + '-title'" data-testid="stakeholder-permissions">
      <div class="rq-form-head">
        <div class="head">
          <h2 [id]="id + '-title'" class="rq-subheading">Permissions</h2>
          @if (filterable()) {
            <p-select [options]="groups" optionLabel="label" optionValue="value" [ngModel]="group()"
                      (ngModelChange)="group.set($event)" ariaLabel="Item types to show"
                      data-testid="stakeholder-permission-filter" />
          }
        </div>
        <ng-content select="[tableAction]" />
      </div>
      <div class="scroller">
        <table>
          <thead>
            <tr>
              <th scope="col">Item type</th>
              @for (type of types; track type) { <th scope="col" class="cell">{{ type }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.entityType) {
              <tr [attr.data-testid]="'stakeholder-permission-row-' + row.entityType">
                <th scope="row">{{ row.label }}</th>
                @for (type of types; track type) {
                  <td class="cell">
                    @if (row.keys[type]; as key) {
                      @if (matrix().isIncluded(key)) {
                        <span class="included" [title]="matrix().note(key)" [attr.data-testid]="'stakeholder-included-' + key">
                          <i class="pi pi-check" aria-hidden="true"></i> Included
                          <span class="rq-visually-hidden">with {{ includedWith(key) }}</span>
                        </span>
                      } @else {
                        <p-checkbox [formControl]="matrix().control(key)" [binary]="true" [inputId]="'perm-' + key"
                                    [attr.title]="matrix().note(key) || null" [attr.data-testid]="'stakeholder-perm-' + key" />
                        @if (matrix().isOwnedFlagged(key)) {
                          <span class="owned" aria-hidden="true" [attr.data-testid]="'stakeholder-owned-' + key">*</span>
                        }
                        <!-- The column header alone isn't a name for the box. -->
                        <label class="rq-visually-hidden" [attr.for]="'perm-' + key">{{ nameOf(type, row.label, key) }}</label>
                      }
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="foot">
        <div class="foot-line">
          @if (summary().length) {
            <p class="summary" data-testid="stakeholder-included-summary">
              <i class="pi pi-info-circle" aria-hidden="true"></i>
              <span>{{ summary().join(' ') }}</span>
            </p>
          }
          <button type="button" class="rq-action-link more" [attr.aria-expanded]="details()"
                  [attr.aria-controls]="details() ? id + '-details' : null" data-testid="stakeholder-permission-details-toggle"
                  (click)="details.set(!details())">
            Permission details
            <i [class]="details() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
          </button>
        </div>
        @if (showsDefinitions()) {
          <!-- #264: say the risk where the permission is given. -->
          <p class="note" data-testid="stakeholder-definition-risk">{{ definitionRisk }}</p>
        }
        @if (details()) {
          <div class="details" [id]="id + '-details'" data-testid="stakeholder-permission-details">
            @if (matrix().impliedNotes().length) {
              <ul data-testid="stakeholder-implied-notes">
                @for (note of matrix().impliedNotes(); track note) { <li>{{ note }}</li> }
              </ul>
            }
            @if (matrix().ownedNotes().length) {
              <ul data-testid="stakeholder-owned-notes">
                @for (note of matrix().ownedNotes(); track note) { <li>* {{ note }}</li> }
              </ul>
            }
            <!-- #75: what the table can't show on its own. -->
            <p class="note" data-testid="stakeholder-permissions-about">{{ about }}</p>
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3); }
    /* A narrow window scrolls the table, with the item type kept in view. Its layers stay under the head's. */
    .scroller { position: relative; z-index: 0; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: var(--rq-space-2) var(--rq-space-4); text-align: left; }
    thead th { background: var(--rq-tint-bg); font-weight: var(--rq-font-weight-semibold); }
    tbody tr { border-top: 1px solid var(--rq-card-border); }
    tbody th, td { height: 3.25rem; }
    tbody th { font-weight: var(--rq-font-weight-semibold); }
    .cell { width: 17%; min-width: 6.5rem; text-align: center; }
    .included { display: inline-flex; align-items: center; gap: var(--rq-space-1); padding: var(--rq-space-1) var(--rq-space-2);
      border-radius: var(--rq-radius-md); background: var(--rq-tag-neutral-bg); color: var(--rq-tag-neutral-fg);
      font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); white-space: nowrap; }
    .owned { margin-left: 0.15rem; font-weight: var(--rq-font-weight-semibold); }
    .foot { padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); background: var(--rq-tint-bg); }
    .foot-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-4); }
    .summary { display: flex; flex: 1 1 20rem; gap: var(--rq-space-2); margin: 0; color: var(--p-text-secondary-color); }
    .summary i { margin-top: 0.2rem; color: var(--p-primary-color); }
    .more { margin-left: auto; }
    .note, .details ul { margin: var(--rq-space-2) 0 0; font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .note { max-width: 80ch; }
    .details ul { padding-left: 1.25rem; }
    @media (max-width: 40rem) {
      thead th:first-child, tbody th { position: sticky; left: 0; z-index: 1; }
      tbody th { background: var(--rq-card-bg); }
      th, td { padding-inline: var(--rq-space-3); }
    }
  `],
})
export class StakeholderPermissionsComponent {
  readonly matrix = input.required<PermissionMatrix>();
  /** Offers the choice of item types; without it every one shows. */
  readonly filterable = input(false);
  readonly group = model<PermissionGroupKey>('all');

  readonly types: readonly PermissionType[] = PERMISSION_TYPES;
  readonly groups = [...PERMISSION_GROUPS];
  readonly id = `rq-permissions-${++nextId}`;
  readonly details = signal(false);

  readonly rows = computed(() => {
    const group = this.filterable() ? this.group() : 'all';
    return this.matrix().rows().filter(row => group === 'all' || row.group === group);
  });
  readonly summary = computed(() => this.matrix().includedSummary(new Set(this.rows().map(r => r.entityType))));
  readonly showsDefinitions = computed(() => this.rows().some(r => r.entityType === 'AssistantDefinition'));

  /** Issue #264: what giving AssistantDefinition[Edit] lets someone do. */
  readonly definitionRisk = 'AI definitions: lets this person write the instructions the AI reviews follow in this project. '
    + DEFINITION_RISK;

  /** #75: the general rules the table can't show cell by cell. */
  readonly about = 'Deleting something also removes it from the goals, stories, use cases and relations it belongs to, and'
    + ' deletes what only it owned; a delete covered that way is marked * and explained above. Grant lets a person give or'
    + ' remove that row\'s permissions, but only ones they hold themselves.';

  includedWith(key: string): string {
    return this.matrix().impliers(key).map(permissionLabel).join(', ');
  }

  nameOf(type: string, label: string, key: string): string {
    const note = this.matrix().note(key);
    return `${type} ${label}${note ? ', ' + note : ''}`;
  }
}
