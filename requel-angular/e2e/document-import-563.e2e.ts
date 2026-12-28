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
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, listProjectNames, uploadImportFile } from './fixtures/api-helper';

// #563: the e2e server runs with AI off, so no extraction can run; what this checks is that a
// Word or PDF upload gets as far as the AI check (it is refused because AI is off, not for its
// type), while another type is still refused for its type. Reading and extracting the two formats
// is covered by the readers' unit tests and DocumentImportIT.

const PROJECT_NAME = `e2e-docx-pdf-${Date.now()}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Word and PDF import #563 e2e project');
});

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PROJECT_NAME)) {
      await deleteProject(request, name);
    }
  }
});

test.describe('Import from Word and PDF (#563)', () => {

  test('a .docx and a PDF are accepted up to the AI check; a .pptx is refused for its type', async ({ request, apiErrors }) => {
    apiErrors.expect(400, '/api/commands/StartDocumentImport');
    const docx = await uploadImportFile(request, PROJECT_NAME, {
      name: 'library.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('PK not really a docx'),
    });
    expect(docx.status).toBeGreaterThanOrEqual(400);
    expect(docx.body).toContain('AI is off');

    const pdf = await uploadImportFile(request, PROJECT_NAME, {
      name: 'library.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7'),
    });
    expect(pdf.body).toContain('AI is off');

    const pptx = await uploadImportFile(request, PROJECT_NAME, {
      name: 'deck.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer: Buffer.from('PK'),
    });
    expect(pptx.status).toBeGreaterThanOrEqual(400);
    expect(pptx.body).toContain('.docx, .pdf');
  });
});
