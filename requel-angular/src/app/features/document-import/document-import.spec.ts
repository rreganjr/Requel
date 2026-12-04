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
import { DocumentImportComponent } from './document-import';
import { DocumentImportService } from '../../core/document-import.service';
import { PermissionService } from '../../core/permission.service';
import { ImportAvailabilityDto, ImportSessionDto } from '../../models/document-import';

const AVAILABLE: ImportAvailabilityDto = { available: true, reason: null, maxUploadBytes: 10_485_760,
  maxTextChars: 200_000, mediaTypes: ['text/plain', 'text/markdown'] };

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

  beforeEach(() => {
    service = {
      availability: vi.fn().mockResolvedValue(AVAILABLE),
      list: vi.fn().mockResolvedValue([SESSION]),
      startText: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 9, status: 'EXTRACTING' } }),
      startFile: vi.fn().mockResolvedValue({ success: true, entity: { ...SESSION, id: 10, status: 'EXTRACTING' } }),
    };
    TestBed.configureTestingModule({
      imports: [DocumentImportComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ name: 'proj1' }) } } },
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
});
