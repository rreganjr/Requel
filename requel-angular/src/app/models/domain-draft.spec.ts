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
import { describe, expect, it } from 'vitest';
import { shopDraft } from '../features/domains/testing/draft';
import { answerTypeOf, answersAdding, draftItemName, newDraftId, newDraftItem, newDraftQuestion, placedQuestions, removedWith, starterItems,
  withItem, withOption, withQuestion, withoutItem } from './domain-draft';

describe('a domain draft\'s content (#646)', () => {
  const content = () => shopDraft().content;

  it('has a question answered in writing, which adds nothing and is only kept at first (#647)', () => {
    const question = newDraftQuestion('TEXT');
    expect(question).toMatchObject({ options: [], openText: { fills: null } });
    expect(answerTypeOf(question)).toBe('TEXT');
    expect(newDraftQuestion('CHOICE').openText).toBeNull();
    const all = { ...content(), questions: [...content().questions, question] };
    expect(withQuestion(withoutItem(all, 'a-provider'), question.id, q => ({ ...q, text: 'Who?' })).questions.at(-1))
      .toEqual({ ...question, text: 'Who?' });
  });

  it('has as starter items the ones no answer adds, also not a follow-up\'s', () => {
    expect(starterItems(content()).map(i => i.id)).toEqual(['g-sell', 'a-customer', 'u-pay', 's-pay', 'e-shop', 'e-web', 'r-buys']);
    expect(answersAdding(content(), 'g-pci').map(a => a.option.text)).toEqual(['Hosted checkout', 'No']);
  });

  it('lists each follow-up under the question that raises it', () => {
    expect(placedQuestions(content().questions).map(p => [p.question.id, p.depth, p.raisedBy?.text ?? null]))
      .toEqual([['q-pay', 0, null], ['q-page', 1, 'Hosted checkout'], ['q-accounts', 0, null]]);
  });

  it('changes a question or an answer wherever it is, and leaves the rest as they were', () => {
    const before = content();
    const reworded = withQuestion(before, 'q-page', q => ({ ...q, text: 'Whose page?' }));
    expect(placedQuestions(reworded.questions)[1].question.text).toBe('Whose page?');
    expect(before.questions[0].options[0].questions[0].text).toBe('Does the provider host the page?');
    // an answer with no id is known by its place
    expect(withOption(before, 'q-accounts', 'q2/o2', () => null).questions[1].options.map(o => o.text)).toEqual(['Yes']);
    expect(placedQuestions(withQuestion(before, 'q-pay', () => null).questions).map(p => p.question.id)).toEqual(['q-accounts']);
  });

  it('deletes what cannot be without the item, and every mention of it', () => {
    expect(removedWith(content(), 'e-shop').map(i => i.id)).toEqual(['e-shop', 'e-web', 'r-buys']);
    const after = withoutItem(withoutItem(content(), 'a-provider'), 'g-sell');
    const json = JSON.stringify(after);
    expect(json).not.toContain('a-provider');
    expect(json).not.toContain('g-sell');
    expect(after.items.find(i => i.id === 's-pay')!.steps[1]).toMatchObject({ role: 'NAMED', actor: null });
    expect(withoutItem(content(), 'a-customer').items.find(i => i.id === 'u-pay')!.primaryActor).toBeNull();
    expect(withoutItem(content(), 's-pay').items.find(i => i.id === 'u-pay')!.scenarios).toEqual([]);
  });

  it('replaces an item with its id, or adds one', () => {
    const goal = { ...content().items[0], name: 'Sell' };
    expect(withItem(content(), goal).items[0].name).toBe('Sell');
    expect(withItem(content(), newDraftItem('ACTOR')).items).toHaveLength(content().items.length + 1);
  });

  it('names a relationship by its ends, and an item with no name by its type', () => {
    expect(draftItemName(content(), content().items.find(i => i.id === 'r-buys')!)).toBe('Customer → Web App');
    expect(draftItemName(content(), { ...newDraftItem('MODEL_RELATIONSHIP'), from: 'a-customer', to: 'gone' })).toBe('Customer → ?');
    expect(draftItemName(content(), newDraftItem('USE_CASE'))).toBe('Unnamed use case');
  });

  it('calls a question Yes / No when these are its only answers', () => {
    expect(answerTypeOf(content().questions[1])).toBe('YES_NO');
    expect(answerTypeOf(content().questions[0])).toBe('CHOICE');
    expect(answerTypeOf(newDraftQuestion('YES_NO'))).toBe('YES_NO');
    expect(answerTypeOf(newDraftQuestion('CHOICE'))).toBe('CHOICE');
  });

  it('makes ids a domain file can have', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newDraftId('answer')));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^answer-[a-z0-9]{10}$/);
  });
});
