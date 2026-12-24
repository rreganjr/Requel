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
import { ImportCandidateDto, ImportSessionDto } from '../../models/document-import';
import { candidateOrigin, candidateState, isUpdate, sessionOrigin, wordDiff } from './review-text';

const candidate = (extra: Partial<ImportCandidateDto> = {}): ImportCandidateDto => ({ id: 1, ordinal: 1, entityType: 'Goal',
  name: 'A', payload: { name: 'A' }, editedPayload: null, fragment: 'goal:a', sourceExcerpt: null, excerptFound: false,
  matchedEntityId: null, matchedEntityName: null, matchedEntityText: null, decision: 'PENDING', applyStatus: null,
  applyMessage: null, appliedEntityId: null, ...extra });
const session = (candidates: ImportCandidateDto[], mode?: ImportSessionDto['mode']) => ({ mode, candidates }) as ImportSessionDto;
const marked = (parts: { text: string; changed: boolean }[]) => parts.filter(p => p.changed).map(p => p.text);
const joined = (parts: { text: string }[]) => parts.map(p => p.text).join('');

describe('wordDiff (#619)', () => {
  it('marks the words each text has alone, and keeps both texts whole', () => {
    const d = wordDiff('Members return a tool within 14 days of pickup.', 'Members return a tool within 7 days of pickup.');
    expect(marked(d.current)).toEqual(['14']);
    expect(marked(d.proposed)).toEqual(['7']);
    expect(joined(d.current)).toBe('Members return a tool within 14 days of pickup.');
    expect(joined(d.proposed)).toBe('Members return a tool within 7 days of pickup.');
  });

  it('marks words added or removed in the middle, joined into runs', () => {
    const d = wordDiff('The clerk records the loan', 'The clerk checks the card and records the loan');
    expect(marked(d.current)).toEqual([]);
    expect(marked(d.proposed)).toEqual(['checks the card and']);
    expect(marked(wordDiff('a b c d', 'a d').current)).toEqual(['b c']);
  });

  it('marks nothing when only the spacing differs, and handles an empty text', () => {
    expect(marked(wordDiff('one  two\nthree', ' one two three ').proposed)).toEqual([]);
    expect(wordDiff('', 'All new').current).toEqual([]);
    expect(marked(wordDiff('', 'All new').proposed)).toEqual(['All new']);
  });

  it('marks the whole changed middle of two very long texts', () => {
    const words = (prefix: string) => Array.from({ length: 1200 }, (_, i) => prefix + i).join(' ');
    const d = wordDiff(`Same ${words('a')} end`, `Same ${words('b')} end`);
    expect(marked(d.current)).toEqual([words('a')]);
    expect(joined(d.proposed)).toBe(`Same ${words('b')} end`);
  });
});

describe('how a candidate is worded (#619)', () => {
  it('names where it stands', () => {
    const label = (extra: Partial<ImportCandidateDto>) => candidateState(candidate(extra)).label;
    expect(label({})).toBe('To review');
    expect(label({ decision: 'ACCEPTED' })).toBe('Included');
    expect(label({ decision: 'REJECTED' })).toBe('Excluded');
    expect(label({ unchanged: true })).toBe('Unchanged');
    expect(label({ unchanged: true, decision: 'REJECTED' })).toBe('Excluded');
    expect(label({ decision: 'APPLIED', applyStatus: 'CREATED' })).toBe('Applied');
    // a session an older apply kept leaves the applied ones ACCEPTED
    expect(label({ decision: 'ACCEPTED', applyStatus: 'UPDATED' })).toBe('Applied');
    expect(label({ decision: 'ACCEPTED', applyStatus: 'CONFLICT' })).toBe('Conflict');
    expect(label({ decision: 'ACCEPTED', applyStatus: 'REFUSED' })).toBe('Not allowed');
    expect(label({ decision: 'REJECTED', applyStatus: 'FAILED' })).toBe('Excluded');
  });

  it('still compares one left in conflict, which names its item as the applied one', () => {
    expect(isUpdate(candidate({ decision: 'ACCEPTED', applyStatus: 'CONFLICT', appliedEntityId: 40 }))).toBe(true);
    expect(isUpdate(candidate({ decision: 'APPLIED', applyStatus: 'UPDATED', appliedEntityId: 40 }))).toBe(false);
    expect(isUpdate(candidate({ matchedEntityId: 40, unchanged: true }))).toBe(false);
  });

  it('says where it comes from, by what the import was made from', () => {
    expect(candidateOrigin(candidate(), 'EXTRACT')).toBe('New');
    expect(candidateOrigin(candidate({ matchedEntityId: 4 }), 'EXTRACT')).toBe('Updates existing');
    expect(candidateOrigin(candidate(), 'PROPOSE')).toBe('From your idea');
    expect(candidateOrigin(candidate({ inferred: true }), 'PROPOSE')).toBe('Inferred');
    expect(candidateOrigin(candidate({ entityType: 'SolutionElement', matchedEntityId: 4 }), 'MODEL')).toBe('Already in the project');
  });

  it('calls a document a revision when it repeats something the project has as it is', () => {
    expect(sessionOrigin(session([candidate()]))).toBe('Document import');
    // the first document to name an actor the project already has isn't a revision
    expect(sessionOrigin(session([candidate(), candidate({ matchedEntityId: 4 })]))).toBe('Document import');
    expect(sessionOrigin(session([candidate(), candidate({ matchedEntityId: 4, unchanged: true })]))).toBe('Document revision');
    expect(sessionOrigin(session([candidate({ decision: 'APPLIED', applyStatus: 'CREATED', appliedEntityId: 9 })]))).toBe('Document import');
    expect(sessionOrigin(session([candidate({ decision: 'APPLIED', applyStatus: 'UNCHANGED', appliedEntityId: 9 })]))).toBe('Document revision');
    expect(sessionOrigin(session([], 'PROPOSE'))).toBe('Drafted from an idea');
    expect(sessionOrigin(session([], 'MODEL'))).toBe('Proposed from the requirements');
  });
});
