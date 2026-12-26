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
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, input, linkedSignal, signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { AnnouncerService } from '../../core/announcer.service';
import { refusalMessage } from '../../core/command.service';
import { PermissionService } from '../../core/permission.service';
import { TermService } from '../../core/term.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GlossaryTermDto, ReplaceTermTextResultDto } from '../../models/term';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { ENTITY_ICONS, entityRoute, entityTypeLabel } from '../../shared/entity-routes';
import { carriedListState } from '../../shared/list-return';

/** The two terms of a replacement, by the names the user sees while deciding on it. */
interface Wording { termId: number; termName: string; synonymId: number; synonymName: string }

/** The items that use one of the names, or that are linked and use none of them. */
interface UsageGroup {
  key: string;
  title: string;
  /** What the name can be replaced with; null for the preferred term's own name. */
  replace: Wording | null;
  items: EntityReferenceDto[];
  /** Those of the items the user can replace it in. */
  editable: EntityReferenceDto[];
}

interface Review extends Wording { items: EntityReferenceDto[]; notEditable: number }
interface Outcome { title: string; lists: { title: string; testid: string; items: EntityReferenceDto[] }[] }

/**
 * The types whose wording can be replaced, with the permission each is edited by. A model relationship has
 * none of its own: its name is that of its two ends.
 */
const EDITED_AS: Record<string, string> = {
  Goal: 'Goal', Story: 'Story', Actor: 'Actor', UseCase: 'UseCase', Scenario: 'Scenario', Step: 'Scenario', SolutionElement: 'SolutionElement',
};

/** Ids are per type: a story and a use case can have the same one. */
const identity = (r: EntityReferenceDto) => r.entityType + ':' + r.id;

/** #633: how many items are linked to the term or use one of its names; one that uses two counts once. */
export function usageCount(term: GlossaryTermDto | null): number {
  return new Set([...(term?.referers ?? []), ...(term?.nameUses ?? []),
    ...(term?.synonymUses ?? []).flatMap(use => use.referers)].map(identity)).size;
}

/**
 * #633: a glossary term's Used in tab: the project's items by the name they use, and the replacement of
 * an alternate name with the preferred one, in one item or, after a review, in all that the user can edit.
 *
 * A replacement sends the names the user saw. When one of the terms was renamed in the meantime the server
 * changes nothing, and the page offers the review again with the names as they are now.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-term-usage',
  standalone: true,
  imports: [RouterLink, ButtonModule, DialogModule, SubmitErrorComponent],
  template: `
    <div class="rq-item-sections" data-testid="term-usage">
      @if (failure(); as failed) {
        <app-submit-error [message]="failed.message" heading="The replacement failed" [retryable]="true"
                          retryLabel="Review again" testid="term-replace-error" (retry)="reviewAgain()" />
      }
      @if (outcome(); as done) {
        <section #result class="rq-panel" tabindex="-1" aria-labelledby="termOutcomeTitle" data-testid="term-replace-outcome">
          <div class="head outcome-head">
            <h2 id="termOutcomeTitle" class="rq-subheading">{{ done.title }}</h2>
            <p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" size="small" ariaLabel="Dismiss the results"
                      data-testid="term-outcome-dismiss" (onClick)="outcome.set(null)" />
          </div>
          @for (list of done.lists; track list.testid) {
            @if (list.items.length) {
              <div class="result" [attr.data-testid]="list.testid">
                <h3>{{ list.title }} <span class="rq-tab-count">{{ list.items.length }}</span></h3>
                <ul>
                  @for (item of list.items; track identity(item)) {
                    <li>
                      @if (linkOf(item); as link) { <a [routerLink]="link">{{ latestName(item) }}</a> } @else { {{ latestName(item) }} }
                      <span class="type">{{ typeOf(item) }}</span>
                    </li>
                  }
                </ul>
              </div>
            }
          }
        </section>
      }

      @for (group of groups(); track group.key) {
        <section class="rq-panel" [attr.aria-label]="group.title" data-testid="term-usage-group">
          <div class="head" [class.to-replace]="group.replace">
            <div>
              <h2 class="rq-subheading" data-testid="term-usage-title">{{ group.title }}</h2>
              @if (group.replace; as wording) {
                <p data-testid="term-usage-preferred">{{ group.editable.length ? 'Replace with' : 'The preferred term is' }}
                  @if (alternate()) {
                    <a [routerLink]="preferredLink()" [state]="listState"><strong>{{ wording.termName }}</strong></a>
                  } @else {
                    <strong>{{ wording.termName }}</strong>
                  }
                </p>
              } @else if (group.key === 'other') {
                <p>Linked to this term, but {{ alternate() ? 'they don’t use this name.' : 'they use none of its names.' }}</p>
              }
            </div>
            @if (group.editable.length > 1 && group.replace) {
              <p-button [label]="'Review ' + group.editable.length + ' replacements'" icon="pi pi-sync" data-testid="term-review-replacements"
                        [ariaLabel]="'Review ' + group.editable.length + ' replacements of ' + group.replace.synonymName"
                        [disabled]="replacing()" (onClick)="review(group)" />
            }
          </div>
          <ul class="items">
            @for (item of group.items; track identity(item)) {
              <li data-testid="term-usage-row">
                <span class="rq-icon-tile" aria-hidden="true"><i [class]="iconOf(item)"></i></span>
                <div class="item">
                  @if (linkOf(item); as link) {
                    <a class="rq-item-link" [routerLink]="link" data-testid="term-usage-link">{{ item.name }}</a>
                  } @else {
                    <span class="name">{{ item.name }}</span>
                  }
                  <span class="type">{{ typeOf(item) }}</span>
                </div>
                @if (group.replace && group.editable.includes(item)) {
                  <p-button label="Replace wording" severity="secondary" [outlined]="true" size="small" data-testid="term-replace"
                            [ariaLabel]="'Replace wording in ' + item.name + ': ' + group.replace.synonymName + ' with ' + group.replace.termName"
                            [disabled]="replacing()" (onClick)="replace(group.replace, [item])" />
                } @else if (linkOf(item); as link) {
                  <a class="rq-action-link open" [routerLink]="link" [attr.aria-label]="'Open ' + typeOf(item).toLowerCase() + ': ' + item.name">
                    <span class="open-text">Open {{ typeOf(item).toLowerCase() }}</span> <i class="pi pi-arrow-right" aria-hidden="true"></i>
                  </a>
                }
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="rq-panel none" data-testid="term-usage-empty">No item uses this {{ alternate() ? 'name' : 'term' }} yet.</p>
      }
    </div>

    <p-dialog header="Review replacements" [visible]="!!reviewing()" (visibleChange)="$event || stopReviewing()" (onHide)="returnFocus()" [modal]="true" [focusOnShow]="true"
              appendTo="body" [closable]="!replacing()" [closeOnEscape]="!replacing()" closeAriaLabel="Close" [style]="{ width: '36rem' }"
              [breakpoints]="{ '640px': '95vw' }" data-testid="term-review-dialog">
      @if (reviewing(); as r) {
        <p class="change" data-testid="term-review-wording">
          <span class="wording">{{ r.synonymName }}</span>
          <i class="pi pi-arrow-right" aria-hidden="true"></i><span class="rq-visually-hidden">becomes</span>
          <span class="wording">{{ r.termName }}</span>
        </p>
        <p>Every use in the name or text of {{ r.items.length === 1 ? 'this item' : 'these ' + r.items.length + ' items' }} is replaced.</p>
        <ul class="items to-review" tabindex="0" aria-label="Items to change">
          @for (item of r.items; track identity(item)) {
            <li data-testid="term-review-row">
              <span class="rq-icon-tile" aria-hidden="true"><i [class]="iconOf(item)"></i></span>
              <div class="item"><span class="name">{{ item.name }}</span> <span class="type">{{ typeOf(item) }}</span></div>
            </li>
          }
        </ul>
        @if (r.notEditable) {
          <p class="type" data-testid="term-review-not-editable">
            {{ r.notEditable === 1 ? '1 more item uses' : r.notEditable + ' more items use' }} it, but you can’t change
            {{ r.notEditable === 1 ? 'it.' : 'them.' }}
          </p>
        }
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" [disabled]="replacing()" data-testid="term-review-cancel" (onClick)="stopReviewing()" />
        <p-button [label]="'Replace in ' + count(reviewing()?.items?.length ?? 0)" icon="pi pi-check" [loading]="replacing()"
                  data-testid="term-review-confirm" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    ul { margin: 0; padding: 0; list-style: none; }
    p { margin: 0; }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-2) var(--rq-space-4);
      padding: var(--rq-space-4); }
    .head p { color: var(--p-text-secondary-color); }
    .head h2 { overflow-wrap: anywhere; }
    .outcome-head { flex-wrap: nowrap; }
    .head a, .result a { color: var(--p-primary-color); }
    .to-replace { background: var(--rq-tint-bg); }
    .items li { display: flex; align-items: center; gap: var(--rq-space-3); padding: var(--rq-space-3) var(--rq-space-4);
      border-top: 1px solid var(--rq-card-border); }
    .item { flex: 1; min-width: 0; }
    .item > * { display: block; overflow-wrap: anywhere; }
    .name { font-weight: var(--rq-font-weight-semibold); }
    .type { font-size: var(--rq-font-size-sm); color: var(--p-text-secondary-color); }
    .open { white-space: nowrap; }
    @container (max-width: 30rem) { .open-text { display: none; } }
    .none { padding: var(--rq-space-4); color: var(--p-text-muted-color); }
    .result { padding: var(--rq-space-3) var(--rq-space-4); border-top: 1px solid var(--rq-card-border); }
    .result h3 { margin: 0 0 var(--rq-space-1); font-size: var(--rq-font-size-base); }
    .result li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--rq-space-2); overflow-wrap: anywhere; }
    .change { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-2) var(--rq-space-3); margin-bottom: var(--rq-space-3); }
    .wording { padding: var(--rq-space-1) var(--rq-space-3); border-radius: var(--rq-radius-md); background: var(--rq-tint-bg);
      font-weight: var(--rq-font-weight-semibold); overflow-wrap: anywhere; }
    .to-review { margin-block: var(--rq-space-3); border-bottom: 1px solid var(--rq-card-border); max-height: 40vh; overflow-y: auto; }
  `],
})
export class TermUsageComponent {
  private readonly termService = inject(TermService);
  private readonly permissions = inject(PermissionService);
  private readonly announcer = inject(AnnouncerService);
  private readonly messages = inject(MessageService);
  private readonly injector = inject(Injector);
  private destroyed = false;
  protected readonly listState = carriedListState();

  readonly projectName = input.required<string>();
  readonly term = input.required<GlossaryTermDto>();
  /** Reads the term again, which the page does; its uses are then as they are now. */
  readonly reload = input.required<() => Promise<boolean>>();

  readonly alternate = computed(() => this.term().canonicalTermId != null);
  readonly groups = computed<UsageGroup[]>(() => {
    const term = this.term();
    const groups: UsageGroup[] = (term.synonymUses ?? []).filter(use => use.referers.length).map(use => this.group(
      { termId: term.id, termName: term.name, synonymId: use.synonymId, synonymName: use.synonymName }, use.synonymName, use.referers));
    if (term.nameUses?.length) {
      groups.push(this.group(term.canonicalTermId == null ? null
        : { termId: term.canonicalTermId, termName: term.canonicalTermName ?? '', synonymId: term.id, synonymName: term.name },
      term.name, term.nameUses));
    }
    const using = new Set(groups.flatMap(g => g.items).map(identity));
    const others = (term.referers ?? []).filter(r => !using.has(identity(r)));
    return others.length ? [...groups, { key: 'other', title: 'Other references', replace: null, items: others, editable: [] }] : groups;
  });

  /** What this page shows about a replacement goes when another term opens in it. */
  private readonly termId = computed(() => this.term().id);
  readonly reviewing = linkedSignal<number, Review | null>({ source: this.termId, computation: () => null });
  readonly outcome = linkedSignal<number, Outcome | null>({ source: this.termId, computation: () => null });
  readonly failure = linkedSignal<number, { message: string; synonymId: number } | null>({ source: this.termId, computation: () => null });
  /** A replacement is on its way, so no other one starts. */
  readonly replacing = signal(false);
  private readonly result = viewChild<ElementRef<HTMLElement>>('result');
  private readonly document = inject(DOCUMENT);
  /** What had the focus when the review opened. */
  private opener: HTMLElement | null = null;

  readonly identity = identity;
  readonly iconOf = (r: EntityReferenceDto) => ENTITY_ICONS[r.entityType.endsWith('Stakeholder') ? 'Stakeholder' : r.entityType] ?? 'pi pi-file';
  readonly typeOf = (r: EntityReferenceDto) => entityTypeLabel(r.entityType);
  readonly linkOf = (r: EntityReferenceDto) => entityRoute(this.projectName(), r.entityType, r.id, r.entityKey);
  readonly preferredLink = computed(() => ['/projects', this.projectName(), 'terms', this.term().canonicalTermKey ?? this.term().canonicalTermId]);

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.destroyed = true; });
    // Back can show another tab, and a review on top of it would be of a page that isn't there.
    inject(ActivatedRoute).queryParamMap?.pipe(takeUntilDestroyed()).subscribe(() => this.stopReviewing());
  }

  private group(replace: Wording | null, name: string, items: EntityReferenceDto[]): UsageGroup {
    return { key: replace ? String(replace.synonymId) : 'name', title: `Uses “${name}”`, replace, items,
      editable: items.filter(r => r.entityType in EDITED_AS && this.permissions.canEdit(EDITED_AS[r.entityType])) };
  }

  /** An answer for a page the user has left: another term is in it, or it is gone. */
  private left(page: number): boolean {
    return this.destroyed || page !== this.termId();
  }

  count(n: number): string {
    return n === 1 ? '1 item' : `${n} items`;
  }

  /** The item's name now; a result has the one from before its name was changed. */
  latestName(item: EntityReferenceDto): string {
    return this.groups().flatMap(g => g.items).find(r => identity(r) === identity(item))?.name ?? item.name ?? `${this.typeOf(item)} ${item.id}`;
  }

  /** Opens the review of a group: what would change to what, and where. It writes nothing. */
  review(group: UsageGroup): void {
    if (!group.replace) return;
    this.failure.set(null);
    this.opener = this.document.activeElement as HTMLElement | null;
    this.reviewing.set({ ...group.replace, items: group.editable, notEditable: group.items.length - group.editable.length });
  }

  stopReviewing(): void {
    if (!this.replacing()) this.reviewing.set(null);
  }

  /** The review closed without a change to show: back to the button that opened it. */
  returnFocus(): void {
    if (this.opener?.isConnected) this.opener.focus();
    this.opener = null;
  }

  /** Sends what was reviewed, even when the page behind the review has changed. */
  async confirm(): Promise<void> {
    const review = this.reviewing();
    if (review) await this.replace(review, review.items);
  }

  async replace(wording: Wording, items: EntityReferenceDto[]): Promise<void> {
    if (this.replacing() || !items.length) return;
    const { termId, termName, synonymId, synonymName } = wording;
    const page = this.termId();
    this.replacing.set(true);
    this.outcome.set(null);
    this.failure.set(null);
    try {
      const result = await this.termService.replaceTermText(this.projectName(), termId, synonymId, items, { synonymName, termName });
      if (this.left(page)) return;
      this.reviewing.set(null);
      if (!result.success) {
        this.failure.set({ message: refusalMessage(result, 'Review it again, then retry.'), synonymId });
        return;
      }
      this.opener = null;
      const { applied = [], refused = [], unchanged = [] } = result.entity ?? {} as Partial<ReplaceTermTextResultDto>;
      await this.reload()();
      if (this.left(page)) return;
      const kept = refused.length + unchanged.length;
      const title = applied.length ? `Replaced “${synonymName}” with “${termName}”` : 'Nothing was replaced';
      this.outcome.set({ title, lists: [
        { title: 'Changed', testid: 'term-outcome-applied', items: applied },
        { title: 'Not changed, because you can’t edit them', testid: 'term-outcome-refused', items: refused },
        { title: `Not changed, because they no longer use “${synonymName}”`, testid: 'term-outcome-unchanged', items: unchanged },
      ] });
      this.announcer.announce(applied.length ? `${this.count(applied.length)} changed${kept ? `, ${kept} not changed` : ''}.` : `${title}.`);
      // The button that had the focus can be gone.
      afterNextRender(() => this.result()?.nativeElement.focus(), { injector: this.injector });
    } finally {
      this.replacing.set(false);
    }
  }

  /** After a failure: the same replacement with the names and items as they are now. */
  async reviewAgain(): Promise<void> {
    const synonymId = this.failure()?.synonymId;
    const page = this.termId();
    if (!await this.reload()() || this.left(page)) return;
    const group = this.groups().find(g => g.replace?.synonymId === synonymId);
    if (group?.editable.length) {
      this.review(group);
    } else {
      this.failure.set(null);
      this.messages.add({ severity: 'info', summary: 'Nothing left to replace', life: 5000 });
    }
  }
}
