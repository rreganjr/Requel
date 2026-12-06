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
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { DocumentImportComponent, acceptFor, fileTypes, ideaTitle } from './document-import';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { ImportAvailabilityDto, ImportSessionDto } from '../../models/document-import';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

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

describe('DocumentImportComponent (#503)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let router: Router;

  async function open() {
    const fixture = TestBed.createComponent(DocumentImportComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const q = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    el(fixture).querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  let route: { snapshot: { paramMap: ReturnType<typeof convertToParamMap>;
    queryParamMap: ReturnType<typeof convertToParamMap> } };

  beforeEach(() => {
    route = { snapshot: { paramMap: convertToParamMap({ name: 'proj1' }), queryParamMap: convertToParamMap({}) } };
    service = {
      availability: vi.fn().mockResolvedValue(AVAILABLE),
      list: vi.fn().mockResolvedValue([SESSION]),
      startText: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 9, status: 'EXTRACTING' } }),
      startFile: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 10, status: 'EXTRACTING' } }),
      startIdea: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 11, status: 'EXTRACTING',
        mode: 'PROPOSE' } }),
    };
    TestBed.configureTestingModule({
      imports: [DocumentImportComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: DocumentImportService, useValue: service },
        { provide: PermissionService, useValue: { canEdit: vi.fn().mockReturnValue(true),
          loadForProject: vi.fn().mockResolvedValue(undefined) } },
      ],
    });
  });

  it('lists the imports in progress with their counts', async () => {
    const fixture = await open();
    expect(service['list']).toHaveBeenCalledWith('proj1');
    const row = q(fixture, 'import-session-row')!;
    expect(row.textContent).toContain('Tool library');
    expect(row.textContent).toContain('Ready for review');
    expect(row.textContent).toContain('3 candidates, 1 accepted, 2 to review');
  });

  it('starts from pasted text and opens the review', async () => {
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.title = ' Tool library ';
    comp.text = '# Library\nTools come back.';
    await comp.startText();
    expect(service['startText']).toHaveBeenCalledWith('proj1', 'Tool library', '# Library\nTools come back.');
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 9]);
  });

  it('starts from a file, with the title when given', async () => {
    const fixture = await open();
    const file = new File(['# Library'], 'library.md', { type: 'text/markdown' });
    await fixture.componentInstance.startFile(file);
    expect(service['startFile']).toHaveBeenCalledWith('proj1', file, '');
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 10]);
  });

  it('shows why a start was refused', async () => {
    service['startText'].mockResolvedValue({ success: false, entity: null,
      error: "This project doesn't allow sending its text to an external AI provider." });
    const fixture = await open();
    const comp = fixture.componentInstance;
    comp.title = 'T';
    comp.text = 'x';
    await comp.startText();
    fixture.detectChanges();
    expect(q(fixture, 'import-start-error')!.textContent).toContain('external AI provider');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('says why imports are off and offers no form', async () => {
    service['availability'].mockResolvedValue({ ...AVAILABLE, available: false,
      reason: "AI is off on this server, so documents can't be imported." });
    const fixture = await open();
    expect(q(fixture, 'import-unavailable')!.textContent).toContain('AI is off');
    expect(q(fixture, 'import-start-form')).toBeNull();
  });

  describe('#563 file types', () => {
    it('accepts the types the server reads, by extension and media type, and lists them', async () => {
      const fixture = await open();
      const input = q(fixture, 'import-file') as HTMLInputElement;
      expect(input.accept).toContain('.docx');
      expect(input.accept).toContain('application/pdf');
      expect(q(fixture, 'import-file-types')!.textContent).toContain('.txt, .md, .docx, .pdf');
      expect(q(fixture, 'import-file-types')!.textContent).toContain('10 MB');
    });

    it('maps media types to extensions, ignoring unknown ones', () => {
      expect(acceptFor(['text/markdown', 'application/x-other']))
        .toBe('.md,.markdown,text/markdown,application/x-other');
      expect(fileTypes(['application/pdf', 'application/x-other'])).toBe('.pdf');
    });
  });

  describe('#511 drafting from an idea', () => {
    afterEach(() => history.replaceState(null, ''));

    it('switches to the idea form, asks for the proposal availability and drafts with the first line as title', async () => {
      const fixture = await open();
      const comp = fixture.componentInstance;
      expect(q(fixture, 'import-mode-document')!.getAttribute('aria-pressed')).toBe('true');
      (q(fixture, 'import-mode-idea') as HTMLButtonElement).click();
      await flush();
      fixture.detectChanges();
      expect(service['availability']).toHaveBeenCalledWith('proj1', 'PROPOSE');
      expect(q(fixture, 'idea-start-form')).not.toBeNull();
      expect(q(fixture, 'import-mode-idea')!.getAttribute('aria-pressed')).toBe('true');
      expect(q(fixture, 'import-start-form')).toBeNull();
      expect(q(fixture, 'import-upload')).toBeNull();

      comp.text = 'A neighborhood tool library\nMembers borrow tools.';
      await comp.startIdea();
      expect(service['startIdea']).toHaveBeenCalledWith('proj1', 'A neighborhood tool library',
        'A neighborhood tool library\nMembers borrow tools.');
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'imports', 11]);
    });

    it('opens in idea mode with the idea and the reason the wizard handed over', async () => {
      route.snapshot.queryParamMap = convertToParamMap({ mode: 'idea' });
      history.replaceState({ idea: 'A tool library', error: 'The draft could not start.' }, '');
      const fixture = await open();
      expect(fixture.componentInstance.mode()).toBe('PROPOSE');
      expect(fixture.componentInstance.text).toBe('A tool library');
      expect(q(fixture, 'import-start-error')!.textContent).toContain('could not start');
    });

    it('says why drafting is off for the idea mode only', async () => {
      service['availability'].mockImplementation((_: string, mode: string) => Promise.resolve(mode === 'PROPOSE'
        ? { ...AVAILABLE, available: false, reason: 'Drafting from an idea is switched off.' } : AVAILABLE));
      const fixture = await open();
      expect(q(fixture, 'import-start-form')).not.toBeNull();
      fixture.componentInstance.setMode('PROPOSE');
      await flush();
      fixture.detectChanges();
      expect(q(fixture, 'import-unavailable')!.textContent).toContain('switched off');
      fixture.componentInstance.setMode('EXTRACT');
      fixture.detectChanges();
      expect(q(fixture, 'import-start-form')).not.toBeNull();
      expect(service['availability']).toHaveBeenCalledTimes(2);
    });

    it('has no axe-core violations in either mode', async () => {
      const fixture = await open();
      await expectNoAxeViolations(el(fixture));
      fixture.componentInstance.setMode('PROPOSE');
      await flush();
      fixture.detectChanges();
      await expectNoAxeViolations(el(fixture));
    });

    it('refuses an empty idea without calling the server', async () => {
      const fixture = await open();
      fixture.componentInstance.setMode('PROPOSE');
      fixture.componentInstance.text = '  ';
      await fixture.componentInstance.startIdea();
      expect(service['startIdea']).not.toHaveBeenCalled();
      expect(fixture.componentInstance.startError()).toContain('Describe the idea');
    });

    it('marks an idea session in the list', async () => {
      service['list'].mockResolvedValue([{ ...SESSION, mode: 'PROPOSE' }]);
      const fixture = await open();
      expect(q(fixture, 'import-session-idea')).not.toBeNull();
    });

    it('titles an untitled idea with its first line, cut at a word', () => {
      expect(ideaTitle('  Short idea \nmore')).toBe('Short idea');
      expect(ideaTitle('word '.repeat(30), 20)).toBe('word word word word…');
      expect(ideaTitle('')).toBe('');
    });
  });
});
