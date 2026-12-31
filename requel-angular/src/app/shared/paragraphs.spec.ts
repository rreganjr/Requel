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
import { paragraphsOf } from './paragraphs';

describe('paragraphsOf', () => {
  it('ends a paragraph at a blank line, and keeps the line breaks and indents in it', () => {
    expect(paragraphsOf('One.\n\nTwo:\n  - a\n  - b\n \t\n\nThree.')).toEqual(['One.', 'Two:\n  - a\n  - b', 'Three.']);
  });

  it('reads Windows line ends the same way', () => {
    expect(paragraphsOf('One.\r\n\r\nTwo.')).toEqual(['One.', 'Two.']);
  });

  it('has none for a text that is empty, blank or missing', () => {
    for (const text of ['', ' \n\n ', null, undefined]) expect(paragraphsOf(text)).toEqual([]);
  });
});
