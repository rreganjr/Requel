import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { AnnouncerService } from '../../core/announcer.service';
import { PermissionService } from '../../core/permission.service';
import { TermService } from '../../core/term.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GlossaryTermDto } from '../../models/term';
import { TermUsageComponent, usageCount } from './term-usage';

const ref = (entityType: string, id: number, name: string): EntityReferenceDto => ({ entityType, id, name });
const TAP = ref('Story', 7, 'Tap without cash');
const BOARD = ref('UseCase', 7, 'Board with a card');
const FARES = ref('Goal', 3, 'Fair fares');
const RIDER = ref('Actor', 4, 'Rider');
const OLD = ref('Story', 8, 'Reworded since');

/** `Tap` uses both names, and `Reworded since` neither. */
const FARE_CARD: GlossaryTermDto = {
  id: 2, version: 3, name: 'Fare card', text: 'A reusable card.', createdBy: 'admin', canonicalTermId: null, canonicalTermName: null,
  entityKey: 'GT-7Q2K9M', referers: [RIDER, OLD, TAP],
  synonymUses: [{ synonymId: 9, synonymName: 'Transit card', referers: [BOARD, FARES, TAP] }],
  nameUses: [RIDER, TAP],
} as GlossaryTermDto;
const TRANSIT_CARD = { ...FARE_CARD, id: 9, name: 'Transit card', entityKey: 'GT-000009', canonicalTermId: 2, canonicalTermName: 'Fare card',
  canonicalTermKey: 'GT-7Q2K9M', referers: [BOARD, OLD], synonymUses: [], nameUses: [BOARD, FARES, TAP] } as GlossaryTermDto;

const flush = () => new Promise(r => setTimeout(r, 0));

describe('TermUsageComponent (#633)', () => {
  let fixture: ComponentFixture<TermUsageComponent>;
  let comp: TermUsageComponent;
  const replaceTermText = vi.fn();
  const canEdit = vi.fn();
  const reload = vi.fn();
  const toast = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    canEdit.mockReturnValue(true);
    reload.mockResolvedValue(true);
    replaceTermText.mockResolvedValue({ success: true, entity: { applied: [], refused: [], unchanged: [] } });
    TestBed.configureTestingModule({
      imports: [TermUsageComponent],
      providers: [provideRouter([]), { provide: TermService, useValue: { replaceTermText } }, { provide: PermissionService, useValue: { canEdit } },
        { provide: MessageService, useValue: { add: toast } }],
    });
  });

  const q = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  /** The words, with a space between two elements, which the page sets apart by its layout. */
  const textOf = (e: Element): string => [...e.childNodes]
    .map(n => n instanceof Element ? textOf(n) : n.nodeType === Node.TEXT_NODE ? n.textContent!.trim() : '')
    .filter(Boolean).join(' ');
  const textsOf = (testid: string, root: ParentNode = document) => [...root.querySelectorAll(`[data-testid="${testid}"]`)].map(textOf);
  const groups = () => [...document.querySelectorAll('[data-testid="term-usage-group"]')];
  const buttons = (testid: string) => [...document.querySelectorAll<HTMLButtonElement>(`[data-testid="${testid}"] button`)];
  const settle = async () => { await flush(); fixture.detectChanges(); await flush(); fixture.detectChanges(); };

  function show(term: GlossaryTermDto): void {
    fixture ??= TestBed.createComponent(TermUsageComponent);
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('term', term);
    fixture.componentRef.setInput('reload', reload);
    comp = fixture.componentInstance;
    fixture.detectChanges();
  }
  beforeEach(() => { fixture = undefined as unknown as ComponentFixture<TermUsageComponent>; });

  it('groups the items by the name they use, with one that uses both in each, and the rest under Other references', () => {
    show(FARE_CARD);
    expect(textsOf('term-usage-title')).toEqual(['Uses “Transit card”', 'Uses “Fare card”', 'Other references']);
    expect(groups().map(g => textsOf('term-usage-link', g))).toEqual([
      ['Board with a card', 'Fair fares', 'Tap without cash'], ['Rider', 'Tap without cash'], ['Reworded since']]);
    expect(textsOf('term-usage-preferred')).toEqual(['Replace with Fare card']);
    expect([...document.querySelectorAll('[data-testid="term-usage-link"]')].map(a => a.getAttribute('href')).slice(0, 2))
      .toEqual(['/projects/proj1/use-cases/7', '/projects/proj1/goals/3']);
    // A use case and a story with the same id are two items.
    expect(usageCount(FARE_CARD)).toBe(5);
    expect(usageCount(null)).toBe(0);
  });

  it('shows an item with no page of its own by its name', () => {
    show({ ...FARE_CARD, synonymUses: [], nameUses: [ref('Mystery', 1, 'Something')], referers: [] });
    expect(textOf(groups()[0].querySelector('[data-testid="term-usage-row"]')!)).toContain('Something');
    expect(q('term-usage-link')).toBeNull();
  });

  it('offers the replacement toward the preferred term on an alternate name\'s own page', async () => {
    show(TRANSIT_CARD);
    expect(textsOf('term-usage-title')).toEqual(['Uses “Transit card”', 'Other references']);
    buttons('term-replace')[2].click();
    await settle();
    expect(replaceTermText).toHaveBeenCalledWith('proj1', 2, 9, [TAP], { synonymName: 'Transit card', termName: 'Fare card' });
  });

  it('offers it only for the items the user can edit, and none to a reader', () => {
    canEdit.mockImplementation((type: string) => type !== 'Goal');
    show(FARE_CARD);
    expect(buttons('term-replace').map(b => b.getAttribute('aria-label'))).toEqual([
      'Replace wording in Board with a card: Transit card with Fare card', 'Replace wording in Tap without cash: Transit card with Fare card']);
    expect(textsOf('term-review-replacements')).toEqual(['Review 2 replacements']);
    fixture.destroy();
    fixture = undefined as unknown as ComponentFixture<TermUsageComponent>;
    canEdit.mockReturnValue(false);
    show(FARE_CARD);
    expect(q('term-replace')).toBeNull();
    expect(q('term-review-replacements')).toBeNull();
    expect(textsOf('term-usage-preferred')).toEqual(['The preferred term is Fare card']);
  });

  it('has no review for one item, whose own button is enough', () => {
    canEdit.mockImplementation((type: string) => type === 'Goal');
    show(FARE_CARD);
    expect(buttons('term-replace')).toHaveLength(1);
    expect(q('term-review-replacements')).toBeNull();
  });

  it('says when nothing uses the term', () => {
    show({ ...FARE_CARD, referers: [], synonymUses: [], nameUses: [] });
    expect(textsOf('term-usage-empty')).toEqual(['No item uses this term yet.']);
  });

  it('shows what a bulk replacement would change, writes nothing until confirmed, and nothing after Cancel', async () => {
    canEdit.mockImplementation((type: string) => type !== 'Goal');
    show(FARE_CARD);
    const opener = buttons('term-review-replacements')[0];
    opener.focus();
    opener.click();
    await settle();
    expect(textsOf('term-review-wording')).toEqual(['Transit card becomes Fare card']);
    expect(textsOf('term-review-row')).toEqual(['Board with a card Use case', 'Tap without cash Story']);
    expect(textsOf('term-review-not-editable')).toEqual(['1 more item uses it, but you can’t change it.']);
    buttons('term-review-cancel')[0].click();
    await settle();
    expect(comp.reviewing()).toBeNull();
    comp.returnFocus(); // the end of the dialog's closing animation
    expect(document.activeElement).toBe(opener);
    expect(replaceTermText).not.toHaveBeenCalled();
  });

  it('sends the reviewed items with the names that were shown, also when the page has changed behind the review', async () => {
    show(FARE_CARD);
    buttons('term-review-replacements')[0].click();
    await settle();
    show({ ...FARE_CARD, name: 'Smart card', synonymUses: [{ synonymId: 9, synonymName: 'Transit card', referers: [BOARD] }] });
    buttons('term-review-confirm')[0].click();
    await settle();
    expect(replaceTermText).toHaveBeenCalledWith('proj1', 2, 9, [BOARD, FARES, TAP], { synonymName: 'Transit card', termName: 'Fare card' });
  });

  it('lists what was changed, refused and unchanged, by the names the items have now', async () => {
    show(FARE_CARD);
    buttons('term-review-replacements')[0].click();
    await settle();
    replaceTermText.mockResolvedValue({ success: true, entity: { applied: [BOARD], refused: [FARES], unchanged: [ref('Story', 99, null as unknown as string)] } });
    reload.mockImplementation(async () => {
      show({ ...FARE_CARD, synonymUses: [], nameUses: [{ ...BOARD, name: 'Board with a fare card' }, RIDER, TAP], referers: [RIDER, FARES] });
      return true;
    });
    buttons('term-review-confirm')[0].click();
    await settle();
    expect(comp.reviewing()).toBeNull();
    expect(textOf(q('term-replace-outcome')!.querySelector('h2')!)).toBe('Replaced “Transit card” with “Fare card”');
    expect(textsOf('term-outcome-applied')).toEqual(['Changed 1 Board with a fare card Use case']);
    expect(textsOf('term-outcome-refused')).toEqual(['Not changed, because you can’t edit them 1 Fair fares Goal']);
    expect(textsOf('term-outcome-unchanged')).toEqual(['Not changed, because they no longer use “Transit card” 1 Story 99 Story']);
    expect(textsOf('term-usage-title')).toEqual(['Uses “Fare card”', 'Other references']);
    expect(document.activeElement).toBe(q('term-replace-outcome'));
    buttons('term-outcome-dismiss')[0].click();
    fixture.detectChanges();
    expect(q('term-replace-outcome')).toBeNull();
  });

  it('keeps the page after a refusal, says why, and reviews again with the names as they are now', async () => {
    show(FARE_CARD);
    buttons('term-review-replacements')[0].click();
    await settle();
    const message = '"Fare card" is now "Smart card", so nothing was replaced.';
    replaceTermText.mockResolvedValue({ success: false, status: 409, error: message });
    buttons('term-review-confirm')[0].click();
    await settle();
    expect(textOf(q('term-replace-error')!)).toContain(message);
    expect(comp.outcome()).toBeNull();
    expect(groups()).toHaveLength(3);

    reload.mockResolvedValueOnce(false);
    await comp.reviewAgain();
    expect(comp.failure()?.message).toBe(message);
    reload.mockImplementation(async () => { show({ ...FARE_CARD, name: 'Smart card' }); return true; });
    buttons('term-replace-error-retry')[0].click();
    await settle();
    expect(q('term-replace-error')).toBeNull();
    expect(textsOf('term-review-wording')).toEqual(['Transit card becomes Smart card']);

    comp.stopReviewing();
    comp.failure.set({ message, synonymId: 9 });
    reload.mockImplementation(async () => { show({ ...FARE_CARD, synonymUses: [] }); return true; });
    await comp.reviewAgain();
    expect(comp.reviewing()).toBeNull();
    expect(comp.failure()).toBeNull();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Nothing left to replace' }));
  });

  it('gives the reasons of a refusal, not that validation failed', async () => {
    show(FARE_CARD);
    replaceTermText.mockResolvedValue({ success: false, status: 422, error: 'Validation failed',
      violations: [{ field: 'name', message: 'The name is too long.' }] });
    await comp.replace(comp.groups()[0].replace!, [TAP]);
    expect(comp.failure()?.message).toBe('The name is too long.');
  });

  it('says so when nothing was changed', async () => {
    const announce = vi.spyOn(TestBed.inject(AnnouncerService), 'announce');
    show(FARE_CARD);
    replaceTermText.mockResolvedValue({ success: true, entity: { applied: [], refused: [TAP], unchanged: [] } });
    await comp.replace(comp.groups()[0].replace!, [TAP]);
    expect(comp.outcome()?.title).toBe('Nothing was replaced');
    expect(announce).toHaveBeenLastCalledWith('Nothing was replaced.');
    replaceTermText.mockResolvedValue({ success: true, entity: { applied: [BOARD], refused: [FARES], unchanged: [TAP] } });
    await comp.replace(comp.groups()[0].replace!, [BOARD, FARES, TAP]);
    expect(announce).toHaveBeenLastCalledWith('1 item changed, 2 not changed.');
  });

  it('knows a step is edited as its scenario, and that a model relationship has no wording to replace', () => {
    canEdit.mockImplementation((type: string) => ['Scenario', 'SolutionElement', 'ModelRelationship'].includes(type));
    const items = [ref('Step', 1, 'Tap'), ref('SolutionElement', 2, 'Card reader'), ref('ModelRelationship', 3, 'Rider → Card reader'),
      ref('NonUserStakeholder', 4, 'Card office')];
    show({ ...FARE_CARD, synonymUses: [{ synonymId: 9, synonymName: 'Transit card', referers: items }] });
    expect(comp.groups()[0].editable).toEqual(items.slice(0, 2));
  });

  it('starts no other replacement while one is on its way, and keeps its review open', async () => {
    show(FARE_CARD);
    let answer: (result: unknown) => void = () => {};
    replaceTermText.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
    comp.review(comp.groups()[0]);
    const pending = comp.confirm();
    fixture.detectChanges();
    void comp.confirm();
    comp.stopReviewing();
    expect(comp.reviewing()).not.toBeNull();
    expect(buttons('term-replace').every(b => b.disabled)).toBe(true);
    expect(replaceTermText).toHaveBeenCalledTimes(1);
    answer({ success: true, entity: { applied: [], refused: [], unchanged: [] } });
    await pending;
    expect(comp.replacing()).toBe(false);
  });

  it.each([['another term opened', () => show(TRANSIT_CARD)], ['the page closed', () => fixture.destroy()]])(
    'drops the answer when %s meanwhile', async (_, leave) => {
      const announce = vi.spyOn(TestBed.inject(AnnouncerService), 'announce');
      show(FARE_CARD);
      for (const result of [{ success: false, error: 'No.' }, { success: true, entity: { applied: [TAP], refused: [], unchanged: [] } }]) {
        let answer: (result: unknown) => void = () => {};
        replaceTermText.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
        const pending = comp.replace({ termId: 2, termName: 'Fare card', synonymId: 9, synonymName: 'Transit card' }, [TAP]);
        if (comp.term().id === 2) leave(); else show(FARE_CARD);
        answer(result);
        await pending;
        expect(comp.failure()).toBeNull();
        expect(comp.outcome()).toBeNull();
      }
      expect(reload).not.toHaveBeenCalled();
      expect(announce).not.toHaveBeenCalled();
    });
});
