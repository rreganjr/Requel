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
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { SubmitErrorComponent } from '../../../shared/app-submit-error';
import { DomainDraftStore } from './domain-draft-store';

/**
 * #646: what the author of a draft has to settle before going on: a save that failed, someone else's
 * save, or a version loaded since the draft started. Each offers both ways out, since either loses something.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-draft-notices',
  standalone: true,
  imports: [RouterLink, ButtonModule, SubmitErrorComponent],
  template: `
    @if (store.draft(); as draft) {
      <app-submit-error [message]="store.error()" testid="draft-error" />
      @if (store.stale()) {
        <section class="notice" role="alert" data-testid="draft-stale">
          <div><p class="title">Someone else changed this draft.</p>
            <p>Your changes aren't saved. They're still here until you choose.</p></div>
          <div class="ways">
            <p-button label="Use the saved draft" severity="secondary" [outlined]="true" [disabled]="!!store.working()"
                      data-testid="draft-use-theirs" (onClick)="store.load(draft.key)" />
            <p-button label="Save mine over it" [loading]="store.working() === 'save'" data-testid="draft-use-mine"
                      (onClick)="store.saveOver()" />
          </div>
        </section>
      }
      @if (store.outdated()) {
        <section class="notice" role="alert" data-testid="draft-outdated">
          <div><p class="title">Version {{ draft.loadedVersion }} was loaded after this draft was started.</p>
            <p>The draft comes from version {{ draft.baseVersion }}, so publishing it would undo what
              <a [routerLink]="['/domains', draft.key]" target="_blank" rel="noopener">version {{ draft.loadedVersion }}
                (opens in a new tab)</a> changed. If you keep the draft, its review shows every difference.</p></div>
          <div class="ways">
            <p-button [label]="'Start again from version ' + draft.loadedVersion" severity="secondary" [outlined]="true"
                      [loading]="store.working() === 'discard'" [disabled]="!!store.working()" data-testid="draft-restart"
                      (onClick)="restart(draft.key)" />
            <p-button label="Keep this draft" [loading]="store.working() === 'rebase'" [disabled]="!!store.working()"
                      data-testid="draft-rebase" (onClick)="store.rebase()" />
          </div>
        </section>
      }
    }
  `,
  styles: [`
    :host { display: grid; gap: var(--rq-space-3); }
    :host:not(:has(> .notice, app-submit-error > *)) { display: none; }
    p { margin: 0; }
    .notice { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: var(--rq-space-3) var(--rq-space-6); padding: var(--rq-space-3) var(--rq-space-4); border-radius: var(--rq-radius-md);
      background: var(--rq-tag-warning-bg); color: var(--rq-tag-warning-fg); }
    .notice > div:first-child { flex: 1 1 24rem; }
    .notice a { color: inherit; }
    .title { font-weight: var(--rq-font-weight-bold); }
    .ways { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
  `],
})
export class DomainDraftNoticesComponent {
  readonly store = inject(DomainDraftStore);

  async restart(key: string): Promise<void> {
    if (await this.store.discard()) await this.store.load(key);
  }
}
