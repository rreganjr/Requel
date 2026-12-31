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
import { DomainDraftDto, DomainDraftReviewDto, DraftItem, DraftItemType, DraftOption, newDraftItem } from '../../../models/domain-draft';

export const draftItem = (id: string, type: DraftItemType, name: string | null, extra: Partial<DraftItem> = {}): DraftItem =>
  ({ ...newDraftItem(type), id, name, ...extra });

export const draftOption = (id: string | null, text: string, extra: Partial<DraftOption> = {}): DraftOption =>
  ({ id, ref: id, text, adds: [], questions: [], ...extra });

/** Version 1 of a web shop, as the server gives it for a draft nobody has started. */
export function shopDraft(extra: Partial<DomainDraftDto> = {}): DomainDraftDto {
  return {
    key: 'web-shop', name: 'Web Shop', revision: null, baseVersion: 1, loadedVersion: 1, nextVersion: 2, updatedAt: null, updatedBy: null,
    problems: [],
    content: {
      name: 'Web Shop', description: 'A starter for a small shop.',
      items: [
        draftItem('g-sell', 'GOAL', 'Sell products online'),
        draftItem('g-pci', 'GOAL', 'Meet PCI DSS', { tags: ['constraint'], relations: [{ type: 'Supports', goal: 'g-sell' }] }),
        draftItem('a-customer', 'ACTOR', 'Customer', { goals: ['g-sell'] }),
        draftItem('a-provider', 'ACTOR', 'Payment provider', { kind: 'SYSTEM' }),
        draftItem('u-pay', 'USE_CASE', 'Check out', { primaryActor: 'a-customer', scenarios: ['s-pay'] }),
        draftItem('s-pay', 'SCENARIO', 'Pay for an order', { steps: [
          { id: 'p-1', name: 'The customer enters a card', text: null, role: null, actor: null, scenario: false },
          { id: 'p-2', name: 'takes the money', text: null, role: 'NAMED', actor: 'a-provider', scenario: false }] }),
        draftItem('e-shop', 'SOLUTION_ELEMENT', 'Shop', { kind: 'SYSTEM' }),
        draftItem('e-web', 'SOLUTION_ELEMENT', 'Web App', { kind: 'CONTAINER', parent: 'e-shop' }),
        draftItem('r-buys', 'MODEL_RELATIONSHIP', null, { from: 'a-customer', to: 'e-web' }),
      ],
      questions: [
        { id: 'q-pay', text: 'How do customers pay?', severity: 'MEDIUM', options: [
          draftOption('o-hosted', 'Hosted checkout', { adds: ['a-provider', 'g-pci'], questions: [
            { id: 'q-page', text: 'Does the provider host the page?', severity: 'LOW',
              options: [draftOption('o-page-yes', 'Yes'), draftOption('o-page-no', 'No', { adds: ['g-pci'] })] }] }),
          draftOption('o-invoice', 'Pay on invoice'),
        ] },
        { id: 'q-accounts', text: 'Do customers need accounts?', severity: 'LOW', options: [draftOption('o-yes', 'Yes'), draftOption(null, 'No', { ref: 'q2/o2' })] },
      ],
    },
    ...extra,
  };
}

export const shopReview = (extra: Partial<DomainDraftReviewDto> = {}): DomainDraftReviewDto => ({
  draft: shopDraft({ revision: '7-0' }),
  changes: { details: ['description'], items: [], questions: [] },
  affected: [],
  ...extra,
});

export const refused = (code: string, status = 409) => ({ success: false, entity: null, entityType: null, violations: null, status, code, error: 'Refused.' });
export const accepted = <T>(entity: T) => ({ success: true, entity, entityType: null, violations: null, error: null });
