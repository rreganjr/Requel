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
import { acceptFor, detailsFromIdea, fileProblem, fileTypes, ideaTitle, titleFromFile } from './import-source';

const LIMITS = { available: true, reason: null, maxUploadBytes: 1_572_864, maxTextChars: 100,
  mediaTypes: ['text/markdown', 'application/pdf'] };

function fileOf(name: string, size: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('import-source', () => {
  it('maps media types to extensions, ignoring unknown ones (#563)', () => {
    expect(acceptFor(['text/markdown', 'application/x-other'])).toBe('.md,.markdown,text/markdown,application/x-other');
    expect(fileTypes(['application/pdf', 'application/x-other'])).toBe('.pdf');
  });

  it('titles an untitled idea with its first line that has text, cut at a word (#511)', () => {
    expect(ideaTitle('  Short idea \nmore')).toBe('Short idea');
    expect(ideaTitle('\n\n  \nTool library\nmore')).toBe('Tool library');
    expect(ideaTitle('word '.repeat(30), 20)).toBe('word word word word…');
    expect(ideaTitle('x'.repeat(30), 20)).toBe('x'.repeat(19) + '…');
    expect(ideaTitle('')).toBe('');
  });

  it('titles a file with its name, without the extension', () => {
    expect(titleFromFile('Borrowing policy.md')).toBe('Borrowing policy');
    expect(titleFromFile('spec.v2.pdf')).toBe('spec.v2');
    expect(titleFromFile('README')).toBe('README');
    expect(titleFromFile('.md')).toBe('.md');
    expect(titleFromFile('a'.repeat(300) + '.pdf').length).toBeLessThanOrEqual(255);
  });

  describe('detailsFromIdea', () => {
    it('takes the first line as the name and the rest as the description', () => {
      expect(detailsFromIdea('Tool library\r\n\r\nNeighbors borrow tools.\nVolunteers help.'))
        .toEqual({ name: 'Tool library', description: 'Neighbors borrow tools.\nVolunteers help.' });
      expect(detailsFromIdea('\n  Tool library  \n\nNeighbors borrow tools.'))
        .toEqual({ name: 'Tool library', description: 'Neighbors borrow tools.' });
    });

    it('keeps a one-line idea as the description too', () => {
      expect(detailsFromIdea('A tool library')).toEqual({ name: 'A tool library', description: 'A tool library' });
      expect(detailsFromIdea('  ')).toEqual({ name: '', description: '' });
    });

    it('keeps the whole idea when its first line is too long to be the name', () => {
      const idea = 'word '.repeat(80).trim() + '\nMore.';
      const { name, description } = detailsFromIdea(idea);
      expect(name.length).toBeLessThanOrEqual(255);
      expect(name.endsWith('…')).toBe(true);
      expect(description).toBe(idea);
    });
  });

  it('says why the server would refuse a file, and nothing when it would take it', () => {
    expect(fileProblem(fileOf('a.MD', 10), LIMITS)).toBeNull();
    expect(fileProblem(fileOf('a.pdf', 1_572_864), LIMITS)).toBeNull();
    expect(fileProblem(fileOf('a.pptx', 10), LIMITS)).toContain('.md, .pdf');
    expect(fileProblem(fileOf('a.md', 0), LIMITS)).toBe('The file is empty.');
    expect(fileProblem(fileOf('a.md', 1_572_865), LIMITS)).toBe('The file is too large. The limit is 1.5 MB.');
  });
});
