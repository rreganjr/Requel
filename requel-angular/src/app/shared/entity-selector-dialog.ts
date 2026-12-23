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
import { Component, computed, DOCUMENT, ElementRef, EventEmitter, Input, OnChanges, Output, signal, SimpleChanges, ChangeDetectionStrategy, Injector, inject, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { TableModule } from '@openng/optimus-ui/table';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputText } from '@openng/optimus-ui/inputtext';
import { IconField } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { SelectModule } from '@openng/optimus-ui/select';
import { EntityReferenceDto } from '../models/entity-reference';
import { GoalService } from '../core/goal.service';
import { StoryService } from '../core/story.service';
import { ActorService } from '../core/actor.service';
import { ScenarioService } from '../core/scenario.service';
import { StakeholderService } from '../core/stakeholder.service';
import { UseCaseService } from '../core/use-case.service';
import { SolutionElementService } from '../core/solution-element.service';
import { SOLUTION_ELEMENT_KIND_LABELS } from '../models/solution-element';

/**
 * Shared dialog for selecting an entity from a project.
 * Supports multiple entity types — extend the loadEntities() switch
 * as new types are added in later phases.
 *
 * Usage:
 *   <app-entity-selector-dialog
 *     [visible]="showDialog"
 *     [projectName]="projectName"
 *     [entityType]="'Goal'"
 *     [excludeIds]="[1, 2, 3]"
 *     (selected)="onEntitySelected($event)"
 *     (closed)="showDialog = false" />
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-entity-selector-dialog',
  standalone: true,
  imports: [FormsModule, DialogModule, TableModule, ButtonModule, InputText, IconField, InputIcon, SelectModule],
  template: `
    <p-dialog [header]="title || ('Select ' + entityType)" [(visible)]="visible" data-testid="entity-selector-dialog"
              [modal]="true" [focusOnShow]="true" closeAriaLabel="Close" appendTo="body"
              [style]="{ width: '500px' }" (onHide)="onHidden()">
      <div class="search-bar" #searchBar>
        <p-iconfield>
          <p-inputicon styleClass="pi pi-search" />
          <input pInputText [(ngModel)]="searchText" placeholder="Search..."
                 [attr.aria-label]="'Search ' + entityType.toLowerCase() + 's'"
                 data-testid="entity-selector-search"
                 (input)="dt.filterGlobal(searchText(), 'contains')" />
        </p-iconfield>
        @if (hasTypes()) {
          <p-select [ngModel]="typeFilter()" (ngModelChange)="typeFilter.set($event)"
                    [options]="typeOptions()" optionLabel="label" optionValue="value"
                    placeholder="All Types" styleClass="type-filter-select"
                    ariaLabel="Filter by type" />
        }
      </div>

      <p-table #dt [value]="displayedEntities()" [loading]="loading()" [paginator]="true" [rows]="10"
               [rowHover]="true" selectionMode="single" (onRowSelect)="onSelect($event)"
               [globalFilterFields]="hasTypes() ? ['name', 'typeName'] : ['name']">
        <ng-template #header>
          <tr>
            <th pSortableColumn="name">Name <p-sortIcon field="name" /></th>
            @if (hasTypes()) {
              <th pSortableColumn="typeName">Type <p-sortIcon field="typeName" /></th>
            }
          </tr>
        </ng-template>
        <ng-template #body let-e>
          <tr [pSelectableRow]="e" data-testid="entity-selector-row">
            <td>{{ e.name }}</td>
            @if (hasTypes()) {
              <td>{{ typeLabel(e.typeName) }}</td>
            }
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td [attr.colspan]="hasTypes() ? 2 : 1" class="text-center">No {{ entityType.toLowerCase() }}s found.</td></tr>
        </ng-template>
      </p-table>
    </p-dialog>
  `,
  styles: [`
    .search-bar { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.75rem; }
    .search-bar span { flex: 1; }
    /* .type-filter-select min-width and .text-center live in global styles.scss (#126). */
  `]
})
export class EntitySelectorDialogComponent implements OnChanges {
  @Input() visible = false;
  @Input() projectName = '';
  @Input() entityType = 'Goal';
  /**
   * Multi-type mode: when non-empty, the picker loads every listed entity type into
   * one list and tags each row with its type so the built-in type-filter dropdown lets
   * the user narrow by type. Used by the "Referenced By" reverse-association (#24).
   */
  @Input() entityTypes?: string[];
  /** Optional dialog header override (defaults to "Select {entityType}"). */
  @Input() title?: string;
  @Input() excludeIds: number[] = [];
  /**
   * #584: entities to hide by type and id, for a list of several types where an id alone is
   * ambiguous (actor 3 and element 3 are different rows).
   */
  @Input() excludeRefs: { entityType: string; id: number | null }[] = [];
  /** typeName values to hide entirely from the list (e.g. ['Primary'] when one already exists). */
  @Input() excludeTypes: string[] = [];
  /** When non-empty, show ONLY entities whose typeName is in this list (e.g. ['Primary'] for the primary selector). */
  @Input() includeTypes: string[] = [];
  @Output() selected = new EventEmitter<EntityReferenceDto>();
  @Output() closed = new EventEmitter<void>();

  entities = signal<EntityReferenceDto[]>([]);
  loading = signal(false);
  searchText = signal('');
  typeFilter = signal('');

  hasTypes = computed(() => this.entities().some(e => e.typeName != null));

  /** Unique type options derived from the loaded entities, for the filter dropdown. */
  typeOptions = computed(() => {
    const types = [...new Set(this.entities().map(e => e.typeName).filter((t): t is string => t != null))].sort();
    return [{ label: 'All Types', value: '' }, ...types.map(t => ({ label: t, value: t }))];
  });

  /** entities after applying the type filter dropdown selection. */
  displayedEntities = computed(() => {
    const filter = this.typeFilter();
    return filter ? this.entities().filter(e => e.typeName === filter) : this.entities();
  });

  /** Resolved on first use, so hosts and specs that never list elements need not provide it. */
  private readonly injector = inject(Injector);

  private readonly document = inject(DOCUMENT);
  @ViewChild('searchBar') private searchBar?: ElementRef<HTMLElement>;
  /** What had focus when the picker opened; focus returns to it on close. See {@link onHidden}. */
  private opener: HTMLElement | null = null;
  private closedBySelection = false;

  /** The type column's text: the API's type name, spelled for people where it differs. */
  typeLabel(typeName: string | null | undefined): string {
    return typeName === 'SolutionElement' ? 'Solution element' : (typeName ?? '');
  }

  constructor(
    private goalService: GoalService,
    private storyService: StoryService,
    private actorService: ActorService,
    private scenarioService: ScenarioService,
    private stakeholderService: StakeholderService,
    private useCaseService: UseCaseService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']?.currentValue === true) {
      const focused = this.document.activeElement;
      this.opener = focused instanceof HTMLElement ? focused : null;
      this.closedBySelection = false;
    }
    if (this.visible && (changes['visible'] || changes['projectName'] || changes['entityType'] || changes['entityTypes'])) {
      this.loadEntities();
    }
  }

  private async loadEntities(): Promise<void> {
    this.loading.set(true);
    this.searchText.set('');
    this.typeFilter.set('');
    try {
      const excludeSet = new Set(this.excludeIds);
      const excludeRefSet = new Set(this.excludeRefs.map(r => r.entityType + ':' + r.id));
      const excludeTypeSet = new Set(this.excludeTypes);
      const multi = (this.entityTypes?.length ?? 0) > 0;
      const types = multi ? this.entityTypes! : [this.entityType];

      let refs: EntityReferenceDto[] = [];
      for (const type of types) {
        const part = await this.loadRefsForType(type);
        // Multi-type mode: tag each row with its entity type so the type-filter
        // dropdown (hasTypes/typeOptions) lets the user narrow by type.
        refs = refs.concat(multi ? part.map(r => ({ ...r, typeName: r.entityType })) : part);
      }

      const includeTypeSet = new Set(this.includeTypes);
      this.entities.set(refs.filter(r =>
        r.id != null &&
        !excludeSet.has(r.id) &&
        !excludeRefSet.has(r.entityType + ':' + r.id) &&
        (excludeTypeSet.size === 0 || r.typeName == null || !excludeTypeSet.has(r.typeName)) &&
        (includeTypeSet.size === 0 || (r.typeName != null && includeTypeSet.has(r.typeName)))
      ));
    } finally {
      this.loading.set(false);
    }
  }

  /** Load the selectable entities for a single type as lightweight references. */
  private async loadRefsForType(type: string): Promise<EntityReferenceDto[]> {
    switch (type) {
      case 'Goal': {
        const goals = await this.goalService.listGoals(this.projectName);
        return goals.map(g => ({ entityType: 'Goal', id: g.id, name: g.name }));
      }
      case 'Story': {
        const stories = await this.storyService.listStories(this.projectName);
        return stories.map(s => ({ entityType: 'Story', id: s.id, name: s.name }));
      }
      case 'Actor': {
        const actors = await this.actorService.listActors(this.projectName);
        return actors.map(a => ({ entityType: 'Actor', id: a.id, name: a.name }));
      }
      case 'Scenario': {
        const scenarios = await this.scenarioService.listScenarios(this.projectName);
        return scenarios.map(s => ({ entityType: 'Scenario', id: s.id, name: s.name, typeName: s.scenarioType ?? undefined }));
      }
      case 'Stakeholder': {
        const stakeholders = await this.stakeholderService.listStakeholders(this.projectName);
        return stakeholders.map(s => ({ entityType: 'Stakeholder', id: s.id, name: s.name }));
      }
      case 'UseCase': {
        const useCases = await this.useCaseService.listUseCases(this.projectName);
        return useCases.map(u => ({ entityType: 'UseCase', id: u.id, name: u.name }));
      }
      case 'SolutionElement': {
        // #584: the kind is the row's type, so a single-type list can be filtered by it.
        const elements = await this.injector.get(SolutionElementService).listElements(this.projectName);
        return elements.map(e => ({ entityType: 'SolutionElement', id: e.id, name: e.name,
          typeName: SOLUTION_ELEMENT_KIND_LABELS[e.kind] ?? e.kind }));
      }
      default:
        return [];
    }
  }

  onSelect(event: { data?: EntityReferenceDto | EntityReferenceDto[] }): void {
    const entity = Array.isArray(event.data) ? event.data[0] : event.data;
    if (entity) {
      this.closedBySelection = true;
      this.selected.emit(entity);
      this.visible = false;
      this.closed.emit();
    }
  }

  /**
   * Runs once the dialog has finished closing. Selecting a row removes the focused row with the
   * dialog, which would leave focus on the body, so it goes back to the control that opened the
   * picker. It stays put when something else took it meanwhile: picking a goal relation opens
   * the relation-type dialog before this one has finished closing.
   */
  onHidden(): void {
    const active = this.document.activeElement;
    const unclaimed = !active || active === this.document.body
      || !!this.searchBar?.nativeElement.closest('[role="dialog"]')?.contains(active);
    if (unclaimed && this.opener?.isConnected) {
      this.opener.focus();
    }
    this.opener = null;
    // onSelect has already told the caller.
    if (!this.closedBySelection) {
      this.closed.emit();
    }
  }
}
