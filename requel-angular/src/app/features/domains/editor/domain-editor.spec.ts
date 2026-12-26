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
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainService } from '../../../core/domain.service';
import { GoalService } from '../../../core/goal.service';
import { DomainContent, DomainDraftDto } from '../../../models/domain-draft';
import { expectNoAxeViolations } from '../../../shared/testing/a11y';
import { accepted, draftItem, refused, shopDraft, shopReview } from '../testing/draft';
import { webDomain } from '../testing/domains';
import { DomainDraftPreviewComponent } from './domain-draft-preview';
import { DomainDraftReviewComponent } from './domain-draft-review';
import { DomainDraftShellComponent } from './domain-draft-shell';
import { DomainEditorComponent } from './domain-editor';
import { DomainQuestionEditorComponent } from './domain-question-editor';

const routes = [
  { path: 'domains/:key/edit', component: DomainDraftShellComponent, children: [
    { path: '', component: DomainEditorComponent }, { path: 'questions/:question', component: DomainQuestionEditorComponent },
    { path: 'preview', component: DomainDraftPreviewComponent }, { path: 'publish', component: DomainDraftReviewComponent }] },
  { path: '**', children: [] },
];

/** #646: the domain editor's pages together, as they share one draft. */
describe('the domain editor', () => {
  let service: Record<'draft' | 'saveDraft' | 'discardDraft' | 'rebaseDraft' | 'publishDraft' | 'previewDraft' | 'reviewDraft', ReturnType<typeof vi.fn>>;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    let revision = -1;
    service = {
      draft: vi.fn().mockResolvedValue(shopDraft()),
      saveDraft: vi.fn((_key: string, _revision: string | null, baseVersion: number, content: DomainContent) =>
        Promise.resolve(accepted(shopDraft({ revision: `7-${++revision}`, baseVersion, content, updatedAt: '2026-12-25T20:00:00Z', updatedBy: 'ron' })))),
      discardDraft: vi.fn().mockResolvedValue(accepted(null)),
      rebaseDraft: vi.fn(),
      publishDraft: vi.fn(),
      previewDraft: vi.fn().mockResolvedValue(webDomain()),
      reviewDraft: vi.fn().mockResolvedValue(shopReview()),
    };
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: DomainService, useValue: service },
      { provide: GoalService, useValue: { getRelationTypes: () => Promise.resolve([{ value: 'Supports', label: 'Supports', description: '', symmetric: false }]) } }] });
  });
  afterEach(() => document.querySelectorAll('.p-dialog-mask, .p-overlay-mask').forEach(e => e.remove()));

  async function settle() {
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      harness.detectChanges();
      await new Promise(r => setTimeout(r));
    }
    harness.detectChanges();
  }
  async function open(path = '') {
    harness = await RouterTestingHarness.create('/domains/web-shop/edit' + path);
    await settle();
  }
  /** Dialogs are on the body. */
  const find = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const text = (testid: string) => find(testid)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  async function click(testid: string) {
    const element = find(testid)!;
    (element.querySelector<HTMLElement>('button') ?? element).click();
    await settle();
  }
  async function type(testid: string, value: string) {
    const input = find(testid) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }
  /** Answers the confirmation that is open. */
  async function confirm(label: string) {
    [...document.querySelectorAll<HTMLElement>('.p-confirmdialog button')].find(b => b.textContent?.trim() === label)!.click();
    await settle();
  }
  const saved = (): DomainContent => service.saveDraft.mock.lastCall![3];
  const url = () => TestBed.inject(Router).url;

  // ---- the draft ----

  it('starts from the published version and saves nothing until told to', async () => {
    await open();
    expect(text('draft-version')).toBe('Version 2 draft');
    expect(find('domain-editor')?.textContent).toContain('Version 1 is published.');
    expect(find('draft-discard')).toBeNull();
    expect((find('draft-name') as HTMLInputElement).value).toBe('Web Shop');
    await expectNoAxeViolations(harness.routeNativeElement!);

    await type('draft-description', 'For shops.');
    expect(find('draft-unsaved')).not.toBeNull();
    expect(service.saveDraft).not.toHaveBeenCalled();
    await click('draft-save');
    expect(service.saveDraft).toHaveBeenCalledExactlyOnceWith('web-shop', null, 1, expect.objectContaining({ description: 'For shops.' }));
    expect(find('draft-unsaved')).toBeNull();
    expect(text('draft-saved')).toContain('by ron');
    await type('draft-name', 'Web Store');
    await click('draft-save');
    expect(service.saveDraft.mock.lastCall!.slice(0, 2)).toEqual(['web-shop', '7-0']);
  });

  it('says why it cannot load, and loads again', async () => {
    service.draft.mockRejectedValueOnce(new Error('offline'));
    await open();
    expect(text('draft-load-error')).toContain('Failed to load the draft.');
    find('draft-load-error')!.querySelector('button')!.click();
    await settle();
    expect(find('domain-editor')).not.toBeNull();
    service.draft.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    await harness.navigateByUrl('/domains/other/edit');
    await settle();
    expect(text('draft-load-error')).toContain('No domain has the key "other".');
  });

  it('keeps changes from page to page, and asks before all of them are left', async () => {
    await open('?tab=questions');
    await click('draft-question-edit-q-accounts');
    await type('draft-question-text', 'Are there accounts?');
    await click('draft-question-back');
    expect(url()).toBe('/domains/web-shop/edit?tab=questions');
    expect(text('draft-question-q-accounts')).toContain('Are there accounts?');
    const shell = harness.fixture.debugElement.query(d => d.componentInstance instanceof DomainDraftShellComponent).componentInstance as DomainDraftShellComponent;
    expect(shell.hasUnsavedChanges()).toBe(true);
    await click('draft-save');
    expect(shell.hasUnsavedChanges()).toBe(false);
  });

  it('lets the author choose between two drafts when someone else saved', async () => {
    await open();
    await type('draft-description', 'Mine');
    service.saveDraft.mockResolvedValueOnce(refused('STALE_VERSION'));
    service.draft.mockResolvedValue(shopDraft({ revision: '7-4', content: { ...shopDraft().content, description: 'Theirs' } }));
    await click('draft-save');
    expect(text('draft-stale')).toContain('Someone else changed this draft.');
    expect((find('draft-description') as HTMLTextAreaElement).value).toBe('Mine');
    await click('draft-use-mine');
    expect(service.saveDraft.mock.lastCall!.slice(0, 2)).toEqual(['web-shop', '7-4']);
    expect(saved().description).toBe('Mine');
    expect(find('draft-stale')).toBeNull();

    await type('draft-description', 'Mine again');
    service.saveDraft.mockResolvedValueOnce(refused('STALE_VERSION'));
    await click('draft-save');
    await click('draft-use-theirs');
    expect((find('draft-description') as HTMLTextAreaElement).value).toBe('Theirs');
  });

  it('holds back a draft an upload has overtaken until its author keeps it or starts again', async () => {
    const behind = shopDraft({ revision: '7-2', loadedVersion: 3, nextVersion: 4 });
    service.draft.mockResolvedValue(behind);
    service.rebaseDraft.mockResolvedValue(accepted(shopDraft({ revision: '7-3', baseVersion: 3, loadedVersion: 3, nextVersion: 4 })));
    await open();
    expect(text('draft-outdated')).toContain('Version 3 was loaded after this draft was started.');
    await expectNoAxeViolations(harness.routeNativeElement!);
    await type('draft-description', 'Kept');
    await click('draft-rebase');
    expect(service.rebaseDraft).toHaveBeenCalledExactlyOnceWith('web-shop', '7-2', 3);
    expect(find('draft-outdated')).toBeNull();
    expect((find('draft-description') as HTMLTextAreaElement).value).toBe('Kept');
    expect(find('draft-unsaved')).not.toBeNull();
  });

  it('starts again from the version that was loaded', async () => {
    service.draft.mockResolvedValueOnce(shopDraft({ revision: '7-2', loadedVersion: 3, nextVersion: 4 }));
    await open();
    service.draft.mockResolvedValue(shopDraft({ baseVersion: 3, loadedVersion: 3, nextVersion: 4 }));
    await click('draft-restart');
    expect(service.discardDraft).toHaveBeenCalledExactlyOnceWith('web-shop', '7-2');
    expect(text('draft-version')).toBe('Version 4 draft');
    expect(find('draft-outdated')).toBeNull();
  });

  it('discards the draft once that is confirmed', async () => {
    service.draft.mockResolvedValue(shopDraft({ revision: '7-1' }));
    await open();
    await click('draft-discard');
    await expectNoAxeViolations(document.querySelector('.p-confirmdialog')!);
    await confirm('Keep it');
    expect(service.discardDraft).not.toHaveBeenCalled();
    await click('draft-discard');
    await confirm('Discard draft');
    expect(service.discardDraft).toHaveBeenCalledExactlyOnceWith('web-shop', '7-1');
    expect(url()).toBe('/domains/web-shop');
  });

  it('shows a refusal and keeps what was typed', async () => {
    await open();
    await type('draft-name', 'X');
    service.saveDraft.mockResolvedValueOnce({ ...refused('BAD_REQUEST', 400), error: 'Two things have the id.' });
    await click('draft-preview');
    expect(text('draft-error')).toContain('Two things have the id.');
    expect(url()).toBe('/domains/web-shop/edit');
    service.saveDraft.mockResolvedValueOnce({ success: false, entity: null, status: 0, violations: null, error: 'Network error' });
    await click('draft-save');
    expect(text('draft-error')).toContain("didn't get an answer");
    expect((find('draft-name') as HTMLInputElement).value).toBe('X');
  });

  // ---- items ----

  it('lists starter items, adds one, and shows what is wrong beside it', async () => {
    service.draft.mockResolvedValue(shopDraft({ problems: [{ message: 'The use case "Check out" has no primary actor.', itemId: 'u-pay', questionId: null }] }));
    await open('?tab=items');
    expect(text('draft-tab-items')).toBe('Starter items 7');
    expect(find('draft-item-a-provider')).toBeNull();
    expect(text('draft-items')).toContain('2 more items come with an answer');
    expect(text('draft-items')).toContain('The use case "Check out" has no primary actor.');
    await expectNoAxeViolations(harness.routeNativeElement!);

    await click('draft-item-add');
    expect(text('draft-item-note')).toContain('every project that adds the domain gets it');
    await expectNoAxeViolations(find('draft-item-dialog')!.closest('[role="dialog"]')!);
    await click('draft-item-save');
    expect(find('draft-item-dialog')?.textContent).toContain('This field is required.');
    await type('draft-item-name', 'sell products online');
    expect(find('draft-item-dialog')?.textContent).toContain('already has a goal with this name');
    await type('draft-item-name', 'Take bookings');
    (find('draft-item-constraint') as HTMLInputElement).click();
    await type('draft-item-tags', 'area:shop, , area:shop');
    await click('draft-item-save');
    expect(find('draft-item-dialog')).toBeNull();
    expect(text('draft-tab-items')).toBe('Starter items 8');
    await click('draft-save');
    expect(saved().items.at(-1)).toMatchObject({ type: 'GOAL', name: 'Take bookings', tags: ['constraint', 'area:shop'] });
  });

  it('says what else goes with an item before it deletes it', async () => {
    await open('?tab=items');
    await click('draft-item-remove-e-shop');
    expect(document.querySelector('.p-confirmdialog')?.textContent).toContain('This also deletes Web App, Customer → Web App.');
    await confirm('Delete');
    await click('draft-save');
    expect(saved().items.map(i => i.id)).toEqual(['g-sell', 'g-pci', 'a-customer', 'a-provider', 'u-pay', 's-pay']);
  });

  it('edits a scenario\'s steps in order', async () => {
    await open('?tab=items');
    await click('draft-item-s-pay');
    const steps = () => [...find('draft-steps')!.querySelectorAll('li')];
    expect(steps()).toHaveLength(2);
    find('draft-step-2')!.querySelector<HTMLElement>('[aria-label="Move step 2 up"] button, button[aria-label="Move step 2 up"]')!.click();
    await settle();
    await click('draft-step-add');
    const input = find('draft-step-3')!.querySelector<HTMLInputElement>('input.what')!;
    expect(document.activeElement).toBe(input);
    input.value = 'The shop sends a receipt';
    input.dispatchEvent(new Event('input'));
    await settle();
    await click('draft-step-add'); // left blank, so it isn't kept
    await click('draft-item-save');
    await click('draft-save');
    expect(saved().items.find(i => i.id === 's-pay')!.steps.map(s => [s.name, s.role, s.actor])).toEqual([
      ['takes the money', 'NAMED', 'a-provider'], ['The customer enters a card', null, null], ['The shop sends a receipt', null, null]]);
  });

  it('leaves an item it only looked at as it was', async () => {
    await open('?tab=items');
    for (const id of ['g-sell', 'a-customer', 'u-pay', 's-pay', 'e-shop', 'e-web', 'r-buys']) {
      await click('draft-item-' + id);
      await click('draft-item-save');
      expect(find('draft-item-dialog'), id).toBeNull();
      expect(find('draft-unsaved'), id).toBeNull();
    }
  });

  // ---- questions ----

  it('adds a question of the type chosen, and forgets it if nothing is written', async () => {
    await open('?tab=questions');
    expect(text('draft-question-q-page')).toContain('Follow-up for Hosted checkout');
    expect(text('draft-question-q-accounts')).toContain('Yes / No');
    await expectNoAxeViolations(harness.routeNativeElement!);
    await click('draft-question-add');
    await expectNoAxeViolations(find('draft-question-types')!.closest('[role="dialog"]')!);
    await click('draft-question-continue');
    expect(url()).toMatch(/^\/domains\/web-shop\/edit\/questions\/question-/);
    await click('draft-question-back');
    expect(text('draft-tab-questions')).toBe('Questions 3');

    await click('draft-question-add');
    (find('draft-question-yes-no') as HTMLInputElement).click();
    await click('draft-question-continue');
    expect(find('draft-answer-add')).toBeNull();
    await type('draft-question-text', 'Is there a warehouse?');
    await click('draft-question-save');
    expect(url()).toBe('/domains/web-shop/edit?tab=questions');
    expect(saved().questions.at(-1)).toMatchObject({ text: 'Is there a warehouse?', severity: 'MEDIUM', options: [{ text: 'Yes' }, { text: 'No' }] });
    expect(text('draft-tab-questions')).toBe('Questions 4');
  });

  it('shows one answer at a time, with its items and follow-ups', async () => {
    await open('/questions/q-pay');
    expect(text('draft-answer-1')).toBe('Hosted checkout2 items, 1 follow-up');
    expect(find('draft-item-g-pci')).not.toBeNull();
    expect(find('draft-follow-up-q-page')?.getAttribute('href')).toBe('/domains/web-shop/edit/questions/q-page');
    await expectNoAxeViolations(harness.routeNativeElement!);
    await click('draft-answer-2');
    expect(text('draft-answer-panel')).toContain('It adds no items.');
    await type('draft-answer-text', 'By invoice');
    await click('draft-answer-add');
    expect(document.activeElement).toBe(find('draft-answer-text'));
    await type('draft-answer-text', 'In cash');
    await click('draft-question-save');
    expect(saved().questions[0].options.map(o => o.text)).toEqual(['Hosted checkout', 'By invoice', 'In cash']);
  });

  it('gives an answer items the domain has, and a use case brings its scenario', async () => {
    await open('/questions/q-pay');
    await click('draft-answer-2');
    await click('draft-answer-choose');
    await expectNoAxeViolations(find('draft-picker')!.closest('[role="dialog"]')!);
    expect(find('draft-picker')?.textContent).toContain('no longer given to every project');
    (find('draft-pick-u-pay') as HTMLInputElement).click();
    await settle();
    expect((find('draft-pick-s-pay') as HTMLInputElement).checked).toBe(true);
    expect(text('draft-picker-add')).toBe('Add 2 items');
    await click('draft-picker-add');
    await click('draft-question-save');
    expect(saved().questions[0].options[1].adds).toEqual(['u-pay', 's-pay']);
  });

  it('creates an item for the answer', async () => {
    await open('/questions/q-pay');
    await click('draft-answer-2');
    await click('draft-answer-create');
    expect(text('draft-item-note')).toContain('Added when “Pay on invoice” is selected.');
    await type('draft-item-name', 'Get paid in 30 days');
    await click('draft-item-save');
    await click('draft-question-save');
    expect(saved().questions[0].options[1].adds).toEqual([saved().items.at(-1)!.id]);
  });

  it('asks where an item goes when it leaves its last answer', async () => {
    await open('/questions/q-pay');
    await click('draft-item-remove-g-pci'); // the follow-up's "No" adds it too
    expect(find('draft-removal')).toBeNull();
    await click('draft-item-remove-a-provider');
    expect(text('draft-removal')).toContain('it becomes a starter item, which every project gets');
    await click('draft-removal-starter');
    expect(text('draft-answer-panel')).toContain('It adds no items.');
    await click('draft-question-back');
    await click('draft-tab-items');
    expect(find('draft-item-a-provider')).not.toBeNull();
    expect(find('draft-item-g-pci')).toBeNull();
  });

  it('confirms before answers with something in them go', async () => {
    await open('/questions/q-pay');
    await click('draft-answer-delete');
    expect(document.querySelector('.p-confirmdialog')?.textContent).toContain('Follow-up questions go too.');
    await confirm('Cancel');
    expect(text('draft-answer-1')).toContain('Hosted checkout');
    await click('draft-answer-2');
    await click('draft-answer-delete'); // it has nothing
    expect(find('draft-answer-2')).toBeNull();
  });

  it('changes a multiple choice to Yes / No only once that is confirmed', async () => {
    await open('/questions/q-pay');
    const page = harness.fixture.debugElement.query(d => d.componentInstance instanceof DomainQuestionEditorComponent).componentInstance as DomainQuestionEditorComponent;
    page.changeType('YES_NO');
    await settle();
    await confirm('Cancel');
    expect(page.type()).toBe('CHOICE');
    page.changeType('YES_NO');
    await settle();
    await confirm('Change');
    expect(page.question()!.options.map(o => o.text)).toEqual(['Yes', 'No']);
    const ids = page.question()!.options.map(o => o.id);
    page.changeType('CHOICE');
    page.changeType('YES_NO');
    expect(page.question()!.options.map(o => o.id), 'the same answers').toEqual(ids);
  });

  it('asks for a written answer, which is kept or fills a stakeholder\'s name (#647)', async () => {
    await open('?tab=questions');
    await click('draft-question-add');
    (find('draft-question-open-text') as HTMLInputElement).click();
    await click('draft-question-continue');
    expect(find('draft-answer-panel')).toBeNull();
    expect((find('draft-use-context') as HTMLInputElement).checked).toBe(true);
    expect(find('draft-fills-type')).toBeNull();
    await type('draft-question-text', 'Who approves refunds?');
    await click('draft-use-field');
    expect(text('draft-fills-type')).toContain('Stakeholder without an account');
    expect(text('draft-fills-field')).toContain('Name');
    expect(text('draft-open-text')).toContain('The original answer is kept with the question.');
    await expectNoAxeViolations(harness.routeNativeElement!);
    await click('draft-question-save');
    expect(saved().questions.at(-1)).toMatchObject({ text: 'Who approves refunds?', options: [], openText: { fills: 'STAKEHOLDER_NAME' } });
    const id = saved().questions.at(-1)!.id;
    expect(text(`draft-question-${id}`)).toContain('Can fill a stakeholder name');
    expect(text(`draft-question-${id}`)).toContain('Open text');

    await click(`draft-question-edit-${id}`);
    await click('draft-use-context');
    await click('draft-question-save');
    expect(saved().questions.at(-1)!.openText).toEqual({ fills: null });
    expect(text(`draft-question-${id}`)).toContain('The answer is kept with the question');
  });

  it('changes between a written answer and ones to choose from', async () => {
    await open('/questions/q-pay');
    const page = harness.fixture.debugElement.query(d => d.componentInstance instanceof DomainQuestionEditorComponent).componentInstance as DomainQuestionEditorComponent;
    page.changeType('TEXT');
    await settle();
    expect(document.querySelector('.p-confirmdialog')?.textContent).toContain('This deletes “Hosted checkout”, “Pay on invoice”.');
    await confirm('Cancel');
    expect(page.type()).toBe('CHOICE');
    page.changeType('TEXT');
    await settle();
    await confirm('Change');
    expect(page.question()).toMatchObject({ options: [], openText: { fills: null } });
    page.changeType('YES_NO');
    await settle();
    expect(page.question()!.openText).toBeNull();
    expect(page.question()!.options.map(o => o.text)).toEqual(['Yes', 'No']);
    page.changeType('TEXT');
    await settle();
    await confirm('Change');
    page.changeType('CHOICE');
    await settle();
    expect(page.question()!.options.map(o => o.text)).toEqual([null, null]);
    expect(find('draft-answer-panel')).not.toBeNull();
  });

  it('says so when the draft has no such question', async () => {
    await open('/questions/gone');
    expect(find('draft-question-missing')).not.toBeNull();
    expect(find('draft-question-save')).toBeNull();
  });

  // ---- preview and publish ----

  it('saves before it shows the preview', async () => {
    await open();
    await type('draft-name', 'Web Store');
    await click('draft-preview');
    expect(saved().name).toBe('Web Store');
    expect(url()).toBe('/domains/web-shop/edit/preview');
    expect(find('domain-preview')).not.toBeNull();
    expect(find('draft-preview-back')?.getAttribute('href')).toBe('/domains/web-shop/edit');
  });

  async function openReview(review = shopReview(), draft: Partial<DomainDraftDto> = {}) {
    service.draft.mockResolvedValue(shopDraft({ revision: '7-0', ...draft }));
    service.reviewDraft.mockResolvedValue(review);
    await open('/publish');
  }
  const canPublish = () => !find('draft-publish')!.querySelector('button')!.disabled;

  it('lists the changes and publishes them', async () => {
    await openReview(shopReview({ changes: { details: ['name', 'description'], items: [
      { action: 'ADDED', id: '1', type: 'GOAL', name: 'Take bookings', previousName: null, fields: [], place: 'ANSWER' },
      { action: 'CHANGED', id: '2', type: 'ACTOR', name: 'Buyer', previousName: 'Customer', fields: ['name', 'goals'], place: 'STARTER' }],
      questions: [{ action: 'CHANGED', id: 'q', text: 'How?', previousText: 'What?', fields: ['question', 'severity'], answers: [
        { action: 'ADDED', text: 'Card', previousText: null, adds: ['Take bookings'], drops: [] },
        { action: 'CHANGED', text: 'Cash', previousText: 'Coins', adds: ['A'], drops: ['B'] },
        { action: 'REMOVED', text: 'Never', previousText: null, adds: [], drops: [] }] }] } }));
    const changes = text('draft-review-changes')!;
    for (const said of ['The name and description changed.', 'Comes with an answer.', 'Was “Customer”. Changed: goals. Now a starter item, which every project gets.',
      'Was “What?”.', 'Its severity changed.', 'New answer “Card”, which adds Take bookings.', 'The answer “Cash” was “Coins”, and now adds A and no longer adds B.',
      'The answer “Never” is deleted.']) expect(changes).toContain(said);
    expect(text('draft-review-versions')).toBe('Web Shop: version 1 to version 2');
    await expectNoAxeViolations(harness.routeNativeElement!);
    service.publishDraft.mockResolvedValue(accepted({ version: 2 }));
    await click('draft-publish');
    expect(service.publishDraft).toHaveBeenCalledExactlyOnceWith('web-shop', '7-0', {});
    expect(url()).toBe('/domains/web-shop');
  });

  it('says what changed about a written answer (#647)', async () => {
    const draft = shopDraft({ revision: '7-0' });
    const written = (id: string, fills: 'STAKEHOLDER_NAME' | null) => ({ id, text: id, severity: 'LOW' as const, options: [], openText: { fills } });
    draft.content.questions = [written('new', 'STAKEHOLDER_NAME'), written('was-choice', null), written('kept', 'STAKEHOLDER_NAME'), ...draft.content.questions];
    const change = (id: string, action: 'ADDED' | 'CHANGED' | 'REMOVED', ...fields: string[]) => ({ action, id, text: id, previousText: null, fields, answers: [] });
    await openReview(shopReview({ draft, changes: { details: [], items: [], questions: [change('new', 'ADDED'), change('was-choice', 'CHANGED', 'answer type'),
      change('kept', 'CHANGED', 'use of the answer'), change('q-pay', 'CHANGED', 'answer type'), change('gone', 'REMOVED')] } }));
    const lines = [...find('draft-review-changes')!.querySelectorAll('.change p')].map(p => p.textContent);
    expect(lines).toEqual(['It’s answered in writing, and the answer can fill a stakeholder’s name.', 'It’s answered in writing, and the answer is only kept with the question.',
      'Its answer can fill a stakeholder’s name now.', 'It has answers to choose from now.']);
  });

  it('does not publish a draft with problems, or with nothing changed', async () => {
    const problems = [{ message: 'A question has no text.', itemId: null, questionId: 'q-pay' }];
    await openReview(shopReview({ draft: shopDraft({ revision: '7-0', problems }) }));
    expect(canPublish()).toBe(false);
    expect(find('draft-review-problems')?.querySelector('a')?.getAttribute('href')).toBe('/domains/web-shop/edit/questions/q-pay');
    service.reviewDraft.mockResolvedValue(shopReview({ changes: { details: [], items: [], questions: [] } }));
    await harness.navigateByUrl('/domains/web-shop/edit');
    await harness.navigateByUrl('/domains/web-shop/edit/publish');
    await settle();
    expect(text('draft-review-changes')).toContain('Nothing has changed since version 1.');
    expect(canPublish()).toBe(false);
  });

  it('needs a decision about each answer that projects are asked about', async () => {
    const affected = [
      { ref: 'o-hosted', question: 'How?', answer: 'Hosted', newQuestion: 'How?', newAnswer: 'Theirs', issues: 1, projects: 1, canKeep: true },
      { ref: 'q2/o2', question: 'Accounts?', answer: 'No', newQuestion: null, newAnswer: null, issues: 2, projects: 2, canKeep: false }];
    await openReview(shopReview({ affected }));
    expect(text('draft-affected-0')).toContain('It now says “Theirs”. It\'s open in one project.');
    expect(text('draft-affected-1')).toContain('The draft deletes this answer. It\'s open in 2 projects.');
    expect(find('draft-affected-1')?.querySelector('[data-testid="draft-keep"]')).toBeNull();
    await expectNoAxeViolations(harness.routeNativeElement!);
    expect(canPublish()).toBe(false);
    find('draft-affected-0')!.querySelector<HTMLInputElement>('[data-testid="draft-keep"]')!.click();
    await settle();
    expect(canPublish()).toBe(false);
    find('draft-affected-1')!.querySelector<HTMLInputElement>('[data-testid="draft-retire"]')!.click();
    await settle();
    service.publishDraft.mockResolvedValueOnce({ ...refused('DOMAIN_DRAFT_UNDECIDED'), error: 'Projects have an open question.' });
    await click('draft-publish');
    expect(service.publishDraft).toHaveBeenCalledExactlyOnceWith('web-shop', '7-0', { 'o-hosted': 'KEEP', 'q2/o2': 'RETIRE' });
    expect(text('draft-error')).toContain('Projects have an open question.');
    expect(service.reviewDraft).toHaveBeenCalledTimes(2);
  });

  it('stops when another version was loaded during the review', async () => {
    await openReview();
    service.publishDraft.mockResolvedValue(refused('DOMAIN_DRAFT_OUTDATED'));
    service.draft.mockResolvedValue(shopDraft({ revision: '7-0', loadedVersion: 5, nextVersion: 6 }));
    await click('draft-publish');
    expect(text('draft-outdated')).toContain('Version 5 was loaded after this draft was started.');
    expect(canPublish()).toBe(false);
  });

  it('reads a relationship by its ends in the item it opens', async () => {
    service.draft.mockResolvedValue(shopDraft({ content: { ...shopDraft().content, items: [...shopDraft().content.items, draftItem('x', 'STAKEHOLDER', 'Finance')] } }));
    await open('?tab=items');
    await click('draft-item-r-buys');
    expect(find('draft-item-name')).toBeNull();
    expect(find('draft-item-from')?.textContent).toContain('Customer');
    expect(find('draft-item-to')?.textContent).toContain('Web App');
  });
});
