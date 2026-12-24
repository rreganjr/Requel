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
  ChangeDetectionStrategy, Component, ContentChild, DestroyRef, Directive, OnInit, TemplateRef, computed, contentChildren,
  inject, input, linkedSignal, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EntityKeyComponent } from './entity-key';
import { PageHeaderComponent } from './page-header';
import { SubmitErrorComponent } from './app-submit-error';
import { UpdateBannerComponent } from './app-update-banner';
import { AppCardComponent } from './app-card';
import { LoadingStateComponent } from './loading-state';
import { ErrorStateComponent } from './error-state';
import { AnnotationsSectionComponent } from './annotations-section';
import { SourcesSectionComponent } from './sources-section';
import { carriedListState } from './list-return';

/** "story" → "stories", "goal" → "goals"; enough for the entity nouns. */
function plural(noun: string): string {
  return /[^aeiou]y$/.test(noun) ? noun.slice(0, -1) + 'ies' : noun + 's';
}

/** #525: where an entity editor is. `not-found` is a 404 on the entity read. */
export type EntityEditorState = 'loading' | 'not-found' | 'error' | 'ready';

/**
 * Marks the editor's body: `<ng-template rqEditorBody> ...form... </ng-template>`.
 *
 * A template, not plain projected content, because Angular creates projected content whether or
 * not the `<ng-content>` is rendered. The body holds the form, wizard and relationship sections;
 * as plain content they would be built (and start their own loads) while the editor is still
 * loading or has found nothing. As a template the shell stamps it out only once `ready`.
 */
@Directive({ selector: 'ng-template[rqEditorBody]', standalone: true })
export class EntityEditorBodyDirective {
  readonly template = inject(TemplateRef);
}

/** #625: a tab of an item's page. The first one is the default and leaves `tab` off the URL. */
export interface EntityEditorTab {
  /** The `tab` query parameter's value, and the `rqEditorTab` template it shows. */
  key: string;
  label: string;
  /** Shown beside the label; left out when null. */
  count?: number | null;
}

/** #625: the tab the shell adds last, with the item's annotations and sources. */
export const NOTES_TAB = 'notes';

/**
 * #625: one tab's content: `<ng-template rqEditorTab="actors"> ... </ng-template>`. A template for
 * the reason `rqEditorBody` is one: nothing in a tab is built, or loads, until it is first opened.
 *
 * #626: a tab whose content depends on whether the user can edit the item takes two templates, one
 * with `rqEditorTabFor="edit"` (the form) and one with `rqEditorTabFor="read"` (the static page).
 */
@Directive({ selector: 'ng-template[rqEditorTab]', standalone: true })
export class EntityEditorTabDirective {
  readonly key = input.required<string>({ alias: 'rqEditorTab' });
  /** Who the template is for; everyone when left out. */
  readonly audience = input<'edit' | 'read' | null>(null, { alias: 'rqEditorTabFor' });
  readonly template = inject(TemplateRef);
}

/**
 * #525: the frame every entity editor shares, so header, states and section order live in one
 * place:
 *
 * - the header: `app-page-header` plus an actions row (`[actions]` slot), wrapping on a narrow
 *   window (#519);
 * - the save-error banner and the changed-elsewhere banner;
 * - loading, load-error, not-found and ready states;
 * - in the ready state the `[status]` slot (#501's review status), the body (`rqEditorBody`
 *   template), then Annotations and Sources.
 *
 * #625: an item's page can have tabs instead of one long body. The host passes {@link tabs} and an
 * `rqEditorTab` template for each, and the shell adds Notes & issues. The tab is in the `tab` query
 * parameter, so a reload, Back and a copied link agree; an unknown one shows the first tab. A tab
 * that has been opened stays built while another is shown, so what was typed in it is kept. While
 * {@link tabs} is empty the shell shows `rqEditorBody`, which is how a page switches to its form.
 *
 * #626: an item whose content is its own text lands by permission instead. Its first tab has a template
 * for each case, and the shell shows the one {@link canEdit} calls for: someone who can edit starts on
 * the form, and anyone else on the page to read.
 *
 * Two more slots go with it: `[lead]` above the title, for the way back, and `[summary]` under it.
 *
 * Anything that must outlive a state change (dialogs, `p-confirmDialog`) goes in the `[after]`
 * slot, which is always rendered.
 *
 * Not found shows only its title and a link back to the list: no actions, banners or sections,
 * since there is nothing to act on.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-entity-editor',
  standalone: true,
  imports: [
    NgTemplateOutlet, RouterLink,
    PageHeaderComponent, EntityKeyComponent, SubmitErrorComponent, UpdateBannerComponent, AppCardComponent,
    LoadingStateComponent, ErrorStateComponent, AnnotationsSectionComponent, SourcesSectionComponent,
  ],
  template: `
    <ng-content select="[lead]" />
    <div class="entity-editor-header" [class.rq-display]="display()">
      <app-page-header [eyebrow]="eyebrow()" [title]="headerTitle()" />
      @if (state() !== 'not-found') {
        <div class="page-actions"><ng-content select="[actions]" /></div>
      }
    </div>
    @if (state() === 'ready' && entityKey(); as key) {
      <app-entity-key class="entity-editor-key" [key]="key" [testid]="testid() + '-key'" />
    }

    @if (state() !== 'not-found') {
      <app-submit-error [message]="saveError()" [retryable]="saveRetryable()" (retry)="retrySave.emit()"
                        [testid]="saveErrorTestid() || testid() + '-error'" />
      @if (updateAvailable()) {
        <app-update-banner [message]="updateMessage()" [testid]="updateTestid()"
                           (reload)="reloadUpdate.emit()" (dismiss)="dismissUpdate.emit()" />
      }
    }

    @switch (state()) {
      @case ('loading') {
        <app-card>
          <app-loading-state [label]="'Loading ' + noun() + '…'" [lines]="loadingLines()"
                             [testid]="testid() + '-loading'" />
        </app-card>
      }
      @case ('error') {
        <app-error-state [message]="loadError() ?? ('Failed to load ' + noun() + '.')"
                         [testid]="testid() + '-load-error'" (retry)="retryLoad.emit()" />
      }
      @case ('not-found') {
        <app-card>
          <div class="not-found" [attr.data-testid]="testid() + '-not-found'">
            <p class="not-found__message">
              There is no {{ noun() }} at this address. It may have been deleted, or the link may be out of date.
            </p>
            @if (listLink(); as link) {
              <a [routerLink]="link" [attr.data-testid]="testid() + '-not-found-list'">{{ listLabel() }}</a>
            }
          </div>
        </app-card>
      }
      @case ('ready') {
        <ng-content select="[status]" />
        <ng-content select="[summary]" />
        @if (tabs().length) {
          <nav class="rq-tabs" [attr.aria-label]="entityLabel() + ' views'" [attr.data-testid]="testid() + '-tabs'">
            @for (t of allTabs(); track t.key; let first = $first) {
              <a [routerLink]="[]" [queryParams]="{ tab: first ? null : t.key }" queryParamsHandling="merge"
                 [state]="listState" [attr.aria-current]="activeTab() === t.key ? 'page' : null"
                 [attr.data-testid]="testid() + '-tab-' + t.key">
                {{ t.label }}
                @if (t.count != null) {
                  <span class="rq-tab-count" [attr.data-testid]="testid() + '-count-' + t.key">{{ t.count }}</span>
                }
              </a>
            }
          </nav>
          @for (t of allTabs(); track t.key) {
            @if (opened().has(t.key)) {
              <div [hidden]="activeTab() !== t.key" [attr.data-testid]="testid() + '-panel-' + t.key">
                @if (t.key === notesTab) {
                  <ng-container [ngTemplateOutlet]="notes" />
                } @else if (templateFor(t.key); as template) {
                  <ng-container [ngTemplateOutlet]="template" />
                }
              </div>
            }
          }
        } @else {
          @if (body) {
            <ng-container [ngTemplateOutlet]="body.template" />
          }
          <ng-container [ngTemplateOutlet]="notes" />
        }
      }
    }

    <ng-template #notes>
      @if (showAnnotations()) {
        <app-annotations-section (resolved)="issueResolved.emit()" [projectName]="projectName()"
                                 [entityType]="entityType()" [entityId]="entityId()" />
      }
      @if (showSources()) {
        <app-sources-section [projectName]="projectName()" [entityType]="entityType()"
                             [entityId]="entityId()" />
      }
    </ng-template>

    <ng-content select="[after]" />
  `,
  styles: [`
    :host { display: block; }
    /* #519: the actions wrap under the title on a narrow window instead of squeezing it. */
    .entity-editor-header {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;
      gap: var(--rq-space-2); margin-bottom: var(--rq-space-4);
    }
    .page-actions { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    /* #542: the key sits just under the title. */
    .entity-editor-key { display: block; margin: calc(-1 * var(--rq-space-2)) 0 var(--rq-space-4); }
    .not-found { display: flex; flex-direction: column; gap: var(--rq-space-2); }
    .not-found__message { margin: 0; }
  `],
})
export class EntityEditorComponent implements OnInit {
  // Optional: a spec that renders an editor without tabs has no query parameters to offer.
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  /** The entity's name, or "New Goal" and so on. */
  readonly title = input('');
  /** Optional context line above the title (the step editor's "Step"). */
  readonly eyebrow = input('');
  /** Title-case name of the kind of entity, for the not-found heading: "Goal", "Use case". */
  readonly entityLabel = input.required<string>();
  /** Lower-case name for running text; defaults to `entityLabel` lower-cased. */
  readonly nounInput = input<string | undefined>(undefined, { alias: 'noun' });
  readonly state = input.required<EntityEditorState>();
  readonly loadError = input<string | null>(null);
  readonly loadingLines = input(4);
  /** Router link to the entity's list, offered from the not-found state. */
  readonly listLink = input<unknown[] | null>(null);
  /** Text of that link; defaults to "Back to <nouns>". */
  readonly listLabelInput = input<string | undefined>(undefined, { alias: 'listLabel' });

  readonly saveError = input<string | null>(null);
  readonly saveRetryable = input(false);
  /** The save-error banner's test id; defaults to `<testid>-error`. */
  readonly saveErrorTestid = input('');

  readonly updateAvailable = input(false);
  readonly updateTestid = input('update-banner');

  readonly projectName = input('');
  readonly entityType = input('');
  readonly entityId = input<number | null>(null);
  /** #542: the entity's key, shown under the title with a copy button; null for a new one. */
  readonly entityKey = input<string | null>(null);
  /** #625: the item's tabs; the shell adds Notes & issues after them. None shows `rqEditorBody`. */
  readonly tabs = input<EntityEditorTab[]>([]);
  /** #626: whether the user can edit the item, which picks between a tab's two templates. */
  readonly canEdit = input(false);
  /** #625: the large title of the redesigned pages. */
  readonly display = input(false);
  readonly showAnnotations = input(true);
  readonly showSources = input(true);

  /** Prefix for the state test ids: `<testid>-loading`, `-load-error`, `-not-found`, `-error`. */
  readonly testid = input('entity-editor');

  readonly retryLoad = output<void>();
  readonly retrySave = output<void>();
  readonly reloadUpdate = output<void>();
  readonly dismissUpdate = output<void>();
  readonly issueResolved = output<void>();

  @ContentChild(EntityEditorBodyDirective) body?: EntityEditorBodyDirective;

  protected readonly notesTab = NOTES_TAB;
  /** The list this page was opened from, kept on the history entries the tabs make (#632). */
  protected readonly listState = carriedListState();
  private readonly tabTemplates = contentChildren(EntityEditorTabDirective);
  private readonly tabParam = signal<string | null>(null);
  readonly allTabs = computed<EntityEditorTab[]>(() =>
    this.tabs().length && (this.showAnnotations() || this.showSources())
      ? [...this.tabs(), { key: NOTES_TAB, label: 'Notes & issues' }] : this.tabs());
  readonly activeTab = computed(() => {
    const tabs = this.allTabs();
    return (tabs.find(t => t.key === this.tabParam()) ?? tabs[0])?.key ?? null;
  });
  /** The tabs built so far: each when it is first shown, and kept after that. */
  protected readonly opened = linkedSignal<string | null, ReadonlySet<string>>({
    source: this.activeTab,
    computation: (tab, previous) => tab ? new Set([...(previous?.value ?? []), tab]) : previous?.value ?? new Set(),
  });

  ngOnInit(): void {
    this.route?.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.tabParam.set(params.get('tab')));
  }

  protected templateFor(key: string): TemplateRef<unknown> | null {
    const audience = this.canEdit() ? 'edit' : 'read';
    return this.tabTemplates().find(t => t.key() === key && (t.audience() ?? audience) === audience)?.template ?? null;
  }

  readonly noun = computed(() => this.nounInput() ?? this.entityLabel().toLowerCase());
  readonly headerTitle = computed(() =>
    this.state() === 'not-found' ? this.entityLabel() + ' not found' : this.title());
  readonly updateMessage = computed(() =>
    'This ' + this.noun() + ' was changed elsewhere. Your unsaved changes are preserved.');
  readonly listLabel = computed(() => this.listLabelInput() ?? 'Back to ' + plural(this.noun()));
}
