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
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, linkedSignal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { QueryStateService } from '../../core/query-state.service';
import { DomainDto, DomainQuestionDto, domainEntityCount, domainEntityGroups } from '../../models/domain';
import { AppChipComponent } from '../../shared/app-chip';
import { AppTagComponent } from '../../shared/app-tag';
import { IconTab, IconTabsComponent } from '../../shared/icon-tabs';
import { PageHeaderComponent } from '../../shared/page-header';
import { DomainQuestionComponent } from './domain-question';

/** Which half of the preview is shown, in the `tab` parameter. */
type PreviewTab = 'items' | 'questions';

/**
 * #644: what a domain brings to a project: the items it adds at once, by type, and the questions it
 * asks afterwards with what each answer adds. The catalog, the new-project wizard and Project Domains
 * all show this, each with its own way back (`[before]`), its action (`[actions]`) and what became of it
 * (`[status]`). It writes nothing.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-domain-preview',
  standalone: true,
  imports: [PageHeaderComponent, AppTagComponent, AppChipComponent, IconTabsComponent, DomainQuestionComponent],
  template: `
    <article data-testid="domain-preview">
      <ng-content select="[before]" />
      <header class="head">
        <div class="rq-display heading">
          <div class="title">
            <app-page-header [title]="domain().name" />
            <app-tag tone="neutral" [label]="'Version ' + domain().version" data-testid="domain-version" />
            <span class="rq-key" data-testid="domain-key">{{ domain().key }}</span>
          </div>
          @if (domain().description; as description) { <p class="rq-display-text">{{ description }}</p> }
        </div>
        <div class="actions"><ng-content select="[actions]" /></div>
      </header>
      <ng-content select="[status]" />
      <p class="rq-strip note"><i class="pi pi-info-circle" aria-hidden="true"></i>
        <span>{{ note() }} <strong>Open Issues</strong>.</span></p>

      <app-icon-tabs #tabs label="What the domain adds" [tabs]="tabList()" [value]="tab()" (valueChange)="showTab($event)" />
      <div role="tabpanel" class="panel" [id]="tabs.panelId" [attr.aria-labelledby]="tabs.tabId(tab())">
        @if (tab() === 'items') {
          @if (group(); as shown) {
            <section class="rq-panel items" aria-label="Starter items" data-testid="domain-base">
              <div class="types" role="group" aria-label="Type of item to show">
                @for (g of groups(); track g.key) {
                  <button type="button" class="type" [attr.aria-pressed]="g.key === shown.key"
                          [attr.data-testid]="'domain-type-' + g.key" (click)="type.set(g.key)">
                    {{ g.label }} <span class="rq-tab-count">{{ g.entities.length }}</span>
                  </button>
                }
              </div>
              <ul [attr.aria-label]="shown.label" [attr.data-testid]="'domain-base-' + shown.key">
                @for (e of shown.entities; track e.id) {
                  <li class="item">
                    <i class="icon" [class]="shown.icon" aria-hidden="true"></i>
                    <div class="name">{{ e.name }}
                      @for (tag of e.tags; track tag) {
                        <app-chip [label]="tag" [tone]="tag === 'constraint' ? 'warning' : 'neutral'" />
                      }
                    </div>
                    <div class="text">
                      @if (e.text) { <p>{{ e.text }}</p> }
                      @if (e.steps.length > 0) {
                        <ol>@for (step of e.steps; track $index) { <li>{{ step }}</li> }</ol>
                      }
                    </div>
                  </li>
                }
              </ul>
            </section>
          } @else {
            <p class="none" data-testid="domain-base-empty">This domain has no starter items. Anything it adds comes
              with an answer.</p>
          }
        } @else if (question(); as current) {
          <div class="questions">
            <section class="rq-panel list" aria-labelledby="initial-questions" data-testid="domain-questions">
              <h2 id="initial-questions" class="rq-subheading">Initial questions</h2>
              <ul>
                @for (q of domain().questions; track q.id) {
                  <li><button type="button" class="pick" [attr.aria-current]="q === current ? 'true' : null"
                              [attr.data-testid]="'domain-pick-' + q.id" (click)="pick(q.id)">
                    <span>{{ q.text }}</span> <i class="pi pi-chevron-right" aria-hidden="true"></i>
                  </button></li>
                }
              </ul>
            </section>
            <section #asked class="rq-panel asked" aria-label="The question and its answers">
              <app-domain-question [question]="current" />
            </section>
          </div>
        } @else {
          <p class="none" data-testid="domain-questions-empty">This domain asks no questions.</p>
        }
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }
    p, ul, ol { margin: 0; }
    ul { padding: 0; list-style: none; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: var(--rq-space-3) var(--rq-space-6); margin-bottom: var(--rq-space-6); }
    .heading { flex: 1 1 20rem; }
    .title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-3); }
    .title > app-tag, .title > .rq-key { letter-spacing: normal; }
    .title > app-page-header { min-width: 0; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2); max-width: 100%; }
    .note { display: flex; align-items: baseline; gap: var(--rq-space-2); margin-bottom: var(--rq-space-4); }
    .note .pi { color: var(--p-primary-color); }
    .panel { margin-top: var(--rq-space-4); }
    .none { color: var(--p-text-secondary-color); }
    .types { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); padding: var(--rq-space-3) var(--rq-space-4); }
    .type { display: inline-flex; align-items: center; gap: var(--rq-space-2); min-height: 2.5rem; padding: 0 var(--rq-space-3);
      border: 1px solid transparent; border-radius: var(--rq-radius-md); background: none; font: inherit;
      font-weight: var(--rq-font-weight-semibold); color: var(--p-text-secondary-color); cursor: pointer; }
    .type:hover, .pick:hover { background: var(--rq-tint-bg); }
    .type[aria-pressed='true'] { border-color: currentColor; background: var(--rq-tag-primary-bg); color: var(--rq-tag-primary-fg); }
    .type[aria-pressed='true'] .rq-tab-count { background: var(--rq-card-bg); color: inherit; }
    .type:focus-visible, .pick:focus-visible { outline: var(--rq-focus-ring-width) solid var(--rq-focus-ring-color); outline-offset: -2px; }
    .item { display: grid; grid-template-columns: auto minmax(10rem, 2fr) 3fr; gap: var(--rq-space-1) var(--rq-space-3);
      align-items: baseline; margin: 0 var(--rq-space-4); padding: var(--rq-space-3) 0; border-top: 1px solid var(--rq-card-border);
      overflow-wrap: anywhere; }
    .icon { color: var(--p-primary-color); }
    .name { font-weight: var(--rq-font-weight-bold); }
    .text { color: var(--p-text-secondary-color); }
    .text ol { padding-left: 1.25rem; }
    .questions { display: grid; grid-template-columns: minmax(14rem, 1fr) 3fr; align-items: start; gap: var(--rq-space-4); }
    .list h2 { padding: var(--rq-space-3) var(--rq-space-4); }
    .pick { display: flex; justify-content: space-between; align-items: center; gap: var(--rq-space-2); width: 100%;
      min-height: 2.75rem; padding: var(--rq-space-2) var(--rq-space-4); border: 0; border-top: 1px solid var(--rq-card-border);
      background: none; font: inherit; text-align: left; overflow-wrap: anywhere; color: var(--p-text-secondary-color); cursor: pointer; }
    .pick .pi { flex: none; font-size: 0.75em; }
    .pick[aria-current] { background: var(--rq-tint-bg); box-shadow: inset 3px 0 0 var(--p-primary-color);
      font-weight: var(--rq-font-weight-bold); color: var(--p-primary-color); }
    .asked { padding: var(--rq-space-4); }
    @media (max-width: 48rem) {
      .item { grid-template-columns: auto 1fr; }
      .text { grid-column: 2; }
      .questions { grid-template-columns: minmax(0, 1fr); }
    }
  `],
})
export class DomainPreviewComponent {
  readonly domain = input.required<DomainDto>();
  /** What happens to the items and the questions here; "Open Issues." follows it. */
  readonly note = input.required<string>();

  private readonly route = inject(ActivatedRoute);
  private readonly queryState = inject(QueryStateService);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly tab = computed<PreviewTab>(() => {
    const { tab } = { tab: this.params().get('tab'), ...this.queryState.pending() };
    return tab === 'questions' ? 'questions' : 'items';
  });
  readonly tabList = computed<IconTab[]>(() => [
    { value: 'items', label: 'Included at setup', count: domainEntityCount(this.domain().base), testid: 'domain-tab-items' },
    { value: 'questions', label: 'Questions after setup', count: this.domain().questions.length, testid: 'domain-tab-questions' },
  ]);

  readonly groups = computed(() => domainEntityGroups(this.domain().base));
  /** The type chosen; the first one the domain has until then, or when it has none of that type. */
  readonly type = linkedSignal<string, string | null>({ source: () => this.domain().key, computation: () => null });
  readonly group = computed(() => this.groups().find(g => g.key === this.type()) ?? this.groups()[0] ?? null);

  readonly questionId = linkedSignal<DomainDto, number | null>({ source: this.domain, computation: () => null });
  readonly question = computed<DomainQuestionDto | null>(() =>
    this.domain().questions.find(q => q.id === this.questionId()) ?? this.domain().questions[0] ?? null);

  private readonly injector = inject(Injector);
  private readonly asked = viewChild<ElementRef<HTMLElement>>('asked');

  /** Shows the question, and brings it into view where it is under the list rather than beside it. */
  pick(id: number): void {
    this.questionId.set(id);
    afterNextRender(() => this.asked()?.nativeElement.scrollIntoView?.({ block: 'nearest' }), { injector: this.injector });
  }

  showTab(tab: string): void {
    void this.queryState.update(this.route, { tab: tab === 'questions' ? tab : null });
  }
}
