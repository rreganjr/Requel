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
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { carriedListState } from '../../shared/list-return';
import { CONSISTENCY_REVIEW, takeReviewed } from './review-return';

/**
 * #639: opens the consistency review of a saved goal or use case, and takes along the page's address,
 * so closing the review comes back to the same tab, scenario and view. Then the focus is here again.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-consistency-link',
  standalone: true,
  imports: [RouterLink],
  template: `
    <a #link class="p-button p-component p-button-outlined" [routerLink]="['/projects', projectName(), page]"
       [queryParams]="{ root: itemKey(), from: url() }" [state]="listState" data-testid="review-consistency">
      <i class="pi pi-search" aria-hidden="true"></i> Review consistency
    </a>
  `,
  styles: [':host { display: block; }'],
})
export class ReviewConsistencyLinkComponent {
  private readonly router = inject(Router);

  readonly projectName = input.required<string>();
  /** The key of the goal or use case. */
  readonly itemKey = input.required<string>();

  protected readonly page = CONSISTENCY_REVIEW;
  /** The list the item was opened from, for its own way back (#632). */
  protected readonly listState = carriedListState();
  /** The page's address now: moving between its tabs changes it. */
  protected readonly url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });

  private readonly link = viewChild.required<ElementRef<HTMLElement>>('link');

  constructor() {
    afterNextRender(() => {
      if (takeReviewed()) this.link().nativeElement.focus();
    });
  }
}
