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
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, input, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { AnnouncerService } from '../../core/announcer.service';
import { GoalDto, GoalRelationDto } from '../../models/goal';
import { AppTagComponent } from '../../shared/app-tag';
import { entityRoute } from '../../shared/entity-routes';
import { carriedListState } from '../../shared/list-return';
import { GoalGraphComponent } from './goal-graph';
import { RelatedGoal } from './related-goals';

type RelatedView = 'list' | 'graph';

/**
 * #627: a goal's Related goals tab: every relation it is in, as a list with the relation read from this
 * goal's side, or as a graph. The view is in the URL (`view`), so a reload, Back and a copied link agree.
 *
 * The page adds and removes the relations, and then calls {@link announceAdded} or
 * {@link announceRemoved}, as it does for an `app-relationship-section`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-goal-related',
  standalone: true,
  imports: [RouterLink, FormsModule, ButtonModule, SelectButtonModule, AppTagComponent, GoalGraphComponent],
  template: `
    <section class="rq-panel" aria-labelledby="goal-related-title" data-testid="goal-relations">
      <h2 id="goal-related-title" class="rq-visually-hidden">Related goals</h2>
      @if (related().length || canEdit()) {
        <div class="bar">
          @if (related().length) {
            <p-selectbutton [options]="views" optionLabel="label" optionValue="value" [allowEmpty]="false"
                            [ngModel]="view()" (ngModelChange)="showView($event)"
                            aria-label="Show related goals as" data-testid="goal-related-view" />
          }
          @if (canEdit()) {
            <p-button #addButton class="add" label="Add relation" icon="pi pi-plus" size="small" severity="secondary"
                      [outlined]="true" data-testid="goal-add-relation" (onClick)="add.emit()" />
          }
        </div>
      }
      @if (!related().length) {
        <p class="none" data-testid="goal-relations-empty">This goal isn't related to any other goal yet.</p>
      } @else if (view() === 'graph') {
        <app-goal-graph class="graph" [projectName]="projectName()" [goalId]="goal().id"
                        [fileStem]="goal().entityKey ?? goal().name" [refreshKey]="goal()" [(depth)]="depth" />
      } @else {
        <table data-testid="goal-related-list">
          <thead>
            <tr>
              <th scope="col" class="type">Relationship</th>
              <th scope="col">Related goal</th>
              <th scope="col"><span class="rq-visually-hidden">Open</span></th>
              @if (canEdit()) { <th scope="col" class="remove"><span class="rq-visually-hidden">Remove</span></th> }
            </tr>
          </thead>
          <tbody>
            @for (r of related(); track r.relation.id) {
              <tr [attr.data-own]="r.own" data-testid="goal-relation-row">
                <td class="type"><app-tag [label]="r.label" data-testid="goal-relation-type" /></td>
                <td class="name" data-testid="goal-relation-name">{{ r.relation.goalName }}</td>
                <td class="open">
                  <a class="rq-action-link" [routerLink]="linkOf(r)" [attr.aria-label]="'Open goal: ' + r.relation.goalName"
                     data-testid="goal-relation-link">
                    <span class="open-text">Open goal</span> <i class="pi pi-arrow-right" aria-hidden="true"></i>
                  </a>
                </td>
                @if (canEdit()) {
                  <td class="remove">
                    <!-- A relation the other goal has is removed there. -->
                    @if (r.own) {
                      <p-button icon="pi pi-trash" [text]="true" [rounded]="true" severity="danger" size="small"
                                [ariaLabel]="'Remove relation: ' + r.label + ' ' + r.relation.goalName"
                                data-testid="goal-remove-relation" (onClick)="remove.emit(r.relation)" />
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      }
    </section>
  `,
  styles: [`
    /* The default grey is under AA on the toggle's own background. */
    :host { display: block; container-type: inline-size; --p-togglebutton-color: var(--p-text-secondary-color); }
    .bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); }
    .add { margin-left: auto; }
    .none { margin: 0; padding: var(--rq-space-4); color: var(--p-text-muted-color); }
    .bar + .none { padding-top: 0; }
    .graph { padding: 0 var(--rq-space-4) var(--rq-space-4); }
    table { width: 100%; border-collapse: collapse; border-top: 1px solid var(--rq-card-border); }
    th, td { padding: var(--rq-space-2) var(--rq-space-2); text-align: left; }
    th { background: var(--rq-tint-bg); font-weight: var(--rq-font-weight-semibold); }
    td { height: 3rem; border-top: 1px solid var(--rq-card-border); }
    .type { width: 11rem; padding-left: var(--rq-space-4); }
    .name { font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .open { white-space: nowrap; text-align: right; }
    :is(th, td):last-child { padding-right: var(--rq-space-4); }
    .remove { width: 3rem; text-align: right; }
    @container (max-width: 34rem) {
      .type { width: 0; }
      .open-text { display: none; }
      .open a { justify-content: center; min-width: var(--rq-target-comfortable); min-height: var(--rq-target-comfortable); }
    }
  `],
})
export class GoalRelatedComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly announcer = inject(AnnouncerService);

  readonly projectName = input.required<string>();
  /** The saved goal. A new object means it was read again, and an open graph is too. */
  readonly goal = input.required<GoalDto>();
  readonly related = input.required<RelatedGoal[]>();
  readonly canEdit = input(false);

  readonly add = output<void>();
  readonly remove = output<GoalRelationDto>();

  readonly views: { label: string; value: RelatedView }[] = [
    { label: 'List', value: 'list' }, { label: 'Graph', value: 'graph' },
  ];
  readonly view = signal<RelatedView>('list');
  /** Kept here, so it is the same after a look at the list. */
  protected readonly depth = signal(1);
  private readonly addButton = viewChild('addButton', { read: ElementRef<HTMLElement> });

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.view.set(params.get('view') === 'graph' ? 'graph' : 'list'));
  }

  showView(view: RelatedView): void {
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { view: view === 'list' ? null : view }, queryParamsHandling: 'merge',
      state: carriedListState(),
    });
  }

  linkOf(r: RelatedGoal): string[] | null {
    return entityRoute(this.projectName(), 'Goal', r.relation.goalId, r.relation.goalKey);
  }

  announceAdded(name: string): void {
    this.announcer.announce('Added ' + name);
    this.focusAdd();
  }

  /** The row that had the focus is gone. */
  announceRemoved(name: string): void {
    this.announcer.announce('Removed ' + name);
    this.focusAdd();
  }

  focusAdd(): void {
    this.addButton()?.nativeElement.querySelector('button')?.focus();
  }
}
