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
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { DocumentImportReviewComponent } from './document-import-review';
import { DocumentImportService } from '../../core/document-import.service';
import { EventStreamService } from '../../core/event-stream.service';
import { PermissionService } from '../../core/permission.service';
import { ImportCandidateDto, ImportSessionDto } from '../../models/document-import';
import { StreamEventEnvelope } from '../../models/stream';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

function candidate(id: number, entityType: string, name: string, extra: Partial<ImportCandidateDto> = {}): ImportCandidateDto {
  return { id, ordinal: id, entityType, name, payload: { name, text: `${name} text` }, editedPayload: null,
    fragment: `${entityType}:${name.toLowerCase()}`, sourceExcerpt: `${name} excerpt`, excerptFound: true,
    matchedEntityId: null, matchedEntityName: null, matchedEntityText: null, decision: 'PENDING',
    applyStatus: null, applyMessage: null, appliedEntityId: null, ...extra };
}

function session(extra: Partial<ImportSessionDto> = {}): ImportSessionDto {
  const candidates = [
    candidate(1, 'Goal', 'Loans end on time', { matchedEntityId: 40, matchedEntityText: 'Old wording' }),
    candidate(2, 'Actor', 'Member'),
    candidate(3, 'UseCase', 'Borrow a tool', { excerptFound: false, payload: { name: 'Borrow a tool',
      text: 'A member borrows', primaryActor: 'Member',
      steps: [{ name: 'picks a tool', actorRole: 'PRIMARY_ACTOR' }, { name: 'records the loan', actorRole: 'SYSTEM' }] } }),
  ];
  return { id: 7, projectName: 'proj1', sourceTitle: 'Tool library', fileName: null, mediaType: 'text/markdown',
    status: 'READY', errorSummary: null, createdBy: 'ron', dateCreated: '2026-12-04T10:00:00Z',
    dateUpdated: '2026-12-04T10:00:00Z', candidateCount: 3, accepted: 0, rejected: 0, pending: 3,
    warnings: ['The fees section is vague.'], candidates, ...extra };
}

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DocumentImportReviewComponent (#503)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let events: Subject<StreamEventEnvelope>;
  let stream: Record<string, unknown>;

  async function open() {
    const fixture = TestBed.createComponent(DocumentImportReviewComponent);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  beforeEach(() => {
    events = new Subject<StreamEventEnvelope>();
    stream = { events$: events.asObservable(), addSubscription: vi.fn().mockResolvedValue(true),
      removeSubscription: vi.fn().mockResolvedValue(true) };
    service = {
      get: vi.fn().mockResolvedValue(session()),
      decide: vi.fn().mockImplementation((_p: string, _s: number, ids: number[], decision: string) =>
        Promise.resolve({ success: true, entity: session({ candidates: session().candidates.map(c =>
          ids.includes(c.id) ? { ...c, decision } as ImportCandidateDto : c) }) })),
      apply: vi.fn().mockResolvedValue({ success: true, entity: { sessionId: 7, sessionKept: false, created: 2,
        updated: 1, unchanged: 0, conflicts: 0, ambiguous: 0, refused: 0, failed: 0, candidates: [] } }),
      discard: vi.fn().mockResolvedValue({ success: true, entity: null }),
    };
    TestBed.configureTestingModule({
      imports: [DocumentImportReviewComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ name: 'proj1', id: '7' }) } } },
        { provide: DocumentImportService, useValue: service },
        { provide: EventStreamService, useValue: stream },
        { provide: PermissionService, useValue: { canEdit: vi.fn().mockReturnValue(true),
          loadForProject: vi.fn().mockResolvedValue(undefined) } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('groups the candidates by type, in the order they apply', async () => {
    const fixture = await open();
    expect(service['get']).toHaveBeenCalledWith('proj1', 7);
    const groups = Array.from(el(fixture).querySelectorAll('[data-testid^="import-group-"]'))
      .map(g => g.getAttribute('data-testid'));
    expect(groups).toEqual(['import-group-Actor', 'import-group-Goal', 'import-group-UseCase']);
    expect(all(fixture, 'import-warning')[0].textContent).toContain('fees section');
    expect(stream['addSubscription']).toHaveBeenCalledWith('ImportSession', 7);
  });

  it('shows a matched candidate as an update beside the current text', async () => {
    const fixture = await open();
    const goal = all(fixture, 'import-candidate').find(c => c.dataset['candidate'] === 'Loans end on time')!;
    expect(goal.querySelector('[data-testid="import-candidate-update"]')).not.toBeNull();
    const compare = goal.querySelector('[data-testid="import-candidate-compare"]')!.textContent!;
    expect(compare).toContain('Old wording');
    expect(compare).toContain('Loans end on time text');
  });

  it('#609: labels an unchanged candidate and leaves it out of the Apply count', async () => {
    const candidates = session().candidates.map(c => c.id === 1
      ? { ...c, unchanged: true, decision: 'ACCEPTED' } as ImportCandidateDto
      : c.id === 2 ? { ...c, decision: 'ACCEPTED' } as ImportCandidateDto : c);
    service['get'].mockResolvedValue(session({ candidates }));
    const fixture = await open();
    const goal = all(fixture, 'import-candidate').find(c => c.dataset['candidate'] === 'Loans end on time')!;
    expect(goal.querySelector('[data-testid="import-candidate-unchanged"]')).not.toBeNull();
    expect(goal.querySelector('[data-testid="import-candidate-update"]')).toBeNull();
    expect(goal.querySelector('[data-testid="import-candidate-compare"]')).toBeNull();
    expect(all(fixture, 'import-apply')[0].textContent).toContain('Apply 1 accepted');
    const bar = all(fixture, 'import-apply-bar')[0].textContent!;
    expect(bar).toContain('1 accepted to apply, 1 unchanged');
    expect(bar).toContain('created when you click Apply');
  });

  it('#609: asks before leaving with accepted candidates not applied', async () => {
    const candidates = session().candidates.map(c => c.id === 2 ? { ...c, decision: 'ACCEPTED' } as ImportCandidateDto : c);
    service['get'].mockResolvedValue(session({ candidates }));
    const fixture = await open();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(fixture.componentInstance.confirmLeave()).toBe(false);
    expect(confirmSpy.mock.calls[0][0]).toContain("1 accepted candidate isn't applied yet");
    confirmSpy.mockRestore();
  });

  it('#609: leaves without asking when nothing accepted is waiting', async () => {
    const fixture = await open();
    const confirmSpy = vi.spyOn(window, 'confirm');
    expect(fixture.componentInstance.confirmLeave()).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('shows a use case with its steps and flags an excerpt not in the document', async () => {
    const fixture = await open();
    const useCase = all(fixture, 'import-candidate').find(c => c.dataset['candidate'] === 'Borrow a tool')!;
    const steps = useCase.querySelector('[data-testid="import-candidate-steps"]')!.textContent!;
    expect(steps).toContain('Member picks a tool');
    expect(steps).toContain('The system records the loan');
    expect(useCase.querySelector('[data-testid="import-candidate-unfound"]')).not.toBeNull();
  });

  it('accepts one candidate, and a whole group', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    await comp.decide(session().candidates[1], 'ACCEPTED');
    expect(service['decide']).toHaveBeenCalledWith('proj1', 7, [2], 'ACCEPTED', undefined);
    expect(comp.acceptedCount()).toBe(1);
    await comp.decideAll(comp.groups().find(g => g.type === 'Goal')!, 'REJECTED');
    expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [1], 'REJECTED', undefined);
  });

  it('saves an edit as accepted, with the steps one per line', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.openEdit(session().candidates[2]);
    const draft = comp.edit()!;
    draft.name = 'Borrow a tool';
    draft.steps = 'picks a tool\n\nchecks it out\n';
    await comp.saveEdit(draft);
    expect(service['decide']).toHaveBeenCalledWith('proj1', 7, [3], 'ACCEPTED', expect.objectContaining({
      name: 'Borrow a tool', steps: [{ name: 'picks a tool', actorRole: 'PRIMARY_ACTOR' },
        { name: 'checks it out', actorRole: null }] }));
    expect(comp.edit()).toBeNull();
  });

  it('refuses an edit with no name', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.openEdit(session().candidates[0]);
    const draft = comp.edit()!;
    draft.name = '  ';
    await comp.saveEdit(draft);
    expect(service['decide']).not.toHaveBeenCalled();
    expect(comp.editError()).toContain('name');
  });

  it('applies and reports what was done', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    await comp.apply();
    fixture.detectChanges();
    expect(service['apply']).toHaveBeenCalledWith('proj1', 7);
    expect(all(fixture, 'import-result')[0].textContent).toContain('2 created, 1 updated');
    expect(all(fixture, 'import-done')).toHaveLength(1);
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

    events.next({ eventType: 'Data', targetType: 'ImportSession', targetId: 7, payload: {} } as StreamEventEnvelope);
    await vi.advanceTimersByTimeAsync(0);
    expect(service['get']).toHaveBeenCalledTimes(3);
  });

  it('shows why an extraction failed', async () => {
    service['get'].mockResolvedValue(session({ status: 'FAILED', errorSummary: 'AI extraction failed: timeout',
      candidates: [], candidateCount: 0 }));
    const fixture = await open();
    expect(all(fixture, 'import-failed')[0].textContent).toContain('timeout');
    expect(all(fixture, 'import-apply')).toHaveLength(0);
  });

  describe('#511 a session drafted from an idea', () => {
    function drafted(): ImportSessionDto {
      return session({ mode: 'PROPOSE', candidates: [
        candidate(1, 'Goal', 'Loans end on time', { sourceExcerpt: 'bring them back on time' }),
        candidate(2, 'Story', 'Reserve a tool ahead', { sourceExcerpt: '', excerptFound: false, inferred: true,
          assumption: 'Members plan weekend projects.' }),
      ], candidateCount: 2, pending: 2 });
    }

    it('says where the candidates came from and marks the inferred ones with their assumption', async () => {
      service['get'].mockResolvedValue(drafted());
      const fixture = await open();
      expect(all(fixture, 'import-origin')[0].textContent).toContain('Drafted from an idea');
      const story = el(fixture).querySelector('[data-candidate="Reserve a tool ahead"]') as HTMLElement;
      expect(story.querySelector('[data-testid="import-candidate-inferred"]')).not.toBeNull();
      expect(story.querySelector('[data-testid="import-candidate-assumption"]')!.textContent)
        .toContain('Members plan weekend projects.');
      expect(story.querySelector('[data-testid="import-candidate-unfound"]')).toBeNull();
      const goal = el(fixture).querySelector('[data-candidate="Loans end on time"]') as HTMLElement;
      expect(goal.querySelector('[data-testid="import-candidate-inferred"]')).toBeNull();
      expect(goal.querySelector('[data-testid="import-candidate-assumption"]')).toBeNull();
    });

    it('words a running draft and an unfound excerpt for the idea', async () => {
      service['get'].mockResolvedValue(session({ mode: 'PROPOSE', status: 'EXTRACTING', candidates: [] }));
      let fixture = await open();
      expect(all(fixture, 'import-extracting')[0].textContent).toContain('Drafting requirements from the idea');
      fixture.destroy();

      service['get'].mockResolvedValue(session({ mode: 'PROPOSE', candidates: [
        candidate(1, 'Goal', 'Loans end on time', { excerptFound: false })], candidateCount: 1 }));
      fixture = await open();
      expect(all(fixture, 'import-candidate-unfound')[0].textContent).toContain('Not found in the idea');
    });

    it('keeps the document wording for an extraction', async () => {
      const fixture = await open();
      expect(all(fixture, 'import-origin')).toHaveLength(0);
      expect(all(fixture, 'import-candidate-unfound')[0].textContent).toContain('Not found in the document');
    });
  });

  describe('#587 a model proposed from the requirements', () => {
    const model = (c: Partial<ImportCandidateDto>) => ({ sourceExcerpt: null, excerptFound: false, ...c });
    function proposed(): ImportSessionDto {
      return session({ mode: 'MODEL', sourceTitle: 'C4 model', candidates: [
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
    const card = (fixture: { nativeElement: HTMLElement }, name: string) =>
      el(fixture).querySelector(`[data-candidate="${name}"]`) as HTMLElement;
    const inCard = (c: HTMLElement, testid: string) =>
      c.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

    it('says where the model came from and shows each element with its reason, keys and inventions', async () => {
      service['get'].mockResolvedValue(proposed());
      const fixture = await open();
      expect(all(fixture, 'import-origin')[0].textContent).toContain('Proposed from the requirements');
      const groups = Array.from(el(fixture).querySelectorAll('[data-testid^="import-group-"]'))
        .map(g => g.getAttribute('data-testid'));
      expect(groups).toEqual(['import-group-SolutionElement', 'import-group-ModelRelationship']);

      const shop = card(fixture, 'Shop');
      expect(inCard(shop, 'import-candidate-element')!.textContent).toContain('System');
      expect(inCard(shop, 'import-candidate-update')!.textContent).toContain('Already in the project');
      expect(inCard(shop, 'import-candidate-compare')).toBeNull();
      expect(inCard(shop, 'import-candidate-invented')).toBeNull();
      expect(inCard(shop, 'import-candidate-sources')!.textContent).toContain('UC-ABC123');
      expect(inCard(shop, 'import-candidate-unfound')).toBeNull();

      const till = card(fixture, 'Till');
      expect(inCard(till, 'import-candidate-element')!.textContent).toContain('Container in Shop, Java');
      expect(inCard(till, 'import-candidate-reason')!.textContent).toContain('Clerks ring up sales.');
      expect(inCard(till, 'import-candidate-invented')!.textContent).toContain('Invented: technology');
      expect(inCard(till, 'import-candidate-unfound')!.textContent).toContain("A key isn't in the requirements");
      expect(inCard(till, 'import-candidate-inferred')).toBeNull();

      const uses = card(fixture, 'Clerk → Till');
      expect(inCard(uses, 'import-candidate-relationship')!.textContent).toContain('Clerk → Till, over HTTPS');
      expect(uses.textContent).toContain('Realizes: Check out');
      expect(inCard(uses, 'import-candidate-sources')!.textContent).toContain('no requirement');
    });

    it('words a running proposal for the requirements', async () => {
      service['get'].mockResolvedValue(session({ mode: 'MODEL', status: 'EXTRACTING', candidates: [] }));
      const fixture = await open();
      expect(all(fixture, 'import-extracting')[0].textContent).toContain('Proposing a model from the requirements');
    });

    it("edits an element's system and technology, and a relationship's use cases but not its name", async () => {
      service['get'].mockResolvedValue(proposed());
      const fixture = await open();
      const comp = fixture.componentInstance;
      const [, till, uses] = proposed().candidates;

      comp.openEdit(till);
      fixture.detectChanges();
      expect(all(fixture, 'import-edit-parent')).toHaveLength(1);
      expect(all(fixture, 'import-edit-external')).toHaveLength(0);
      const tillDraft = comp.edit()!;
      tillDraft.parent = 'Store';
      tillDraft.technology = ' ';
      await comp.saveEdit(tillDraft);
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [2], 'ACCEPTED', expect.objectContaining({
        name: 'Till', parent: 'Store', technology: null, kind: 'CONTAINER' }));

      comp.openEdit(uses);
      fixture.detectChanges();
      expect(all(fixture, 'import-edit-name')).toHaveLength(0);
      expect(all(fixture, 'import-edit-use-cases')).toHaveLength(1);
      const usesDraft = comp.edit()!;
      usesDraft.useCases = 'Check out, Refund ,';
      await comp.saveEdit(usesDraft);
      expect(service['decide']).toHaveBeenLastCalledWith('proj1', 7, [3], 'ACCEPTED', expect.objectContaining({
        name: 'Clerk → Till', useCases: ['Check out', 'Refund'] }));
    });

    it('offers the external switch for a system', async () => {
      service['get'].mockResolvedValue(proposed());
      const fixture = await open();
      fixture.componentInstance.openEdit(proposed().candidates[0]);
      fixture.detectChanges();
      expect(all(fixture, 'import-edit-external')).toHaveLength(1);
      expect(all(fixture, 'import-edit-parent')).toHaveLength(0);
    });

    it('has no axe violations', async () => {
      service['get'].mockResolvedValue(proposed());
      const fixture = await open();
      // the confirm dialog's empty host: the app config fixes it, the test bed doesn't load that
      await expectNoAxeViolations(el(fixture), ['p-confirmdialog']);
    });
  });
});
