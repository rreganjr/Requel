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
  ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { DictionaryWordDto, IgnoredFindingDto } from '../../models/dictionary';
import { DictionaryService } from '../../core/dictionary.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { DictionaryWordListComponent } from '../../shared/dictionary-word-list';
import { IgnoredFindingListComponent } from '../../shared/ignored-finding-list';
import { listState } from '../../shared/list-state';
import { afterConfirmation } from '../../shared/return-focus';

/** The page's tabs, by the `tab` query parameter; the first one leaves it off. */
type DictionaryTab = 'words' | 'ignored';

/** One tab's list, read and changed on its own: a failure in one leaves the other as it is. */
class DictionaryList<T> {
  readonly items = signal<T[]>([]);
  readonly loading = signal(true);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  /** Why the last change to it failed. */
  readonly failure = signal<string | null>(null);
  /** The id of the entry being removed. */
  readonly removing = signal<number | null>(null);
  /** Only the answer to the last read counts. */
  latest = 0;

  reset(): void {
    this.latest++;
    this.items.set([]);
    this.loading.set(true);
    this.loaded.set(false);
    this.error.set(null);
    this.failure.set(null);
    this.removing.set(null);
  }
}

/**
 * A project's Dictionary, at /projects/:name/dictionary, in two tabs (#634): the words its spell checker
 * accepts (#319), and the assistant findings it was told to ignore (#320). Each says where its entries apply.
 * <p>
 * Every stakeholder can see both; changing either needs Project[Edit], which the server enforces too. Words
 * added by resolving an "Add to Dictionary" issue land here as well. Removing a word does not re-check text
 * already analyzed; stopping an ignore re-checks the item it was on.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-dictionary',
  standalone: true,
  imports: [ListPageComponent, RouterLink, SubmitErrorComponent, DictionaryWordListComponent, IgnoredFindingListComponent],
  template: `
    <app-list-page title="Dictionary" layout="open" [showSearch]="false" data-testid="dictionary-page">
      <nav class="rq-tabs" aria-label="Dictionary views" data-testid="dictionary-tabs">
        @for (t of tabs(); track t.key) {
          <a [routerLink]="[]" [queryParams]="t.params" [attr.aria-current]="tab() === t.key ? 'page' : null"
             [attr.data-testid]="'dictionary-tab-' + t.key">{{ t.label }}
            @if (t.count !== null) { <span class="rq-tab-count">{{ t.count }}</span> }</a>
        }
      </nav>
      <!-- Tracked by project, so that opening another one starts its forms again. -->
      @for (project of projects(); track project.name) {
        @if (tab() === 'words') {
          <p class="scope" data-testid="dictionary-scope">Words the spell checker accepts in {{ project.name }}, in addition to the standard dictionaries.</p>
          <app-submit-error [message]="words.failure()" testid="project-dictionary-failure" />
          <app-dictionary-word-list [list]="wordsList" [words]="permitted() ? words.items() : []" [loading]="words.loading() || !permitted()"
                                    [loadError]="words.error()" [canAdd]="canEdit()" [canRemove]="canEdit()" [adding]="adding()"
                                    [removing]="words.removing()"
                                    testid="project-dictionary"
                                    emptyMessage="Words added here, or by resolving an 'Add to Dictionary' issue, appear in this list."
                                    (add)="addWord($event)" (remove)="removeWord($event)" (retry)="loadWords(true)" />
        } @else {
          <p class="scope" data-testid="dictionary-scope">Each finding is ignored on the item and field shown, and a glossary term in the
            whole project. Stop ignoring one to have the item checked again.</p>
          <app-submit-error [message]="ignored.failure()" testid="ignored-findings-failure" />
          <app-ignored-finding-list [list]="ignoredList" [findings]="permitted() ? ignored.items() : []" [loading]="ignored.loading() || !permitted()"
                                    [loadError]="ignored.error()" [canRemove]="canEdit()" [removing]="ignored.removing()"
                                    [projectName]="project.name"
                                    (remove)="stopIgnoring($event)" (retry)="loadIgnored(true)" />
        }
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .rq-tabs { margin-top: 0; margin-bottom: var(--rq-space-4); }
    .scope { max-width: 75ch; margin: 0 0 var(--rq-space-4); color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    app-submit-error:has(*) { margin-bottom: var(--rq-space-4); }
  `]
})
export class ProjectDictionaryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly dictionaryService = inject(DictionaryService);
  private readonly permissionService = inject(PermissionService);
  private readonly projectService = inject(ProjectService);
  private readonly messageService = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly projectName = signal('');
  protected readonly projects = computed(() => [{ name: this.projectName() }]);
  readonly tab = signal<DictionaryTab>('words');
  /** Both keep their text, sort and page in the URL. The first one made gets the row to go back to, and only findings have links. */
  readonly ignoredList = listState('dictionary', { sort: 'wording', filters: ['type'] });
  readonly wordsList = listState('dictionary', { sort: 'lemma' });
  readonly words = new DictionaryList<DictionaryWordDto>();
  readonly ignored = new DictionaryList<IgnoredFindingDto>();

  readonly adding = signal(false);

  /**
   * Whether this project's permissions were asked for and answered; the service keeps the last project's until then.
   * The lists wait for it, since what a row offers is settled when it is drawn. Without an answer they are read-only.
   */
  protected readonly permitted = signal(false);
  private readonly permissionsFailed = signal(false);
  readonly canEdit = computed(() => this.permitted() && !this.permissionsFailed() && this.permissionService.canEdit('Project'));

  /** What each tab was last filtered and sorted by, so going to it brings that back. */
  private readonly tabParams = signal<Record<DictionaryTab, Params>>({ words: {}, ignored: { tab: 'ignored' } });
  readonly tabs = computed(() => [
    { key: 'words' as const, label: 'Accepted words', count: this.words.loaded() ? this.words.items().length : null,
      params: this.tabParams().words },
    { key: 'ignored' as const, label: 'Ignored findings', count: this.ignored.loaded() ? this.ignored.items().length : null,
      params: this.tabParams().ignored },
  ]);

  private readonly wordList = viewChild(DictionaryWordListComponent);
  private readonly findingList = viewChild(IgnoredFindingListComponent);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.projectName.set(params.get('name') ?? '');
      // The router gives the query parameters first, so this project's are kept.
      const query = this.route.snapshot.queryParams;
      this.tabParams.set({ words: {}, ignored: { tab: 'ignored' }, [tabOf(query)]: query });
      this.words.reset();
      this.ignored.reset();
      this.adding.set(false);
      void this.loadPermissions();
      void this.loadWords();
      void this.loadIgnored();
    });
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const [tab, left] = [tabOf(params), this.tab()];
      if (tab !== left) this[left].failure.set(null);
      this.tab.set(tab);
      this.tabParams.update(all => ({ ...all, [tab]: params }));
      // The focus a return brings is for the tab it returns to, not for one opened later.
      (tab === 'words' ? this.ignoredList : this.wordsList).takeFocus();
    });
  }

  private async loadPermissions(): Promise<void> {
    const project = this.projectName();
    this.permitted.set(false);
    let failed = false;
    try {
      await this.permissionService.loadForProject(project);
    } catch {
      failed = true;
    }
    if (project !== this.projectName()) return;
    this.permissionsFailed.set(failed);
    this.permitted.set(true);
  }

  loadWords(again = false): Promise<void> {
    return this.load(this.words, name => this.dictionaryService.listProjectWords(name), 'Failed to load the accepted words.', again);
  }

  loadIgnored(again = false): Promise<void> {
    return this.load(this.ignored, name => this.dictionaryService.listIgnoredFindings(name), 'Failed to load the ignored findings.', again);
  }

  /** Reads a tab's list. After a change it is read again without a sign of it, and what is shown stays if that fails. */
  private async load<T>(list: DictionaryList<T>, read: (project: string) => Promise<T[]>, failure: string, again: boolean): Promise<void> {
    const asked = ++list.latest;
    if (again) {
      list.loading.set(true);
      list.error.set(null);
    }
    try {
      const items = await read(this.projectName());
      if (asked !== list.latest) return;
      list.items.set(items);
      list.loaded.set(true);
      list.error.set(null);
    } catch {
      if (asked !== list.latest) return;
      if (!list.loaded()) list.error.set(failure);
    }
    list.loading.set(false);
  }

  async addWord(lemma: string): Promise<void> {
    const project = this.projectName();
    this.adding.set(true);
    this.words.failure.set(null);
    const result = await this.dictionaryService.addProjectWord(project, lemma);
    if (project !== this.projectName()) return;
    this.adding.set(false);
    if (result.success) {
      this.wordList()?.clearAdd();
      // The server takes a word that is there already, and gives that one back.
      const known = this.words.items().some(w => w.id === result.entity?.id);
      this.messageService.add(known ? { severity: 'info', summary: `"${lemma}" is already accepted`, life: 3000 }
        : { severity: 'success', summary: `Added "${lemma}"`, life: 3000 });
      this.projectService.notifyTreeChanged();
      await this.loadWords();
    } else {
      // On the field, or above the list when the tab, and the field with it, was left.
      const field = this.wordList();
      const unresolved = field ? field.showAddErrors(result.violations) : (result.violations ?? []).map(v => v.message);
      const message = unresolved.join(' ') || (result.violations?.length ? null : result.error);
      this.words.failure.set(message ?? null);
    }
  }

  async removeWord(word: DictionaryWordDto): Promise<void> {
    const project = this.projectName();
    if (this.words.removing() !== null) return;
    this.words.removing.set(word.id);
    this.words.failure.set(null);
    const result = await this.dictionaryService.removeProjectWord(project, word.id);
    if (project !== this.projectName()) return;
    if (result.success) {
      this.messageService.add({ severity: 'success', summary: `Removed "${word.lemma}"`, life: 3000 });
      this.projectService.notifyTreeChanged();
    } else {
      this.words.failure.set(result.error ?? 'Failed to remove the word.');
    }
    // After a failure too: someone else may have removed it.
    await this.loadWords();
    if (project === this.projectName()) this.removed(this.words, result.success, () => this.wordList()?.focusFilter());
  }

  /** The whole list is read again: stopping a glossary term's ignore clears it on every item it was on. */
  async stopIgnoring(finding: IgnoredFindingDto): Promise<void> {
    const project = this.projectName();
    if (this.ignored.removing() !== null) return;
    this.ignored.removing.set(finding.id);
    this.ignored.failure.set(null);
    const result = await this.dictionaryService.removeIgnoredFinding(project, finding.id);
    if (project !== this.projectName()) return;
    if (result.success) {
      this.messageService.add({ severity: 'success',
        summary: finding.subject ? `No longer ignoring "${finding.subject}"` : 'No longer ignoring the finding', life: 3000 });
    } else {
      this.ignored.failure.set(result.error ?? 'Failed to stop ignoring the finding.');
    }
    await this.loadIgnored();
    if (project === this.projectName()) this.removed(this.ignored, result.success, () => this.findingList()?.focusFilter());
  }

  /** The row that had the focus is gone, when the change went through; focus put elsewhere meanwhile stays. */
  private removed(list: DictionaryList<unknown>, gone: boolean, focus: () => void): void {
    list.removing.set(null);
    if (!gone || this.destroyRef.destroyed) return;
    afterNextRender(() => afterConfirmation(() => {
      if (!document.activeElement || document.activeElement === document.body) focus();
    }), { injector: this.injector });
  }
}

/** The tab the query parameters name. */
function tabOf(params: Params): DictionaryTab {
  return params['tab'] === 'ignored' ? 'ignored' : 'words';
}
