import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ReportRunError, ReportService } from './report.service';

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
});
