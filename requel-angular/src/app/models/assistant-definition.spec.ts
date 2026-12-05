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
import { isImportKind, kindLabel } from './assistant-definition';

describe('assistant definition kinds', () => {
  it('labels each kind as the Assistants panel heads it', () => {
    expect(kindLabel('REVIEW')).toBe('AI review');
    expect(kindLabel('POLICY')).toBe('Policies');
    expect(kindLabel('CORPUS')).toBe('Corpus analysis');
    expect(kindLabel('EXTRACT')).toBe('Document import');
    expect(kindLabel('PROPOSE')).toBe('Drafting from an idea');
  });

  it('treats extraction and #511 proposal as the kinds that run on an import session', () => {
    expect(isImportKind('EXTRACT')).toBe(true);
    expect(isImportKind('PROPOSE')).toBe(true);
    expect(isImportKind('REVIEW')).toBe(false);
  });
});
