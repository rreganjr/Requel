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
import { Injectable, computed, inject, signal } from '@angular/core';
import { isNetworkError, isStaleVersion, refusalMessage } from '../../../core/command.service';
import { DomainService } from '../../../core/domain.service';
import { isNotFound } from '../../../core/http-errors';
import { CommandResult } from '../../../models/command';
import { AnswerDecision, DOMAIN_DRAFT_OUTDATED, DomainContent, DomainDraftDto, DraftQuestion, placedQuestions, withQuestion }
  from '../../../models/domain-draft';

/**
 * #646: the draft being edited, shared by the editor's pages, so what one changes is there on the next
 * and is saved together. `content` is the user's copy; `draft` is what the server has.
 */
@Injectable()
export class DomainDraftStore {
  private readonly service = inject(DomainService);

  readonly draft = signal<DomainDraftDto | null>(null);
  readonly content = signal<DomainContent | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly missing = signal(false);
  /** What is being sent: the button that sent it shows it. */
  readonly working = signal<'save' | 'publish' | 'discard' | 'rebase' | null>(null);
  readonly error = signal<string | null>(null);
  /** Someone else saved, published or discarded the draft since it was read, so a save was refused. */
  readonly stale = signal(false);

  private readonly saved = computed(() => JSON.stringify(this.draft()?.content ?? null));
  readonly dirty = computed(() => this.content() !== this.draft()?.content && JSON.stringify(this.content()) !== this.saved());
  /** Another version was loaded since the draft started. */
  readonly outdated = computed(() => {
    const draft = this.draft();
    return draft !== null && draft.revision !== null && draft.baseVersion !== draft.loadedVersion;
  });
  /** What keeps the saved draft from being published. Nothing until it is saved: the editor isn't done. */
  readonly problems = computed(() => this.draft()?.problems ?? []);

  /** Only the answer to the last read counts. */
  private latest = 0;

  async load(key: string): Promise<void> {
    const read = ++this.latest;
    this.loadError.set(null);
    this.missing.set(false);
    this.error.set(null);
    this.stale.set(false);
    if (this.draft()?.key !== key) this.show(null);
    try {
      const draft = await this.service.draft(key);
      if (read === this.latest) this.show(draft);
    } catch (e) {
      if (read !== this.latest) return;
      this.show(null);
      this.missing.set(isNotFound(e));
      this.loadError.set(isNotFound(e) ? `No domain has the key "${key}".` : 'Failed to load the draft.');
    }
  }

  change(change: (content: DomainContent) => DomainContent): void {
    this.content.update(content => content && change(content));
  }

  question(id: string): DraftQuestion | null {
    return placedQuestions(this.content()?.questions ?? []).find(p => p.question.id === id)?.question ?? null;
  }

  /** Takes out a question that was added and never written, so changing your mind leaves nothing behind. */
  dropIfUnwritten(id: string): void {
    const question = this.question(id);
    const inFile = placedQuestions(this.draft()?.content.questions ?? []).some(p => p.question.id === id);
    if (question && !inFile && !question.text?.trim() && question.options.every(o => o.adds.length === 0 && o.questions.length === 0)) {
      this.change(content => withQuestion(content, id, () => null));
    }
  }

  /** Saves the draft if it has changes. False when it wasn't saved; `error` or `stale` says why. */
  async save(): Promise<boolean> {
    const draft = this.draft();
    const content = this.content();
    if (!draft || !content || this.working()) return false;
    if (!this.dirty() && draft.revision !== null) return true;
    return this.send('save', () => this.service.saveDraft(draft.key, draft.revision, draft.baseVersion, content), 'The draft wasn\'t saved.',
      result => {
        // what was typed while it was being sent isn't saved yet
        const typed = this.content() !== content ? this.content() : null;
        this.show(result.entity!);
        if (typed) this.content.set(typed);
      });
  }

  /** Saves this copy over the one someone else saved. */
  async saveOver(): Promise<boolean> {
    const mine = this.content();
    const key = this.draft()?.key;
    if (!mine || !key) return false;
    await this.load(key);
    if (!this.draft()) return false;
    this.content.set(mine);
    return this.save();
  }

  async discard(): Promise<boolean> {
    const draft = this.draft();
    if (!draft || draft.revision === null) return false;
    const revision = draft.revision;
    return this.send('discard', () => this.service.discardDraft(draft.key, revision), 'The draft wasn\'t discarded.',
      () => this.show(null));
  }

  /** Keeps the draft, to replace the version that was loaded since. */
  async rebase(): Promise<boolean> {
    const draft = this.draft();
    if (!draft || draft.revision === null) return false;
    const revision = draft.revision;
    const mine = this.dirty() ? this.content() : null;
    return this.send('rebase', () => this.service.rebaseDraft(draft.key, revision, draft.loadedVersion), 'Nothing was changed.',
      result => {
        this.show(result.entity!);
        if (mine) this.content.set(mine);
      });
  }

  /** The version it was published as, or null. */
  async publish(decisions: Record<string, AnswerDecision>): Promise<number | null> {
    const draft = this.draft();
    if (!draft || draft.revision === null) return null;
    const revision = draft.revision;
    let version: number | null = null;
    await this.send('publish', () => this.service.publishDraft(draft.key, revision, decisions), 'The draft wasn\'t published.',
      result => {
        version = result.entity!.version;
        this.show(null);
      });
    return version;
  }

  private show(draft: DomainDraftDto | null): void {
    this.draft.set(draft);
    this.content.set(draft?.content ?? null);
  }

  private async send<T>(what: 'save' | 'publish' | 'discard' | 'rebase', command: () => Promise<CommandResult<T>>, failed: string,
                        done: (result: CommandResult<T>) => void): Promise<boolean> {
    this.working.set(what);
    this.error.set(null);
    this.stale.set(false);
    try {
      const result = await command();
      if (result.success) {
        done(result);
        return true;
      }
      if (isStaleVersion(result)) {
        this.stale.set(true);
      } else if (result.code === DOMAIN_DRAFT_OUTDATED) {
        await this.markOutdated();
      } else {
        this.error.set(isNetworkError(result) ? `Requel didn't get an answer. ${failed.replace(/\.$/, '')}, as far as we know. Try again.`
          : refusalMessage(result, failed));
      }
      return false;
    } finally {
      this.working.set(null);
    }
  }

  /** Reads which version the server has now, and keeps what the user wrote. */
  private async markOutdated(): Promise<void> {
    const draft = this.draft()!;
    try {
      const now = await this.service.draft(draft.key);
      if (draft.revision === null) {
        this.error.set(`Version ${now.loadedVersion} of ${now.name} was loaded while you were editing version ${draft.baseVersion}, so `
          + 'this wasn\'t saved. Copy what you need, then reload the page to edit the new version.');
      } else {
        this.draft.set({ ...draft, loadedVersion: now.loadedVersion, nextVersion: now.nextVersion, name: now.name });
      }
    } catch {
      this.error.set('Another version of this domain was loaded since you started. Reload the page to see it.');
    }
  }
}
