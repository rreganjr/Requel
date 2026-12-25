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
  ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, computed, inject, input, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { refusalMessage } from '../../core/command.service';
import {
  DefinitionKind, DefinitionScope, ProjectDefinitionDto, definitionLayer, definitionsPath, inEffectLabel,
  isImportKind, kindLabel,
} from '../../models/assistant-definition';
import { AppDataTableComponent, DataTableColumn } from '../../shared/app-data-table';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { AppTagComponent } from '../../shared/app-tag';
import { listState } from '../../shared/list-state';

const KINDS: readonly DefinitionKind[] = ['REVIEW', 'POLICY', 'CORPUS', 'EXTRACT', 'PROPOSE'];

/** A definition as the list shows, filters and sorts it. */
type DefinitionRow = ProjectDefinitionDto & {
  kindName: string;
  from: string;
  note: string | null;
  covers: string;
  status: 'On' | 'Off' | 'On demand';
  /** What the row's button does; a definition the scope wrote from nothing has only its page. */
  action: 'compare' | 'customize' | null;
};

/**
 * The AI definitions in effect in a project (#264), or (#370) an organization, with where each came
 * from, its version and what it covers. The host shows it only to someone who may manage them. #638:
 * laid out as the project lists are (#632), with its filters in the URL. A copy is compared with what a
 * revert brings back; any other definition from a layer below is customized, which copies it here.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-definition-list',
  standalone: true,
  imports: [AppDataTableComponent, SubmitErrorComponent, AppTagComponent, ButtonModule, SelectModule, FormsModule, RouterLink],
  template: `
    <app-submit-error [message]="error()" testid="definitions-error" />
    <app-data-table [list]="list" [noun]="['definition', 'definitions']" [value]="shown()" [totalRows]="rows().length"
                    [columns]="columns" dataKey="key" [loading]="loading()" [loadError]="loadError()" (retry)="load()"
                    [globalFilterFields]="['displayName', 'key', 'kindName', 'from', 'note', 'covers', 'status']"
                    [rowClickable]="false" testid="definitions" rowTestid="definition-row"
                    emptyIcon="pi-sparkles" emptyTitle="No AI definitions" emptyMessage="AI may be off on this server.">
      <p-select toolbarActions [options]="kinds()" optionLabel="label" optionValue="value" [ngModel]="kind()"
                (ngModelChange)="list.set({ kind: $event || null })" ariaLabel="Definition type" class="kinds"
                data-testid="definitions-kind" />
      <ng-template #rowActions let-d>
        @if (d.action === 'compare') {
          <a class="p-button p-button-outlined p-button-sm" [routerLink]="path().concat(d.key)" [queryParams]="{ view: 'compare' }"
             [state]="list.linkState()" [attr.aria-label]="'Compare ' + d.displayName" (click)="list.remember(d.key)"
             [attr.data-testid]="'definition-compare-' + d.key">Compare</a>
        } @else if (d.action === 'customize') {
          <p-button label="Customize" size="small" [outlined]="true" [ariaLabel]="'Customize ' + d.displayName"
                    [loading]="busy() === d.key" [disabled]="busy() !== null" (onClick)="customize(d)"
                    [attr.data-testid]="'definition-fork-' + d.key" />
        }
      </ng-template>
    </app-data-table>

    <ng-template #sourceCell let-d>
      <span [attr.data-testid]="'definition-source-' + d.key"><strong>{{ d.from }}</strong>&ngsp;<span class="version">v{{ d.version }}</span></span>
      @if (d.note) { <span class="newer" [attr.data-testid]="'definition-newer-' + d.key">{{ d.note }}</span> }
    </ng-template>
    <ng-template #statusCell let-d>
      <app-tag [tone]="d.status === 'On' ? 'success' : 'neutral'" [label]="d.status" [attr.data-testid]="'definition-status-' + d.key" />
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    .kinds { min-width: 13rem; }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-4); }
    .version { display: block; color: var(--p-text-secondary-color); }
    .newer { display: block; color: var(--rq-tag-warning-fg); }
    a.p-button { white-space: nowrap; }
  `],
})
export class DefinitionListComponent implements OnInit {
  private readonly service = inject(AssistantDefinitionsService);
  private readonly router = inject(Router);
  private readonly organization = inject(ActivatedRoute).snapshot?.data?.['definitionScope'] === 'organization';

  readonly scope = input.required<DefinitionScope>();

  readonly list = this.organization
    ? listState('definitions', { base: '/organizations', filters: ['kind'] })
    : listState('assistants', { filters: ['kind'] });
  readonly definitions = signal<ProjectDefinitionDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal<string | null>(null);

  readonly path = computed(() => definitionsPath(this.scope()));
  readonly rows = computed<DefinitionRow[]>(() => this.definitions().map(d => this.row(d))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.displayName.localeCompare(b.displayName)));
  /** The kinds there are, for the filter; blank for all of them. */
  readonly kinds = computed(() => [{ label: 'All definition types', value: '' },
    ...KINDS.filter(kind => this.definitions().some(d => d.kind === kind)).map(kind => ({ label: kindLabel(kind), value: kind as string }))]);
  readonly kind = computed(() => {
    const kind = this.list.param('kind');
    return KINDS.find(k => k === kind) ?? '';
  });
  readonly shown = computed(() => this.kind() ? this.rows().filter(d => d.kind === this.kind()) : this.rows());

  @ViewChild('sourceCell', { static: true }) sourceCell!: TemplateRef<{ $implicit: DefinitionRow }>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<{ $implicit: DefinitionRow }>;
  columns: DataTableColumn<DefinitionRow>[] = [];

  ngOnInit(): void {
    this.columns = [
      { field: 'displayName', header: 'Definition', sortable: true, icon: 'pi pi-sparkles',
        link: d => this.path().concat(d.key), description: d => d.kindName },
      { field: 'from', header: 'Source', sortable: true, cellTemplate: this.sourceCell },
      { field: 'covers', header: 'In effect for' },
      // An organization's definitions are switched project by project.
      ...(this.organization ? [] : [{ field: 'status', header: 'Status', sortable: true, cellTemplate: this.statusCell }]),
    ];
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.definitions.set(await this.service.list(this.scope()));
    } catch {
      this.loadError.set('Failed to load the AI definitions.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Copies the definition here and opens the copy. */
  async customize(d: DefinitionRow): Promise<void> {
    this.busy.set(d.key);
    this.error.set(null);
    try {
      const result = await this.service.fork(this.scope(), d.key);
      if (result.success) {
        this.list.open(this.path().concat(d.key), d.key);
      } else {
        // Someone else may have customized it meanwhile, which the list then shows.
        this.error.set(refusalMessage(result, `Couldn't customize ${d.displayName}. Try again.`));
        await this.load();
      }
    } finally {
      this.busy.set(null);
    }
  }

  private row(d: ProjectDefinitionDto): DefinitionRow {
    const layer = definitionLayer(d, this.scope().kind);
    return { ...d, kindName: kindLabel(d.kind), from: layer.label, note: layer.note, covers: inEffectLabel(d),
      status: isImportKind(d.kind) ? 'On demand' : d.enabled === false ? 'Off' : 'On',
      action: layer.hasBelow ? 'compare' : layer.writable ? null : 'customize' };
  }
}
