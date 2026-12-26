import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ReportRunError, ReportService, runFailure } from './report.service';

describe('ReportService', () => {
  let service: ReportService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ReportService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('listReports() sends GET to the project reports endpoint', async () => {
    const promise = service.listReports('My Project');
    const req = httpMock.expectOne('/api/projects/My%20Project/reports');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'Summary Report', text: '<xsl:stylesheet/>' }]);
    const result = await promise;
    expect(result[0].name).toBe('Summary Report');
  });

  it('getReport() sends GET to the individual report endpoint', async () => {
    const promise = service.getReport('My Project', 2);
    const req = httpMock.expectOne('/api/projects/My%20Project/reports/2');
    req.flush({ id: 2, name: 'Detail Report', text: '<xsl:stylesheet/>' });
    const result = await promise;
    expect(result.id).toBe(2);
  });

  it('saveReport() dispatches EditReportGenerator command', async () => {
    const promise = service.saveReport('My Project', null, 'New Report', '<xsl/>');
    const req = httpMock.expectOne('/api/commands/EditReportGenerator');
    expect(req.request.body).toMatchObject({ projectName: 'My Project', name: 'New Report' });
    req.flush({ success: true, entityType: 'EditReportGenerator', entity: null, error: null, violations: null });
    const result = await promise;
    expect(result.success).toBe(true);
  });

  it('fileName() takes the server\'s Content-Disposition name (#275)', () => {
    expect(ReportService.fileName('attachment; filename="Ticket__Markdown_.md"', 'Ticket (Markdown)'))
      .toBe('Ticket__Markdown_.md');
    expect(ReportService.fileName(null, 'HTML Specification')).toBe('HTML_Specification.html');
  });

  it('failureMessage() returns the server\'s message for a failed run (#275)', async () => {
    const failed = new Response(JSON.stringify({
      error: 'REPORT_FAILED',
      message: 'Report "Broken" failed: The report references step STP_9, which is not in the project.'
    }), { status: 422, headers: { 'Content-Type': 'application/json' } });
    expect(await ReportService.failureMessage(failed))
      .toBe('Report "Broken" failed: The report references step STP_9, which is not in the project.');
    expect(await ReportService.failureMessage(new Response('boom', { status: 500 }))).toBeNull();
  });

  it('ReportRunError keeps the status and whether the server gave a reason (#275)', () => {
    const withReason = new ReportRunError(422, 'Report "X" failed: no goal named Blocking check');
    expect(withReason.serverMessage).toBe('Report "X" failed: no goal named Blocking check');
    const bare = new ReportRunError(500, null);
    expect(bare.serverMessage).toBeNull();
    expect(bare.message).toBe('Report generation failed: 500');
  });

  it('deleteReport() dispatches DeleteReportGenerator command', async () => {
    const promise = service.deleteReport('My Project', 3);
    const req = httpMock.expectOne('/api/commands/DeleteReportGenerator');
    expect(req.request.body).toMatchObject({ projectName: 'My Project', reportId: 3 });
    req.flush({ success: true, entityType: 'DeleteReportGenerator', entity: null, error: null, violations: null });
    const result = await promise;
    expect(result.success).toBe(true);
  });

  // #496: the generator's parameters go on the run URL; blank ones are left off.
  it('query encodes the non-blank parameters', () => {
    expect(ReportService.query({})).toBe('');
    expect(ReportService.query({ tag: '  ' })).toBe('');
    expect(ReportService.query({ tag: ' smoke test ', lang: 'en&x' })).toBe('?tag=smoke+test&lang=en%26x');
  });

  describe('generate() (#636)', () => {
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
    const answer = (response: Response) => {
      const fetch = vi.fn().mockResolvedValue(response);
      vi.stubGlobal('fetch', fetch);
      return fetch;
    };

    it('gives back the file under the name the server gave it, and downloads nothing', async () => {
      const fetch = answer(new Response('Feature: Tap', { headers: { 'Content-Disposition': 'attachment; filename="Gherkin_Features.feature"' } }));
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const report = await service.generate('Harbor Transit', { id: 5, name: 'Gherkin Features' }, { tag: ' fare ', other: ' ' });
      expect(fetch.mock.calls[0][0]).toBe('/api/projects/Harbor%20Transit/reports/5/run?tag=fare');
      expect(report.fileName).toBe('Gherkin_Features.feature');
      expect(report.blob.size).toBe('Feature: Tap'.length);
      expect(click).not.toHaveBeenCalled();
    });

    it('save() downloads that file, as often as it is asked, without another run', async () => {
      const fetch = answer(new Response('x'));
      const names: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
      const report = await service.generate('P', { id: 5, name: 'My report' });
      service.save(report);
      service.save(report);
      expect(names).toEqual(['My_report.html', 'My_report.html']);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('fails with the reason the server gave', async () => {
      answer(new Response(JSON.stringify({ message: 'Report "X" failed: no goal named Y' }), { status: 422 }));
      await expect(service.generate('P', { id: 5, name: 'X' })).rejects.toMatchObject({ status: 422, serverMessage: 'Report "X" failed: no goal named Y' });
    });
  });

  it('runFailure() says why a run failed, or that nothing said why (#636)', () => {
    expect(runFailure(new ReportRunError(422, 'Report "X (2)" failed: no goal named Y'), 'X (2)')).toBe('no goal named Y');
    expect(runFailure(new ReportRunError(400, 'The parameter tag must be given once.'), 'X')).toBe('The parameter tag must be given once.');
    expect(runFailure(new ReportRunError(500, null), 'X')).toContain("didn't say why");
    expect(runFailure(new TypeError('Failed to fetch'), 'X')).toContain("didn't get an answer");
  });
});
