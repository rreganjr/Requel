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
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { Textarea } from '@openng/optimus-ui/textarea';
import { AnnouncerService } from '../../../core/announcer.service';
import { QueryStateService } from '../../../core/query-state.service';
import { placedQuestions, starterItems } from '../../../models/domain-draft';
import { AppFieldComponent, AppFieldControlDirective } from '../../../shared/app-field';
import { AppTagComponent } from '../../../shared/app-tag';
import { IconTab, IconTabsComponent } from '../../../shared/icon-tabs';
import { PageHeaderComponent } from '../../../shared/page-header';
import { ARTIFACT_NAME_MAX_LENGTH } from '../../../shared/validation-limits';
import { DomainDraftNoticesComponent } from './domain-draft-notices';
import { NAMED_CLOSE } from './domain-confirm';
import { DomainDraftStore } from './domain-draft-store';
import { DomainQuestionListComponent } from './domain-question-list';
import { DomainStarterItemsComponent } from './domain-starter-items';

type EditorTab = 'details' | 'items' | 'questions';

/** #646: a domain's draft: its details, its starter items and its questions, each on a tab. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-editor',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputText, Textarea, AppFieldComponent,
    AppFieldControlDirective, AppTagComponent, IconTabsComponent, PageHeaderComponent, DomainDraftNoticesComponent,
    DomainStarterItemsComponent, DomainQuestionListComponent],
  providers: [ConfirmationService],
  template: `
    @if (store.draft(); as draft) {
      @if (store.content(); as content) {
        <article data-testid="domain-editor">
          <a class="rq-action-link" routerLink="/domains" data-testid="domain-editor-back">
            <i class="pi pi-arrow-left" aria-hidden="true"></i> Domains</a>
          <header class="head">
            <div class="rq-display heading">
              <div class="title">
                <app-page-header [title]="content.name || draft.name" />
                <app-tag tone="primary" [label]="'Version ' + draft.nextVersion + ' draft'" data-testid="draft-version" />
              </div>
              <p class="rq-display-text">Version {{ draft.loadedVersion }} is published.
                @if (draft.updatedAt) {
                  <span data-testid="draft-saved">Draft saved {{ draft.updatedAt | date:'medium' }}@if (draft.updatedBy) { by {{ draft.updatedBy }}}.</span>
                }
                @if (store.dirty()) { <span data-testid="draft-unsaved">You have unsaved changes.</span> }
              </p>
            </div>
            <div class="actions">
              @if (draft.revision !== null) {
                <p-button label="Discard draft" severity="danger" [text]="true" [disabled]="!!store.working()"
                          data-testid="draft-discard" (onClick)="discard()" />
              }
              <p-button label="Preview" severity="secondary" [outlined]="true" [disabled]="!!store.working()"
                        data-testid="draft-preview" (onClick)="saveThen('preview')" />
              <p-button label="Save draft" severity="secondary" [outlined]="true" [loading]="store.working() === 'save'"
                        [disabled]="!!store.working()" data-testid="draft-save" (onClick)="save()" />
              <p-button label="Review & publish" [disabled]="!!store.working()" data-testid="draft-review"
                        (onClick)="saveThen('publish')" />
            </div>
          </header>
          <app-domain-draft-notices />

          <app-icon-tabs #tabs label="Parts of the domain" [tabs]="tabList()" [value]="tab()" (valueChange)="showTab($event)" />
          <div role="tabpanel" class="panel" [id]="tabs.panelId" [attr.aria-labelledby]="tabs.tabId(tab())">
            @switch (tab()) {
              @case ('details') {
                <section class="rq-panel details" aria-labelledby="draft-details">
                  <h2 id="draft-details" class="rq-heading">Details</h2>
                  @for (problem of detailProblems(); track problem) { <p class="rq-field-error">{{ problem }}</p> }
                  <app-field label="Name" [stacked]="true" [divider]="false">
                    <input appFieldControl pInputText required [ngModel]="content.name" (ngModelChange)="set('name', $event)"
                           [attr.maxlength]="nameMax" data-testid="draft-name" />
                  </app-field>
                  <app-field label="Description" helper="A sentence or two, shown under the name in the list of domains."
                             [stacked]="true" [divider]="false">
                    <textarea appFieldControl pTextarea rows="4" [ngModel]="content.description"
                              (ngModelChange)="set('description', $event)" data-testid="draft-description"></textarea>
                  </app-field>
                  <p class="key">Key <span class="rq-key" data-testid="draft-key">{{ draft.key }}</span>
                    names the domain in every version, so it can't change.</p>
                </section>
              }
              @case ('items') { <app-domain-starter-items /> }
              @case ('questions') { <app-domain-question-list /> }
            }
          </div>
        </article>
        <p-confirmDialog [pt]="namedClose" />
      }
    }
  `,
  styles: [`
    article { display: grid; gap: var(--rq-space-4); grid-template-columns: minmax(0, 1fr); }
    .rq-action-link { justify-self: start; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: var(--rq-space-3) var(--rq-space-6); }
    .heading { flex: 1 1 20rem; }
    .title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-3); }
    .title > app-tag { letter-spacing: normal; }
    .title > app-page-header { min-width: 0; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); }
    .details { padding: var(--rq-space-4); }
    .details input, .details textarea { width: 100%; max-width: 48rem; }
    .key { margin: var(--rq-space-3) 0 0; color: var(--p-text-secondary-color); }
  `],
})
export class DomainEditorComponent {
  readonly store = inject(DomainDraftStore);
  readonly namedClose = NAMED_CLOSE;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly queryState = inject(QueryStateService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly announcer = inject(AnnouncerService);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  readonly nameMax = ARTIFACT_NAME_MAX_LENGTH;

  readonly tab = computed<EditorTab>(() => {
    const { tab } = { tab: this.params().get('tab'), ...this.queryState.pending() };
    return tab === 'items' || tab === 'questions' ? tab : 'details';
  });
  readonly tabList = computed<IconTab[]>(() => {
    const content = this.store.content();
    return [
      { value: 'details', label: 'Details', testid: 'draft-tab-details' },
      { value: 'items', label: 'Starter items', count: content ? starterItems(content).length : 0, testid: 'draft-tab-items' },
      { value: 'questions', label: 'Questions', count: placedQuestions(content?.questions ?? []).length, testid: 'draft-tab-questions' },
    ];
  });
  readonly detailProblems = computed(() =>
    this.store.problems().filter(p => !p.itemId && !p.questionId).map(p => p.message));

  showTab(tab: string): void {
    void this.queryState.update(this.route, { tab: tab === 'details' ? null : tab });
  }

  set(field: 'name' | 'description', value: string): void {
    this.store.change(content => ({ ...content, [field]: value.trim() ? value : null }));
  }

  async save(): Promise<void> {
    if (await this.store.save()) this.announcer.announce('Draft saved.');
  }

  /** The preview and the review show the saved draft, so what is on screen is saved first. */
  async saveThen(page: 'preview' | 'publish'): Promise<void> {
    if (await this.store.save()) await this.router.navigate([page], { relativeTo: this.route });
  }

  discard(): void {
    const draft = this.store.draft()!;
    this.confirmation.confirm({
      header: 'Discard this draft?',
      message: `Every change since version ${draft.baseVersion} is lost, for everyone. Version ${draft.loadedVersion} stays published.`,
      acceptLabel: 'Discard draft',
      rejectLabel: 'Keep it',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: async () => {
        if (await this.store.discard()) await this.router.navigate(['/domains', draft.key]);
      },
    });
  }
}
