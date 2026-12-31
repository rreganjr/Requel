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
import { Router, provideRouter } from '@angular/router';
import { DocumentImportComponent, sessionWaiting } from './document-import';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { ProvenanceService } from '../../core/provenance.service';
import { ImportAvailabilityDto, ImportSessionDto } from '../../models/document-import';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

const AVAILABLE: ImportAvailabilityDto = { available: true, reason: null, maxUploadBytes: 10_485_760,
  maxTextChars: 200_000, mediaTypes: ['text/plain', 'text/markdown',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/pdf'] };

const SESSION: ImportSessionDto = {
  id: 7, projectName: 'proj1', sourceTitle: 'Tool library', fileName: 'library.md', mediaType: 'text/markdown',
  status: 'READY', errorSummary: null, createdBy: 'ron', dateCreated: '2026-12-04T10:00:00Z',
  dateUpdated: '2026-12-04T10:00:00Z', candidateCount: 3, accepted: 1, rejected: 0, pending: 2,
  warnings: [], candidates: [],
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DocumentImportComponent (#503, #619)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let getProjectSources: ReturnType<typeof vi.fn>;
  let canEdit: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<FakeListRoute['follow']>;
  let route: FakeListRoute;

  async function open(query: Record<string, string> = {}) {
    route = new FakeListRoute(query);
    TestBed.configureTestingModule({
      imports: [DocumentImportComponent],
      providers: [
        provideRouter([]),
        route.provider,
        { provide: DocumentImportService, useValue: service },
        { provide: ProvenanceService, useValue: { getProjectSources } },
        { provide: PermissionService, useValue: { canEdit, loadForProject: vi.fn().mockResolvedValue(undefined) } },
      ],
    });
    navigate = route.follow(TestBed.inject(Router));
    const fixture = TestBed.createComponent(DocumentImportComponent);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    };
    await settle();
    const at = <T extends HTMLElement>(id: string) => el.querySelector<T>(`[data-testid="${id}"]`);
    const all = (id: string) => [...el.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
    const click = async (id: string) => { at(id)!.click(); await settle(); };
    const type = async (id: string, value: string) => {
      const field = at<HTMLInputElement>(id)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      await settle();
    };
    const submit = async (id: string) => {
      at<HTMLFormElement>(id)!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };
    const stage = async (name: string, content = '# Library') => {
      const file = new File([content], name);
      fixture.componentInstance.stageFile(file);
      await settle();
      return file;
    };
    const value = (id: string) => at<HTMLInputElement>(id)!.value;
    return { fixture, comp: fixture.componentInstance, el, at, all, click, type, submit, stage, value, settle };
  }

  beforeEach(() => {
    service = {
      availability: vi.fn().mockResolvedValue(AVAILABLE),
      list: vi.fn().mockResolvedValue([SESSION]),
      startText: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 9, status: 'EXTRACTING' } }),
      startFile: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 10, status: 'EXTRACTING' } }),
      startIdea: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 11, status: 'EXTRACTING',
        mode: 'PROPOSE' } }),
    };
    getProjectSources = vi.fn().mockResolvedValue({ sources: [], authority: [] });
    canEdit = vi.fn().mockReturnValue(true);
  });

  describe('Continue a review', () => {
    it('says what each import is waiting for and links to it, in the order the server gives', async () => {
      service['list'].mockResolvedValue([
        { ...SESSION, id: 1, sourceTitle: 'Both', mode: 'PROPOSE' },
        { ...SESSION, id: 2, sourceTitle: 'Included', pending: 0, accepted: 2 },
        { ...SESSION, id: 3, sourceTitle: 'Partly', status: 'APPLIED', pending: 0, accepted: 1, unresolved: 1 },
        { ...SESSION, id: 4, sourceTitle: 'Broken', status: 'FAILED', mode: 'MODEL' },
        { ...SESSION, id: 5, sourceTitle: 'Running', status: 'EXTRACTING' },
      ]);
      const { all, at } = await open();
      const rows = all('import-session-row').map(r => r.querySelector('p')!.textContent!.replace(/\s+/g, ' ').trim());
      expect(rows).toEqual(['Both · Idea draft · 2 to review · 1 to apply', 'Included · Document · 2 to apply',
        'Partly · Document · 1 to resolve', 'Broken · Model · Failed', 'Running · Document · Extracting']);
      const links = all('import-session-link') as HTMLAnchorElement[];
      expect(links.map(a => a.textContent!.trim())).toEqual(['Resume review', 'Apply changes', 'Resume review',
        'See what failed', 'See progress']);
      expect(links[0].getAttribute('href')).toBe('/projects/proj1/imports/1');
      expect(links[0].getAttribute('aria-label')).toBe('Resume review: Both');
      expect(at('import-session-idea')).not.toBeNull();
      expect(at('import-session-model')).not.toBeNull();
      expect(at('import-settled')).toBeNull();
    });

    it('lists an import with nothing left to do apart from the ones waiting (#614)', async () => {
      service['list'].mockResolvedValue([SESSION,
        { ...SESSION, id: 8, sourceTitle: 'Same again', pending: 3, accepted: 0, unchangedPending: 3 }]);
      const { at } = await open();
      expect(at('import-waiting')!.textContent).not.toContain('Same again');
      expect(at('import-settled')!.textContent).toContain('Same again');
      expect(at('import-settled')!.querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/imports/8');
    });

    it('dates the imports that share a title', async () => {
      service['list'].mockResolvedValue([SESSION, { ...SESSION, id: 8 }, { ...SESSION, id: 9, sourceTitle: 'Other' }]);
      const { all } = await open();
      expect(all('import-session-row').map(r => r.textContent!.includes('2026'))).toEqual([true, true, false]);
    });

    it('says so when there is none, and offers a retry when they cannot be read', async () => {
      service['list'].mockResolvedValue([]);
      const none = await open();
      expect(none.at('import-none')).not.toBeNull();
      TestBed.resetTestingModule();
      service['list'].mockRejectedValueOnce(new Error('offline'));
      const failed = await open();
      expect(failed.at('import-error')!.textContent).toContain('Failed to load the imports');
      expect(failed.at('import-none')).toBeNull();
      expect(failed.at('import-start-form')).not.toBeNull();
    });
  });

  describe('the tabs', () => {
    it('opens on a document, and on an idea for mode=idea', async () => {
      const page = await open();
      expect(page.at('import-mode-document')!.getAttribute('aria-selected')).toBe('true');
      expect(page.at('import-start-form')).not.toBeNull();
      expect(service['availability'].mock.calls).toEqual([['proj1', 'EXTRACT']]);
      TestBed.resetTestingModule();
      const idea = await open({ mode: 'idea' });
      expect(idea.at('import-mode-idea')!.getAttribute('aria-selected')).toBe('true');
      expect(idea.at('import-mode-document')!.getAttribute('aria-selected')).toBe('false');
      expect(idea.at('idea-start-form')).not.toBeNull();
      expect(idea.at('import-start-form')).toBeNull();
      TestBed.resetTestingModule();
      expect((await open({ mode: 'document' })).comp.mode()).toBe('EXTRACT');
    });

    it('keeps the selected tab, the form and the URL together, without a history entry', async () => {
      const { click, at } = await open();
      await click('import-mode-idea');
      expect(route.query).toEqual({ mode: 'idea' });
      expect(navigate.mock.calls.at(-1)![1]).toMatchObject({ replaceUrl: true, queryParamsHandling: 'merge' });
      expect(at('import-mode-idea')!.getAttribute('aria-selected')).toBe('true');
      expect(at('idea-start-form')).not.toBeNull();
      await click('import-mode-document');
      expect(route.query).toEqual({});
      expect(at('import-start-form')).not.toBeNull();
    });

    it('follows the URL while it is open', async () => {
      const { at, settle } = await open();
      route.query = { mode: 'idea' };
      await settle();
      expect(at('import-mode-idea')!.getAttribute('aria-selected')).toBe('true');
      expect(at('idea-start-form')).not.toBeNull();
    });

    it('keeps the fields of each form apart', async () => {
      const { click, type, stage, value, at } = await open();
      await stage('policy.md');
      await type('import-title', 'Borrowing policy');
      await click('import-source-paste');
      expect(value('import-title')).toBe('');
      await type('import-title', 'Pasted');
      await type('import-text', 'Tools come back.');
      await click('import-mode-idea');
      expect(value('idea-text')).toBe('');
      expect(value('idea-title')).toBe('');
      await type('idea-text', 'A tool library');
      await click('import-mode-document');
      expect([value('import-title'), value('import-text')]).toEqual(['Pasted', 'Tools come back.']);
      await click('import-source-upload');
      expect(value('import-title')).toBe('Borrowing policy');
      expect(at('staged-file-name')!.textContent).toBe('policy.md');
      await click('import-mode-idea');
      expect(value('idea-text')).toBe('A tool library');
    });

    it('says why one mode is off in its own tab', async () => {
      service['availability'].mockImplementation((_: string, mode: string) => Promise.resolve(mode === 'PROPOSE'
        ? { ...AVAILABLE, available: false, reason: 'Drafting from an idea is switched off.' } : AVAILABLE));
      const { click, at } = await open();
      expect(at('import-unavailable')).toBeNull();
      await click('import-mode-idea');
      expect(at('import-unavailable')!.textContent).toContain('switched off');
      expect(at('idea-start-form')).toBeNull();
      await click('import-mode-document');
      expect(at('import-start-form')).not.toBeNull();
      await click('import-mode-idea');
      expect(service['availability']).toHaveBeenCalledTimes(2);
    });
  });

  describe('from a file', () => {
    it('takes the types the server reads (#563)', async () => {
      const { at } = await open();
      expect(at<HTMLInputElement>('import-file')!.accept).toContain('.docx');
      expect(at<HTMLInputElement>('import-file')!.accept).toContain('application/pdf');
      expect(at('staged-file')!.textContent).toContain('.txt, .md, .docx, .pdf, up to 10 MB.');
    });

    it('sends nothing until Extract requirements, then the file with its title', async () => {
      const { stage, submit, value, at } = await open();
      const file = await stage('Borrowing policy.md');
      expect(at('staged-file-name')!.textContent).toBe('Borrowing policy.md');
      expect(value('import-title')).toBe('Borrowing policy');
      expect(service['startFile']).not.toHaveBeenCalled();
      await submit('import-start-form');
      expect(service['startFile']).toHaveBeenCalledWith('proj1', file, 'Borrowing policy');
      expect(navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 10]);
    });

    it('suggests a new title for another file unless one was typed', async () => {
      const { stage, type, value, submit } = await open();
      await stage('one.md');
      await stage('two.md');
      expect(value('import-title')).toBe('two');
      await type('import-title', 'Policy');
      await stage('three.md');
      expect(value('import-title')).toBe('Policy');
      await type('import-title', '');
      expect(value('import-title')).toBe('');
      const file = await stage('four.md');
      expect(value('import-title')).toBe('four');
      await type('import-title', ' ');
      await submit('import-start-form');
      expect(service['startFile']).toHaveBeenCalledWith('proj1', file, 'four');
    });

    it('keeps the title of a document imported under its whole file name, so a revision matches it', async () => {
      const source = (system: string, externalId: string) => ({ source: { system, externalId } });
      getProjectSources.mockResolvedValue({ sources: [source('document', 'library.md'), source('idea', 'plan.md')] });
      const { stage, value } = await open();
      await stage('library.md');
      expect(value('import-title')).toBe('library.md');
      await stage('plan.md');
      expect(value('import-title')).toBe('plan');
    });

    it('suggests the name without its extension when the earlier documents cannot be read', async () => {
      getProjectSources.mockRejectedValue(new Error('offline'));
      const { stage, value } = await open();
      await stage('library.md');
      expect(value('import-title')).toBe('library');
    });

    it('refuses a file the server would, keeping the one chosen before', async () => {
      const { stage, at } = await open();
      await stage('policy.md');
      await stage('deck.pptx');
      expect(at('import-start-error')!.textContent).toContain("can't read this type of file");
      expect(at('staged-file-name')!.textContent).toBe('policy.md');
      await stage('empty.md', '');
      expect(at('import-start-error')!.textContent).toContain('empty');
      await stage('policy.pdf');
      expect(at('import-start-error')).toBeNull();
    });

    it('asks for a file first', async () => {
      const { submit, at } = await open();
      await submit('import-start-form');
      expect(at('import-start-error')!.textContent).toContain('Choose a file');
      expect(service['startFile']).not.toHaveBeenCalled();
    });
  });

  describe('from pasted text', () => {
    it('needs a title and the text, then opens the review', async () => {
      const { click, type, submit, at } = await open();
      await click('import-source-paste');
      await submit('import-start-form');
      expect(at('import-start-error')!.textContent).toContain('title');
      await type('import-title', ' Tool library ');
      await submit('import-start-form');
      expect(at('import-start-error')!.textContent).toContain("Paste the document's text");
      expect(service['startText']).not.toHaveBeenCalled();
      await type('import-text', '# Library\nTools come back.');
      await submit('import-start-form');
      expect(service['startText']).toHaveBeenCalledWith('proj1', 'Tool library', '# Library\nTools come back.');
      expect(navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 9]);
    });

    it('refuses text over the limit without sending it', async () => {
      service['availability'].mockResolvedValue({ ...AVAILABLE, maxTextChars: 5 });
      const { click, type, submit, at } = await open();
      await click('import-source-paste');
      await type('import-title', 'T');
      await type('import-text', 'too long');
      await submit('import-start-form');
      expect(at('import-start-error')!.textContent).toContain('The limit is 5');
      expect(service['startText']).not.toHaveBeenCalled();
    });
  });

  describe('from an idea (#511)', () => {
    it('drafts it under its first line, or the title given', async () => {
      const { type, submit } = await open({ mode: 'idea' });
      const idea = 'A neighborhood tool library\nMembers borrow tools.';
      await type('idea-text', idea);
      await submit('idea-start-form');
      expect(service['startIdea']).toHaveBeenCalledWith('proj1', 'A neighborhood tool library', idea);
      expect(navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 11]);
      await type('idea-title', 'Library');
      await submit('idea-start-form');
      expect(service['startIdea']).toHaveBeenLastCalledWith('proj1', 'Library', idea);
    });

    it('refuses an empty idea without calling the server', async () => {
      const { type, submit, at } = await open({ mode: 'idea' });
      await type('idea-text', '  ');
      await submit('idea-start-form');
      expect(at('import-start-error')!.textContent).toContain('Describe the idea');
      expect(service['startIdea']).not.toHaveBeenCalled();
    });
  });

  it('keeps every field when a start is refused, and shows why in that form only', async () => {
    service['startIdea'].mockResolvedValue({ success: false, entity: null,
      error: "This project doesn't allow sending its text to an external AI provider." });
    const { type, submit, click, at, value } = await open({ mode: 'idea' });
    await type('idea-text', 'A tool library');
    await type('idea-title', 'Library');
    await submit('idea-start-form');
    expect(at('import-start-error')!.textContent).toContain('external AI provider');
    expect([value('idea-text'), value('idea-title')]).toEqual(['A tool library', 'Library']);
    expect(navigate).not.toHaveBeenCalled();
    await click('import-mode-document');
    expect(at('import-start-error')).toBeNull();
    await click('import-mode-idea');
    expect(at('import-start-error')).not.toBeNull();
  });

  it('starts once however often it is submitted, and recovers from a start that throws', async () => {
    let fail!: (e: Error) => void;
    service['startIdea'].mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    const { type, submit, at, comp, settle } = await open({ mode: 'idea' });
    await type('idea-text', 'A tool library');
    await submit('idea-start-form');
    await submit('idea-start-form');
    expect(service['startIdea']).toHaveBeenCalledTimes(1);
    fail(new Error('offline'));
    await settle();
    expect(at('import-start-error')!.textContent).toContain('could not start');
    expect(comp.starting()).toBe(false);
  });

  it('offers no form when imports are off, or their availability cannot be read', async () => {
    service['availability'].mockResolvedValue({ ...AVAILABLE, available: false,
      reason: "AI is off on this server, so documents can't be imported." });
    const off = await open();
    expect(off.at('import-unavailable')!.textContent).toContain('AI is off');
    expect(off.at('import-start-form')).toBeNull();
    TestBed.resetTestingModule();
    service['availability'].mockRejectedValue(new Error('offline'));
    expect((await open()).at('import-unavailable')!.textContent).toContain('Could not tell');
  });

  it('shows the reviews but no start form to someone who cannot edit the project', async () => {
    canEdit.mockReturnValue(false);
    const { at } = await open();
    expect(at('import-session-link')!.textContent).toContain('Open review');
    expect(at('import-mode')).toBeNull();
    expect(at('import-start-form')).toBeNull();
    expect(at('import-read-only')).not.toBeNull();
  });

  it('has no axe-core violations in any form', async () => {
    const { el, click, stage } = await open();
    await stage('policy.md');
    await expectNoAxeViolations(el);
    await click('import-source-paste');
    await expectNoAxeViolations(el);
    await click('import-mode-idea');
    await expectNoAxeViolations(el);
  });

  it('says nothing for an import with nothing waiting', () => {
    expect(sessionWaiting({ ...SESSION, pending: 0, accepted: 0 })).toBe('');
  });
});
