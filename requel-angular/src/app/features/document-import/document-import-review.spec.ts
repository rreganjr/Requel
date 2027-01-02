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
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { DocumentImportReviewComponent } from './document-import-review';
import { ReviewEditDialogComponent } from './review-edit-dialog';
import { ReviewInspectorComponent } from './review-inspector';
import { By } from '@angular/platform-browser';
import { DocumentImportService } from '../../core/document-import.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import { ImportCandidateDto, ImportSessionDto } from '../../models/document-import';
import { StreamEventEnvelope } from '../../models/stream';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';

/** What CommandService returns when the request never reached the server; it doesn't throw. */
const NO_ANSWER = { success: false, entity: null, violations: null, status: 0,
  error: 'Http failure response for /api/commands/DecideImportCandidates: 0 Unknown Error' };

function candidate(id: number, entityType: string, name: string, extra: Partial<ImportCandidateDto> = {}): ImportCandidateDto {
  return { id, ordinal: id, entityType, name, payload: { name, text: `${name} text` }, editedPayload: null,
    fragment: `${entityType}:${name.toLowerCase()}`, sourceExcerpt: `${name} excerpt`, excerptFound: true,
    matchedEntityId: null, matchedEntityName: null, matchedEntityText: null, decision: 'PENDING',
    applyStatus: null, applyMessage: null, appliedEntityId: null, ...extra };
}

function session(extra: Partial<ImportSessionDto> = {}): ImportSessionDto {
  const candidates = [
    candidate(1, 'Goal', 'Loans end on time', { matchedEntityId: 40, matchedEntityName: 'Loans end on time',
      matchedEntityText: 'Loans end on time wording' }),
    candidate(2, 'Actor', 'Member'),
    candidate(3, 'UseCase', 'Borrow a tool', { excerptFound: false, payload: { name: 'Borrow a tool',
      text: 'A member borrows', primaryActor: 'Member',
      steps: [{ name: 'picks a tool', actorRole: 'PRIMARY_ACTOR' }, { name: 'records the loan', actorRole: 'SYSTEM' }] } }),
  ];
  return { id: 7, projectName: 'proj1', sourceTitle: 'Tool library', fileName: 'library.md', mediaType: 'text/markdown',
    status: 'READY', errorSummary: null, createdBy: 'ron', dateCreated: '2026-12-04T10:00:00Z',
    dateUpdated: '2026-12-04T10:00:00Z', candidateCount: 3, accepted: 0, rejected: 0, pending: 3,
    warnings: ['The fees section is vague.'], candidates, ...extra };
}

/** The standard session with some of its candidates changed. */
const changed = (changes: Record<number, Partial<ImportCandidateDto>>, extra: Partial<ImportSessionDto> = {}) =>
  session({ candidates: session().candidates.map(c => ({ ...c, ...changes[c.id] })), ...extra });

const applied = (extra = {}) => ({ success: true, entity: { sessionId: 7, sessionKept: false, created: 2, updated: 1,
  unchanged: 0, conflicts: 0, ambiguous: 0, refused: 0, failed: 0, candidates: [], remaining: 0, ...extra } });

const flush = () => new Promise(r => setTimeout(r, 0));

type Fixture = ComponentFixture<DocumentImportReviewComponent>;

describe('DocumentImportReviewComponent (#503, #619)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let events: Subject<StreamEventEnvelope>;
  let stream: Record<string, unknown>;
  let current: ImportSessionDto;
  const canEdit = signal(true);

  async function settle(fixture: Fixture) {
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  async function open(s?: ImportSessionDto): Promise<Fixture> {
    if (s) current = s;
    const fixture = TestBed.createComponent(DocumentImportReviewComponent);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  const all = (fixture: Fixture, testid: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
  const one = (fixture: Fixture, testid: string) => {
    const found = all(fixture, testid);
    expect(found, testid).toHaveLength(1);
    return found[0];
  };
  const text = (fixture: Fixture, testid: string) => one(fixture, testid).textContent!.replace(/\s+/g, ' ').trim();
  const row = (fixture: Fixture, name: string) =>
    all(fixture, 'import-candidate').find(r => r.dataset['candidate'] === name)!;
  const rows = (fixture: Fixture) => all(fixture, 'import-candidate').map(r => r.dataset['candidate']);
  const applyButton = (fixture: Fixture) => one(fixture, 'import-apply').querySelector('button')!;

  function find(fixture: Fixture, typed: string) {
    const box = one(fixture, 'import-find') as HTMLInputElement;
    box.value = typed;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function choose(fixture: Fixture, name: string) {
    row(fixture, name).click();
    await settle(fixture);
  }

  async function click(fixture: Fixture, testid: string) {
    const target = one(fixture, testid);
    (target.querySelector('button') ?? target).click();
    await settle(fixture);
  }

  beforeEach(() => {
    canEdit.set(true);
    current = session();
    events = new Subject<StreamEventEnvelope>();
    stream = { events$: events.asObservable(), addSubscription: vi.fn().mockResolvedValue(true),
      removeSubscription: vi.fn().mockResolvedValue(true) };
    service = {
      get: vi.fn().mockImplementation(async () => current),
      decide: vi.fn().mockImplementation(async (_p: string, _s: number, ids: number[], decision: string, edited?: unknown) => {
        current = { ...current, candidates: current.candidates.map(c => ids.includes(c.id)
          ? { ...c, decision, editedPayload: edited ?? c.editedPayload } as ImportCandidateDto : c) };
        return { success: true, entity: current };
      }),
      apply: vi.fn().mockResolvedValue(applied()),
      discard: vi.fn().mockResolvedValue({ success: true, entity: null }),
    };
    TestBed.configureTestingModule({
      imports: [DocumentImportReviewComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ name: 'proj1', id: '7' }) } } },
        { provide: DocumentImportService, useValue: service },
        { provide: EventStreamService, useValue: stream },
        { provide: PermissionService, useValue: { canEdit: () => canEdit(),
          loadForProject: vi.fn().mockResolvedValue(undefined) } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  describe('the list', () => {
    it('groups the candidates by type, in the order they apply, and selects the first one to review', async () => {
      const fixture = await open();
      expect(service['get']).toHaveBeenCalledWith('proj1', 7);
      const groups = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="import-group-"]'))
        .map(g => g.getAttribute('data-testid'));
      expect(groups).toEqual(['import-group-Actor', 'import-group-Goal', 'import-group-UseCase']);
      expect(text(fixture, 'import-origin')).toBe('Tool library · Document import');
      expect(text(fixture, 'import-summary')).toBe('3 to review · 3 total');
      expect(text(fixture, 'import-warning')).toContain('fees section');
      expect(row(fixture, 'Member').getAttribute('aria-current')).toBe('true');
      expect(row(fixture, 'Loans end on time').getAttribute('aria-current')).toBeNull();
      expect(row(fixture, 'Loans end on time').textContent).toContain('Goal · Updates existing');
      expect(row(fixture, 'Borrow a tool').textContent).toContain('Use case · New');
      expect(one(fixture, 'import-inspector').textContent).toContain('Member text');
      expect(stream['addSubscription']).toHaveBeenCalledWith('ImportSession', 7);
    });

    it('shows a filter only when something passes it, and filters by it', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' }, 3: { decision: 'REJECTED' } }));
      const shown = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="import-filter-"]'))
        .map(f => f.textContent!.trim());
      expect(shown).toEqual(['All 3', 'To review 1', 'Updates 1']);
      await click(fixture, 'import-filter-review');
      expect(one(fixture, 'import-filter-review').getAttribute('aria-pressed')).toBe('true');
      expect(rows(fixture)).toEqual(['Loans end on time']);
    });

    it('stays on a filter whose last candidate was just decided, and offers all of them', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' }, 3: { decision: 'REJECTED' } }));
      await choose(fixture, 'Loans end on time');
      await click(fixture, 'import-filter-review');
      await click(fixture, 'import-candidate-accept');
      expect(text(fixture, 'import-filter-review')).toBe('To review 0');
      expect(rows(fixture)).toEqual([]);
      expect(one(fixture, 'import-inspector').textContent).toContain('Loans end on time');
      one(fixture, 'import-no-match').querySelector('button')!.click();
      await settle(fixture);
      expect(rows(fixture)).toHaveLength(3);
      expect(row(fixture, 'Loans end on time').getAttribute('aria-current')).toBe('true');
      expect(document.activeElement?.textContent).toBe('Candidates');
    });

    it('finds a candidate by its name or text, edited or not', async () => {
      const fixture = await open(changed({ 2: { editedPayload: { name: 'Borrower', text: 'Someone with a card' } } }));
      for (const [typed, found] of [['TOOL', ['Borrow a tool']], ['card', ['Member']], ['member', ['Member', 'Borrow a tool']]] as const) {
        find(fixture, typed);
        expect(rows(fixture)).toEqual(found);
      }
      expect(row(fixture, 'Member').textContent).toContain('Borrower');
    });

    it('#703: selects the first one listed when the search or a filter hides the selected one', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      const name = () => one(fixture, 'import-inspector').querySelector('h2')!.textContent;
      await choose(fixture, 'Loans end on time');
      find(fixture, 'loans');
      expect(name()).toBe('Loans end on time'); // still listed
      find(fixture, 'member');
      expect(rows(fixture)).toEqual(['Member', 'Borrow a tool']);
      expect(name()).toBe('Member');
      expect(row(fixture, 'Member').getAttribute('aria-current')).toBe('true');

      // The filter hides the one the search had selected.
      await click(fixture, 'import-filter-review');
      expect(rows(fixture)).toEqual(['Borrow a tool']);
      expect(name()).toBe('Borrow a tool');

      // What is included is the one the list shows.
      await click(fixture, 'import-candidate-accept');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [3], 'ACCEPTED', undefined);
    });

    it('#703: selects nothing while nothing is listed, not even after a reload, and one again afterwards', async () => {
      const fixture = await open();
      find(fixture, 'nothing has this text');
      expect(all(fixture, 'import-no-match')).toHaveLength(1);
      expect(all(fixture, 'import-inspector')).toHaveLength(0);
      events.next({ targetType: 'ImportSession', targetId: 7 } as StreamEventEnvelope);
      await settle(fixture);
      expect(service['get']).toHaveBeenCalledTimes(2);
      expect(all(fixture, 'import-inspector')).toHaveLength(0);
      find(fixture, '');
      expect(one(fixture, 'import-inspector').querySelector('h2')!.textContent).toBe(rows(fixture)[0]);
    });

    it("includes or excludes a type's shown candidates, leaving applied and already decided ones out", async () => {
      const fixture = await open(session({ candidates: [
        candidate(1, 'Goal', 'One', { decision: 'APPLIED', applyStatus: 'CREATED' }),
        candidate(2, 'Goal', 'Two', { decision: 'ACCEPTED' }), candidate(3, 'Goal', 'Three'), candidate(4, 'Goal', 'Four'),
        candidate(5, 'Actor', 'Five')] }));
      await click(fixture, 'import-accept-all-Goal');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [3, 4], 'ACCEPTED', undefined);

      find(fixture, 'four');
      await click(fixture, 'import-reject-all-Goal');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [4], 'REJECTED', undefined);
    });

    it('offers no group buttons when the whole group is applied', async () => {
      const fixture = await open(changed({ 2: { decision: 'APPLIED', applyStatus: 'CREATED' } }));
      expect(all(fixture, 'import-accept-all-Actor')).toHaveLength(0);
      expect(all(fixture, 'import-accept-all-Goal')).toHaveLength(1);
      expect(row(fixture, 'Member').textContent).toContain('Applied');
    });
  });

  describe('the selected candidate', () => {
    it('compares an update with the current text and marks the changed words', async () => {
      const fixture = await open();
      await choose(fixture, 'Loans end on time');
      expect(text(fixture, 'import-candidate-update')).toBe('Updates existing');
      const compare = one(fixture, 'import-candidate-compare');
      expect(compare.textContent).toContain('Current');
      expect(compare.querySelector('del')!.textContent).toBe('wording');
      expect(compare.querySelector('ins')!.textContent).toBe('text');
      expect(compare.querySelectorAll('.side')[0].querySelector('p')!.textContent).toBe('Loans end on time wording');
      expect(compare.querySelector('.side-name')).toBeNull();
      expect(text(fixture, 'import-candidate-excerpt')).toBe('From library.md“Loans end on time excerpt”');
    });

    it('shows both names when an update renames the item', async () => {
      const fixture = await open(changed({ 1: { matchedEntityName: 'LOANS end on time' } }));
      await choose(fixture, 'Loans end on time');
      const names = Array.from(one(fixture, 'import-candidate-compare').querySelectorAll('.side-name')).map(n => n.textContent);
      expect(names).toEqual(['LOANS end on time', 'Loans end on time']);
    });

    it('shows a use case with its steps and flags an excerpt not in the document', async () => {
      const fixture = await open();
      await choose(fixture, 'Borrow a tool');
      const steps = text(fixture, 'import-candidate-steps');
      expect(steps).toContain('Member picks a tool');
      expect(steps).toContain('The system records the loan');
      expect(text(fixture, 'import-candidate-unfound')).toContain('Not found in the document');
    });

    describe('#718 a use case the project has already', () => {
      const KEPT = 'This use case keeps its current steps, because one that would go has a note or an issue.';
      const matched: Partial<ImportCandidateDto> = { matchedEntityId: 50, matchedEntityName: 'Borrow a tool',
        matchedEntityText: 'Someone borrows', matchedPayload: { primaryActor: 'Librarian',
          steps: [{ name: 'checks the card', actorRole: 'PRIMARY_ACTOR' }, { name: 'The member signs' }] },
        stepsNote: 'The proposed steps replace the current ones.' };
      const keeps = { ...matched, stepsKept: true, stepsNote: KEPT };

      it('shows the current steps beside the proposed ones, and that these replace them', async () => {
        const fixture = await open(changed({ 3: matched }));
        await choose(fixture, 'Borrow a tool');
        expect(text(fixture, 'import-candidate-current-steps')).toBe('Librarian checks the cardThe member signs');
        expect(text(fixture, 'import-candidate-steps')).toContain('Member picks a tool');
        expect(text(fixture, 'import-candidate-steps-note')).toBe('The proposed steps replace the current ones.');
        expect(text(fixture, 'import-candidate-actor')).toBe('Primary actor: Member, instead of Librarian');
        await expectNoAxeViolations(fixture.nativeElement, ['p-confirmdialog']);
      });

      it('says that it keeps its own steps, and offers none to edit', async () => {
        const fixture = await open(changed({ 3: keeps }));
        await choose(fixture, 'Borrow a tool');
        expect(text(fixture, 'import-candidate-current-steps')).toContain('The member signs');
        expect(text(fixture, 'import-candidate-steps-note')).toBe(KEPT);
        await expectNoAxeViolations(fixture.nativeElement, ['p-confirmdialog']);

        await click(fixture, 'import-candidate-edit');
        expect(document.querySelector('[data-testid="import-edit-steps-kept"]')).not.toBeNull();
        expect(document.querySelector('[data-testid="import-edit-steps"]')).toBeNull();
        const dialog = getOpenDialog();
        expect(dialog?.textContent).toContain('This use case keeps its current steps');
        await expectNoAxeViolations(dialog!);
        (fixture.debugElement.query(By.directive(ReviewEditDialogComponent)).componentInstance as ReviewEditDialogComponent)
          .submit();
        await settle(fixture);
        expect(service['decide']).toHaveBeenCalledWith('proj1', 7, [3], 'ACCEPTED',
          expect.objectContaining({ steps: session().candidates[2].payload.steps }));
      });

      it('still says so when nothing else differs', async () => {
        const fixture = await open(changed({ 3: { ...keeps, unchanged: true } }));
        await choose(fixture, 'Borrow a tool');
        expect(text(fixture, 'import-candidate-unchanged')).toBe('Unchanged');
        expect(text(fixture, 'import-candidate-steps-note')).toBe(KEPT);
      });

      it('compares no steps when it has none, or the candidate has none, or it is applied', async () => {
        const noSteps = { ...matched, matchedPayload: { primaryActor: 'member', steps: [] } };
        const without = { ...matched, payload: { name: 'Borrow a tool', text: 'A member borrows' } };
        const applied: Partial<ImportCandidateDto> = { ...matched, decision: 'APPLIED', applyStatus: 'UPDATED' };
        for (const [change, proposed] of [[noSteps, 1], [without, 0], [applied, 1]] as const) {
          const fixture = await open(changed({ 3: change }));
          await choose(fixture, 'Borrow a tool');
          expect(all(fixture, 'import-candidate-steps')).toHaveLength(proposed);
          expect(all(fixture, 'import-candidate-current-steps')).toHaveLength(0);
          expect(all(fixture, 'import-candidate-steps-note')).toHaveLength(0);
          expect(all(fixture, 'import-candidate-actor').map(a => a.textContent!.trim()))
            .toEqual(proposed ? ['Primary actor: Member'] : []);
          fixture.destroy();
        }
      });
    });

    it("#718: says which story type an update takes away", async () => {
      const story = candidate(4, 'Story', 'A late return', { payload: { name: 'A late return', text: 'Late',
        storyType: 'Success' }, matchedEntityId: 60, matchedEntityName: 'A late return', matchedEntityText: 'Late again',
        matchedPayload: { storyType: 'Failure' } });
      const fixture = await open(session({ candidates: [story] }));
      expect(text(fixture, 'import-candidate-story-type')).toBe('Success story, instead of Failure');
    });

    it('saves Include, Exclude and Decide later, and keeps the selection', async () => {
      const fixture = await open();
      await choose(fixture, 'Loans end on time');
      expect(all(fixture, 'import-candidate-reset')).toHaveLength(0);
      await click(fixture, 'import-candidate-accept');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [1], 'ACCEPTED', undefined);
      expect(one(fixture, 'import-candidate-accept').getAttribute('aria-pressed')).toBe('true');
      expect(row(fixture, 'Loans end on time').textContent).toContain('Included');
      expect(row(fixture, 'Loans end on time').getAttribute('aria-current')).toBe('true');

      await click(fixture, 'import-candidate-accept'); // already included: nothing to save
      expect(service['decide']).toHaveBeenCalledTimes(1);

      await click(fixture, 'import-candidate-reject');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [1], 'REJECTED', undefined);
      expect(one(fixture, 'import-candidate-reject').getAttribute('aria-pressed')).toBe('true');
      await click(fixture, 'import-candidate-reset');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [1], 'PENDING', undefined);
      expect(document.activeElement).toBe(one(fixture, 'import-candidate-accept'));
    });

    it('offers nothing on an applied candidate', async () => {
      const fixture = await open(changed({ 2: { decision: 'APPLIED', applyStatus: 'CREATED', appliedEntityId: 9,
        applyMessage: 'Not in the project, so not linked: goal X.' } }));
      await choose(fixture, 'Member');
      expect(text(fixture, 'import-candidate-outcome')).toBe('Applied');
      expect(text(fixture, 'import-candidate-message')).toContain('goal X');
      expect(all(fixture, 'import-candidate-accept')).toHaveLength(0);
    });

    it('says why one was not applied, still comparing it, and lets it be decided again', async () => {
      const fixture = await open(changed({ 1: { decision: 'ACCEPTED', applyStatus: 'CONFLICT', matchedEntityId: null,
        appliedEntityId: 40, applyMessage: 'Changed since the last import of this document; see issue 5.' } }, { status: 'APPLIED' }));
      expect(row(fixture, 'Loans end on time').textContent).toContain('Conflict');
      await click(fixture, 'import-filter-resolve');
      await choose(fixture, 'Loans end on time');
      expect(text(fixture, 'import-candidate-message')).toContain('see issue 5');
      expect(all(fixture, 'import-candidate-compare')).toHaveLength(1);
      expect(all(fixture, 'import-candidate-reject')).toHaveLength(1);
    });

    it('takes the place of the list on a narrow window, with the focus on it, and gives it back', async () => {
      // jsdom has no layout: an offsetParent stands for the Back button being shown
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
      const fixture = await open();
      const review = (fixture.nativeElement as HTMLElement).querySelector('.review')!;
      expect(review.classList).not.toContain('detail-open');
      await choose(fixture, 'Borrow a tool');
      expect(review.classList).toContain('detail-open');
      expect(document.activeElement?.id).toBe('import-inspector-name');
      await click(fixture, 'import-back-to-list');
      expect(review.classList).not.toContain('detail-open');
      expect(document.activeElement).toBe(row(fixture, 'Borrow a tool'));
    });

    it("#703: starts another candidate's text at its top, and leaves it where it is after a decision", async () => {
      const fixture = await open();
      const body = () => one(fixture, 'import-inspector').querySelector<HTMLElement>('.body')!;
      await choose(fixture, 'Borrow a tool');
      body().scrollTop = 40;
      await click(fixture, 'import-candidate-accept');
      expect(body().scrollTop).toBe(40);
      await choose(fixture, 'Member');
      expect(body().scrollTop).toBe(0);
    });

    it('leaves the focus on the row when both panes show', async () => {
      const fixture = await open();
      row(fixture, 'Borrow a tool').focus();
      await choose(fixture, 'Borrow a tool');
      expect(document.activeElement).toBe(row(fixture, 'Borrow a tool'));
    });
  });

  describe('saving', () => {
    it('says decisions are saved only once the server has answered', async () => {
      const fixture = await open();
      expect(text(fixture, 'import-saved')).toBe('');
      let answer!: (v: unknown) => void;
      service['decide'].mockReturnValueOnce(new Promise(r => { answer = r; }));
      await click(fixture, 'import-candidate-accept');
      expect(text(fixture, 'import-saved')).toBe('Saving…');
      expect(row(fixture, 'Member').textContent).toContain('To review');
      expect(applyButton(fixture).disabled).toBe(true);
      answer({ success: true, entity: changed({ 2: { decision: 'ACCEPTED' } }) });
      await settle(fixture);
      expect(text(fixture, 'import-saved')).toBe('Decisions saved');
      expect(row(fixture, 'Member').textContent).toContain('Included');
    });

    it('keeps a decision that was not saved on the page until it is saved again', async () => {
      const fixture = await open(changed({ 3: { decision: 'REJECTED' } }));
      service['decide'].mockResolvedValueOnce({ success: false, entity: null, error: 'Requires Edit on the project.' });
      await click(fixture, 'import-candidate-accept');
      expect(text(fixture, 'import-save-error')).toContain("“Member” wasn't saved: Requires Edit on the project.");
      expect(text(fixture, 'import-saved')).toBe('');
      expect(row(fixture, 'Member').textContent).toContain('To review');

      // another candidate's save doesn't hide it
      await choose(fixture, 'Loans end on time');
      await click(fixture, 'import-candidate-accept');
      expect(all(fixture, 'import-save-error')).toHaveLength(1);

      await click(fixture, 'import-save-error-retry');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [2], 'ACCEPTED', undefined);
      expect(all(fixture, 'import-save-error')).toHaveLength(0);
      expect(text(fixture, 'import-saved')).toBe('Decisions saved');
    });

    it('reports a save that never reached the server', async () => {
      const fixture = await open();
      service['decide'].mockResolvedValueOnce(NO_ANSWER);
      await click(fixture, 'import-accept-all-Goal');
      expect(text(fixture, 'import-save-error')).toContain('could not be reached');
      expect(text(fixture, 'import-save-error')).not.toContain('Http failure');
    });

    it('keeps each failed decision, and does not replay one the user has since changed', async () => {
      const fixture = await open();
      const comp = fixture.componentInstance;
      service['decide'].mockResolvedValueOnce(NO_ANSWER).mockResolvedValueOnce(NO_ANSWER);
      await comp.decide(current.candidates[0], 'ACCEPTED');
      await comp.decide(current.candidates[1], 'ACCEPTED');
      await settle(fixture);
      expect(text(fixture, 'import-save-error')).toContain('2 candidates');
      await comp.decide(current.candidates[0], 'REJECTED');
      await settle(fixture);
      expect(text(fixture, 'import-save-error')).toContain('“Member”');
      await click(fixture, 'import-save-error-retry');
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [2], 'ACCEPTED', undefined);
      expect(current.candidates[0].decision).toBe('REJECTED');
    });

    it('a change of mind while the first decision is on its way is not dropped', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      const comp = fixture.componentInstance;
      const member = comp.session()!.candidates.find(c => c.id === 2)!;
      const excluding = comp.decide(member, 'REJECTED');
      const including = comp.decide(member, 'ACCEPTED');
      await Promise.all([excluding, including]);
      await settle(fixture);
      expect(service['decide'].mock.calls.map(call => call[3])).toEqual(['REJECTED', 'ACCEPTED']);
      expect(row(fixture, 'Member').textContent).toContain('Included');
    });

    it('sends decisions one after another, so the last answer has them all', async () => {
      const fixture = await open();
      const comp = fixture.componentInstance;
      const answers: (() => void)[] = [];
      const save = service['decide'].getMockImplementation() as (...args: unknown[]) => unknown;
      service['decide'].mockImplementation((...args: unknown[]) => new Promise(r => { answers.push(() => r(save(...args))); }));
      void comp.decide(current.candidates[0], 'ACCEPTED');
      void comp.decide(current.candidates[1], 'ACCEPTED');
      await flush();
      expect(answers).toHaveLength(1);
      answers[0]();
      await flush();
      answers[1]();
      await settle(fixture);
      expect(comp.toApply().map(c => c.id)).toEqual([1, 2]);
    });

    it("drops a read begun before a decision was saved: it would put the old one back", async () => {
      const fixture = await open();
      let answer!: (v: unknown) => void;
      service['get'].mockReturnValueOnce(new Promise(r => { answer = r; }));
      const reading = fixture.componentInstance.load(false);
      await click(fixture, 'import-candidate-accept');
      answer(session());
      await reading;
      await settle(fixture);
      expect(row(fixture, 'Member').textContent).toContain('Included');
    });
  });

  describe('applying', () => {
    it('previews what is included, keeps the rest for later, and reports what the server did', async () => {
      const fixture = await open(changed({ 1: { decision: 'ACCEPTED' }, 2: { decision: 'ACCEPTED' } }));
      expect(text(fixture, 'import-apply-preview')).toBe('1 new item · 1 update included');
      expect(text(fixture, 'import-apply-hint')).toBe('Only included changes are applied. You can return to review the rest.');
      expect(applyButton(fixture).textContent).toContain('Apply 2 changes');

      const done = changed({ 1: { decision: 'ACCEPTED', applyStatus: 'CONFLICT', applyMessage: 'See issue 5.' },
        2: { decision: 'APPLIED', applyStatus: 'CREATED', appliedEntityId: 9 } });
      service['apply'].mockResolvedValue(applied({ sessionKept: true, created: 1, updated: 0, conflicts: 1, remaining: 2,
        candidates: done.candidates.slice(0, 2) }));
      current = done;
      await click(fixture, 'import-apply');
      expect(service['apply']).toHaveBeenCalledWith('proj1', 7, true);
      expect(text(fixture, 'import-result')).toContain('Changes applied');
      expect(text(fixture, 'import-result-counts')).toBe('1 added, 1 in conflict');
      expect(text(fixture, 'import-result')).toContain('Added: Member');
      expect(text(fixture, 'import-result-message')).toBe('Goal “Loans end on time”: Conflict. See issue 5.');
      expect(text(fixture, 'import-remaining')).toBe('2 candidates are left to review or resolve.');
      expect(document.activeElement?.id).toBe('import-result-title');
      expect(all(fixture, 'import-candidate')).toHaveLength(0);
      expect(all(fixture, 'import-done')).toHaveLength(1);

      await click(fixture, 'import-continue');
      expect(all(fixture, 'import-result')).toHaveLength(0);
      expect(row(fixture, 'Borrow a tool').getAttribute('aria-current')).toBe('true');
      expect(text(fixture, 'import-apply-preview')).toBe('1 to try again');
      expect(document.activeElement?.textContent).toBe('Candidates');
    });

    it('ends with the way back to the project when nothing is left', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      await click(fixture, 'import-apply');
      expect(text(fixture, 'import-result-counts')).toBe('2 added, 1 updated');
      expect(all(fixture, 'import-continue')).toHaveLength(0);
      expect(one(fixture, 'import-done').getAttribute('href')).toBe('/projects/proj1');
      expect(all(fixture, 'import-discard')).toHaveLength(0);
      expect(fixture.componentInstance.confirmLeave()).toBe(true);
    });

    it('says so when nothing went through', async () => {
      const refused = candidate(2, 'Actor', 'Member', { decision: 'ACCEPTED', applyStatus: 'REFUSED' });
      service['apply'].mockResolvedValue(applied({ created: 0, updated: 0, refused: 1, candidates: [refused] }));
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      await click(fixture, 'import-apply');
      expect(text(fixture, 'import-result')).toContain('Nothing was changed');
      expect(text(fixture, 'import-result-message')).toBe('Actor “Member”: Not allowed.');
    });

    it('stays on the review when the apply itself fails', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      service['apply'].mockResolvedValueOnce({ success: false, entity: null, error: 'Session is EXTRACTING' });
      await click(fixture, 'import-apply');
      expect(text(fixture, 'import-apply-error')).toContain('Session is EXTRACTING');
      service['apply'].mockResolvedValueOnce(NO_ANSWER);
      await click(fixture, 'import-apply');
      expect(text(fixture, 'import-apply-error')).toContain('Reload the page to see what was applied');
      expect(all(fixture, 'import-candidate')).toHaveLength(3);
    });

    it('takes no decision while an apply runs: it would not be in it', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      let release!: (v: unknown) => void;
      service['apply'].mockReturnValueOnce(new Promise(r => { release = r; }));
      await click(fixture, 'import-apply');
      expect(all(fixture, 'import-candidate-accept')).toHaveLength(0);
      expect(all(fixture, 'import-accept-all-Goal')).toHaveLength(0);
      release({ success: false, entity: null, error: 'Try again.' });
      await settle(fixture);
      expect(all(fixture, 'import-candidate-accept')).toHaveLength(1);
    });

    it('#609: leaves an unchanged candidate out of what it would apply', async () => {
      const fixture = await open(changed({ 1: { unchanged: true, decision: 'ACCEPTED' }, 2: { decision: 'ACCEPTED' } }));
      expect(row(fixture, 'Loans end on time').textContent).toContain('Goal · Unchanged');
      expect(text(fixture, 'import-summary')).toBe('1 to review · 3 total');
      expect(applyButton(fixture).textContent).toContain('Apply 1 change');
      expect(text(fixture, 'import-apply-preview')).toBe('1 new item included');
      expect(text(fixture, 'import-filter-unchanged')).toBe('Unchanged 1');
      await choose(fixture, 'Loans end on time');
      expect(all(fixture, 'import-candidate-unchanged')).toHaveLength(1);
      expect(all(fixture, 'import-candidate-update')).toHaveLength(0);
      expect(all(fixture, 'import-candidate-compare')).toHaveLength(0);
    });

    it('finishes an import with nothing left to do, and goes to the project', async () => {
      const fixture = await open(changed({ 1: { decision: 'REJECTED' }, 2: { decision: 'APPLIED', applyStatus: 'CREATED' },
        3: { decision: 'REJECTED' } }));
      expect(text(fixture, 'import-apply-preview')).toBe('Nothing left to apply');
      expect(text(fixture, 'import-apply-hint')).toContain('Finishing takes this import off the list');
      expect(all(fixture, 'import-apply')).toHaveLength(0);
      service['apply'].mockResolvedValueOnce(applied({ created: 0, updated: 0, candidates: [] }));
      await click(fixture, 'import-finish');
      expect(service['apply']).toHaveBeenCalledWith('proj1', 7, true);
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/projects', 'proj1']);
    });

    it('#609: asks before leaving with included candidates not applied', async () => {
      const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      expect(fixture.componentInstance.confirmLeave()).toBe(false);
      expect(confirmSpy.mock.calls[0][0]).toContain("1 included change isn't applied yet");
    });

    it('#609: leaves without asking when nothing included is waiting', async () => {
      const fixture = await open(changed({ 1: { unchanged: true, decision: 'ACCEPTED' },
        2: { decision: 'APPLIED', applyStatus: 'CREATED' }, 3: { decision: 'ACCEPTED', applyStatus: 'CONFLICT' } }));
      const confirmSpy = vi.spyOn(window, 'confirm');
      expect(fixture.componentInstance.confirmLeave()).toBe(true);
      expect(confirmSpy).not.toHaveBeenCalled();
    });
  });

  describe('editing', () => {
    const dialog = (fixture: Fixture) =>
      fixture.debugElement.query(By.directive(ReviewEditDialogComponent)).componentInstance as ReviewEditDialogComponent;

    it('saves an edit as included, with the steps one per line, and goes back to Edit', async () => {
      const fixture = await open();
      await choose(fixture, 'Borrow a tool');
      await click(fixture, 'import-candidate-edit');
      dialog(fixture).draft().steps = 'picks a tool\n\nchecks it out\n';
      dialog(fixture).submit();
      await settle(fixture);
      expect(service['decide']).toHaveBeenCalledWith('proj1', 7, [3], 'ACCEPTED', expect.objectContaining({
        name: 'Borrow a tool', steps: [{ name: 'picks a tool', actorRole: 'PRIMARY_ACTOR' },
          { name: 'checks it out', actorRole: null }] }));
      expect(fixture.componentInstance.editing()).toBeNull();
      expect(all(fixture, 'import-candidate-edited')).toHaveLength(1);
      expect(document.activeElement).toBe(one(fixture, 'import-candidate-edit'));
    });

    it('refuses an edit with no name, and keeps the dialog open when the server refuses it', async () => {
      const fixture = await open();
      await click(fixture, 'import-candidate-edit');
      dialog(fixture).draft().name = '  ';
      dialog(fixture).submit();
      expect(service['decide']).not.toHaveBeenCalled();
      expect(dialog(fixture).missing()).toContain('name');

      service['decide'].mockResolvedValueOnce({ success: false, entity: null, error: 'Too long' });
      dialog(fixture).draft().name = 'Borrower';
      dialog(fixture).submit();
      await settle(fixture);
      expect(fixture.componentInstance.editing()).not.toBeNull();
      expect(dialog(fixture).error()).toContain('Too long');
      expect(all(fixture, 'import-save-error')).toHaveLength(0);
    });

    it('keeps what is typed when the session is read again meanwhile', async () => {
      const fixture = await open();
      await click(fixture, 'import-candidate-edit');
      dialog(fixture).draft().name = 'Half typed';
      events.next({ eventType: 'Data', targetType: 'ImportSession', targetId: 7, payload: {} } as StreamEventEnvelope);
      await settle(fixture);
      expect(dialog(fixture).draft().name).toBe('Half typed');
    });
  });

  it('polls an extracting session until it is ready, and reloads on a stream update', async () => {
    vi.useFakeTimers();
    service['get'].mockResolvedValueOnce(session({ status: 'EXTRACTING', candidateCount: 0, candidates: [] }));
    const fixture = TestBed.createComponent(DocumentImportReviewComponent);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(all(fixture, 'import-extracting')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(3000);
    fixture.detectChanges();
    expect(service['get']).toHaveBeenCalledTimes(2);
    expect(all(fixture, 'import-candidate')).toHaveLength(3);
    expect(all(fixture, 'import-inspector')).toHaveLength(1);

    events.next({ eventType: 'Data', targetType: 'ImportSession', targetId: 7, payload: {} } as StreamEventEnvelope);
    await vi.advanceTimersByTimeAsync(0);
    expect(service['get']).toHaveBeenCalledTimes(3);
  });

  it('shows why an extraction failed, and that one found nothing', async () => {
    let fixture = await open(session({ status: 'FAILED', errorSummary: 'AI extraction failed: timeout',
      candidates: [], candidateCount: 0 }));
    expect(text(fixture, 'import-failed')).toContain('timeout');
    expect(all(fixture, 'import-apply')).toHaveLength(0);
    expect(all(fixture, 'import-discard')).toHaveLength(1);
    fixture.destroy();
    fixture = await open(session({ candidates: [], candidateCount: 0 }));
    expect(text(fixture, 'import-empty')).toContain('no requirements in this document');
    expect(all(fixture, 'import-apply')).toHaveLength(0);
  });

  it('offers to load again when the import cannot be read', async () => {
    service['get'].mockRejectedValueOnce(new Error('offline'));
    const fixture = await open();
    expect(text(fixture, 'import-review-error')).toContain('applied or discarded');
    await click(fixture, 'import-review-error-retry');
    expect(all(fixture, 'import-review-error')).toHaveLength(0);
    expect(rows(fixture)).toHaveLength(3);
  });

  it('discards the import after asking, and reports one that was refused', async () => {
    const fixture = await open();
    service['discard'].mockResolvedValueOnce({ success: false, entity: null, error: 'Not allowed' });
    await fixture.componentInstance.discard();
    await settle(fixture);
    expect(text(fixture, 'import-review-error')).toContain('Not allowed');
    await click(fixture, 'import-discard');
    expect(service['discard']).toHaveBeenCalledTimes(1); // the dialog asks first
    await fixture.componentInstance.discard();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports']);
  });

  it('shows everything and offers nothing without Edit on the project', async () => {
    canEdit.set(false);
    const fixture = await open(changed({ 2: { decision: 'ACCEPTED' } }));
    await choose(fixture, 'Loans end on time');
    expect(all(fixture, 'import-candidate-compare')).toHaveLength(1);
    expect(row(fixture, 'Member').textContent).toContain('Included');
    for (const id of ['import-candidate-accept', 'import-candidate-edit', 'import-candidate-reject', 'import-accept-all-Goal',
      'import-apply', 'import-discard']) {
      expect(all(fixture, id), id).toHaveLength(0);
    }
    expect(fixture.componentInstance.confirmLeave()).toBe(true);
  });

  it('has no axe violations', async () => {
    const fixture = await open(changed({ 2: { decision: 'ACCEPTED' }, 3: { decision: 'ACCEPTED', applyStatus: 'FAILED',
      applyMessage: 'No primary actor.' } }));
    await choose(fixture, 'Loans end on time');
    // the confirm dialog's empty host: the app config fixes it, the test bed doesn't load that
    await expectNoAxeViolations(fixture.nativeElement, ['p-confirmdialog']);
    await click(fixture, 'import-apply');
    await expectNoAxeViolations(fixture.nativeElement, ['p-confirmdialog']);
  });

  describe('#511 a session drafted from an idea', () => {
    const drafted = () => session({ mode: 'PROPOSE', fileName: null, candidates: [
      candidate(1, 'Goal', 'Loans end on time', { sourceExcerpt: 'bring them back on time' }),
      candidate(2, 'Story', 'Reserve a tool ahead', { sourceExcerpt: '', excerptFound: false, inferred: true,
        assumption: 'Members plan weekend projects.' }),
    ], candidateCount: 2, pending: 2 });

    it('says where the candidates came from and shows the assumption an inferred one rests on', async () => {
      const fixture = await open(drafted());
      expect(text(fixture, 'import-origin')).toBe('Tool library · Drafted from an idea');
      expect(row(fixture, 'Reserve a tool ahead').textContent).toContain('Story · Inferred');
      expect(row(fixture, 'Loans end on time').textContent).toContain('Goal · From your idea');
      expect(text(fixture, 'import-filter-inferred')).toBe('Inferred 1');

      await choose(fixture, 'Reserve a tool ahead');
      expect(all(fixture, 'import-candidate-inferred')).toHaveLength(1);
      expect(text(fixture, 'import-candidate-assumption')).toContain('Members plan weekend projects.');
      expect(all(fixture, 'import-candidate-unfound')).toHaveLength(0);
      expect(all(fixture, 'import-candidate-excerpt')).toHaveLength(0);

      await choose(fixture, 'Loans end on time');
      expect(all(fixture, 'import-candidate-inferred')).toHaveLength(0);
      expect(all(fixture, 'import-candidate-assumption')).toHaveLength(0);
      expect(text(fixture, 'import-candidate-excerpt')).toBe('From your idea“bring them back on time”');
    });

    it('words a running draft and an unfound excerpt for the idea', async () => {
      let fixture = await open(session({ mode: 'PROPOSE', status: 'EXTRACTING', candidates: [] }));
      expect(text(fixture, 'import-extracting')).toContain('Drafting requirements from the idea');
      fixture.destroy();
      fixture = await open(session({ mode: 'PROPOSE', candidateCount: 1, candidates: [
        candidate(1, 'Goal', 'Loans end on time', { excerptFound: false })] }));
      expect(text(fixture, 'import-candidate-unfound')).toContain('Not found in the idea');
    });
  });

  describe('#587 a model proposed from the requirements', () => {
    const model = (c: Partial<ImportCandidateDto>) => ({ sourceExcerpt: null, excerptFound: false, ...c });
    function proposed(): ImportSessionDto {
      return session({ mode: 'MODEL', sourceTitle: 'C4 model', fileName: null, candidates: [
        candidate(1, 'SolutionElement', 'Shop', model({ payload: { name: 'Shop', text: 'What we build.', kind: 'SYSTEM',
          parent: null, technology: null, external: false, reason: 'It is the system.', sources: ['UC-ABC123'], invented: [] },
          reason: 'It is the system.', sources: ['UC-ABC123'], sourcesFound: true, invented: [], matchedEntityId: 9 })),
        candidate(2, 'SolutionElement', 'Till', model({ payload: { name: 'Till', text: 'Rings up sales.', kind: 'CONTAINER',
          parent: 'Shop', technology: 'Java', external: false }, reason: 'Clerks ring up sales.',
          sources: ['UC-ABC123', 'UC-ZZZZZZ'], sourcesFound: false, invented: ['technology'], inferred: true })),
        candidate(3, 'ModelRelationship', 'Clerk → Till', model({ payload: { name: 'Clerk → Till', text: 'Rings up',
          from: { type: 'Actor', name: 'Clerk' }, to: { type: 'SolutionElement', name: 'Till' }, technology: 'HTTPS',
          useCases: ['Check out'] }, reason: 'Clerks use it.', sources: [], sourcesFound: true, invented: ['element'],
          inferred: true })),
      ], candidateCount: 3, pending: 3 });
    }

    it('says where the model came from and shows each part with its reason, keys and inventions', async () => {
      const fixture = await open(proposed());
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')!.textContent).toBe('Review model');
      expect(text(fixture, 'import-origin')).toBe('C4 model · Proposed from the requirements');
      expect(rows(fixture)).toEqual(['Shop', 'Till', 'Clerk → Till']);
      expect(text(fixture, 'import-filter-inferred')).toBe('Invented 2');
      expect(all(fixture, 'import-filter-updates')).toHaveLength(0);

      await choose(fixture, 'Shop');
      expect(text(fixture, 'import-candidate-element')).toBe('System');
      expect(text(fixture, 'import-candidate-update')).toBe('Already in the project');
      expect(all(fixture, 'import-candidate-compare')).toHaveLength(0);
      expect(all(fixture, 'import-candidate-invented')).toHaveLength(0);
      expect(text(fixture, 'import-candidate-sources')).toContain('UC-ABC123');
      expect(all(fixture, 'import-candidate-unfound')).toHaveLength(0);

      await choose(fixture, 'Till');
      expect(text(fixture, 'import-candidate-element')).toBe('Container in Shop, Java');
      expect(text(fixture, 'import-candidate-reason')).toContain('Clerks ring up sales.');
      expect(text(fixture, 'import-candidate-invented')).toBe('Invented: technology');
      expect(text(fixture, 'import-candidate-unfound')).toContain("A key isn't in the requirements");
      expect(all(fixture, 'import-candidate-inferred')).toHaveLength(0);

      await choose(fixture, 'Clerk → Till');
      expect(text(fixture, 'import-candidate-relationship')).toBe('Clerk → Till, over HTTPS');
      expect(text(fixture, 'import-inspector')).toContain('Realizes: Check out');
      expect(text(fixture, 'import-candidate-sources')).toContain('names no requirement');
    });

    it('applies as it always has, and says that applying closes the proposal', async () => {
      const fixture = await open(proposed());
      await click(fixture, 'import-accept-all-SolutionElement');
      expect(text(fixture, 'import-apply-preview')).toBe('1 new item · 1 already in the project included');
      expect(text(fixture, 'import-apply-hint')).toContain('Applying closes this proposal');
      await click(fixture, 'import-apply');
      expect(service['apply']).toHaveBeenCalledWith('proj1', 7);
    });

    it('words a running proposal for the requirements', async () => {
      const fixture = await open(session({ mode: 'MODEL', status: 'EXTRACTING', candidates: [] }));
      expect(text(fixture, 'import-extracting')).toContain('Proposing a model from the requirements');
    });

    it("edits an element's system and technology, and a relationship's use cases but not its name", async () => {
      const fixture = await open(proposed());
      const field = (testid: string) => document.querySelectorAll(`[data-testid="${testid}"]`).length;
      const dialog = () => fixture.debugElement.query(By.directive(ReviewEditDialogComponent)).componentInstance as ReviewEditDialogComponent;

      await choose(fixture, 'Shop');
      await click(fixture, 'import-candidate-edit');
      expect([field('import-edit-external'), field('import-edit-parent')]).toEqual([1, 0]);
      fixture.componentInstance.closeEdit();
      await settle(fixture);

      await choose(fixture, 'Till');
      await click(fixture, 'import-candidate-edit');
      expect([field('import-edit-external'), field('import-edit-parent')]).toEqual([0, 1]);
      Object.assign(dialog().draft(), { parent: 'Store', technology: ' ' });
      dialog().submit();
      await settle(fixture);
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [2], 'ACCEPTED', expect.objectContaining({
        name: 'Till', parent: 'Store', technology: null, kind: 'CONTAINER' }));

      await choose(fixture, 'Clerk → Till');
      await click(fixture, 'import-candidate-edit');
      expect([field('import-edit-name'), field('import-edit-use-cases')]).toEqual([0, 1]);
      dialog().draft().useCases = 'Check out, Refund ,';
      dialog().submit();
      await settle(fixture);
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [3], 'ACCEPTED', expect.objectContaining({
        name: 'Clerk → Till', useCases: ['Check out', 'Refund'] }));
    });

    it('has no axe violations', async () => {
      const fixture = await open(proposed());
      await choose(fixture, 'Till');
      expect(fixture.debugElement.query(By.directive(ReviewInspectorComponent))).not.toBeNull();
      await expectNoAxeViolations(fixture.nativeElement, ['p-confirmdialog']);
    });
  });
});
