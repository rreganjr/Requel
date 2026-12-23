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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { QueryStateService } from '../core/query-state.service';

/** One way a list page can show its rows: a table, a diagram, a graph. */
export interface ListViewOption {
  label: string;
  value: string;
  /** OpenNG icons class, e.g. `pi pi-table`. */
  icon: string;
}

/**
 * #576/#577: switches a list page between its views (Table / Diagram on Use Cases, Table / Graph
 * on Goals) and keeps the choice in the `view` query parameter, so a link opens on the same view
 * and it survives a reload. The first option is the default and leaves the parameter off.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-list-view-toggle',
  standalone: true,
  imports: [SelectButtonModule, FormsModule],
  template: `
    <p-selectbutton [options]="options()" optionLabel="label" optionValue="value"
                    [ngModel]="value()" (ngModelChange)="choose($event)" [allowEmpty]="false"
                    [attr.aria-label]="ariaLabel()" [attr.data-testid]="testid()">
      <ng-template #item let-option>
        <i [class]="option.icon" aria-hidden="true"></i><span>{{ option.label }}</span>
      </ng-template>
    </p-selectbutton>
  `,
  styles: [`
    /* The default grey is under AA on the toggle's own background. */
    :host { --p-togglebutton-color: var(--p-text-secondary-color); }
    i { margin-right: 0.375rem; }
  `],
})
export class ListViewToggleComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly queryState = inject(QueryStateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly options = input.required<ListViewOption[]>();
  readonly ariaLabel = input('Show as');
  readonly testid = input('list-view');
  /** The view shown: the `view` query parameter, or the first option without a known one. */
  readonly value = model('');

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const view = params.get('view');
      const options = this.options();
      this.value.set(options.some(o => o.value === view) ? view! : options[0]?.value ?? '');
    });
  }

  choose(view: string): void {
    void this.queryState.update(this.route, { view: view === this.options()[0]?.value ? null : view });
  }
}
