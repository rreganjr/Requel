import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ReportListComponent } from './report-list';
import { ReportRunError, ReportService } from '../../core/report.service';
import { PermissionService } from '../../core/permission.service';

const MOCK_REPORTS = [
  { id: 40, version: 0, name: 'Requirements Spec', text: null, createdBy: 'alice' },
  { id: 41, version: 0, name: 'Actor Catalog', text: null, createdBy: 'bob' }
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ReportListComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let reportServiceMock: { listReports: ReturnType<typeof vi.fn>; downloadReport: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ReportListComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));

    reportServiceMock = {
      listReports: vi.fn().mockResolvedValue(MOCK_REPORTS),
      downloadReport: vi.fn().mockResolvedValue(undefined)
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true)
    };

    TestBed.configureTestingModule({
      imports: [ReportListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: new BehaviorSubject(convertToParamMap({})).asObservable() } },
        { provide: ReportService, useValue: reportServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock }
      ]
    });
    fixture = TestBed.createComponent(ReportListComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('reports() populated from reportService.listReports on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(reportServiceMock.listReports).toHaveBeenCalledWith('proj1');
    expect(comp.reports().length).toBe(2);
    expect(comp.reports()[0].name).toBe('Requirements Spec');
    expect(comp.loading()).toBe(false);
  });

  it('canEdit() reflects permissionService.canEdit("ReportGenerator")', async () => {
    fixture.detectChanges();
    await flush();
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('ReportGenerator');
    expect(comp.canEdit()).toBe(true);
  });

  it('onEdit navigates to report editor', async () => {
    fixture.detectChanges();
    await flush();
    comp.onEdit(MOCK_REPORTS[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'reports', 40],
      { state: { listUrl: '/projects/proj1/reports' } });
  });

  it('onNew navigates to new report', async () => {
    fixture.detectChanges();
    await flush();
    comp.onNew();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'reports', 'new'],
      { state: { listUrl: '/projects/proj1/reports' } });
  });

  it('errorMessage set when listReports throws', async () => {
    reportServiceMock.listReports.mockRejectedValue(new Error('Network error'));
    fixture.detectChanges();
    await flush();
    expect(comp.loadError()).toBe('Failed to load documents.');
    expect(comp.loading()).toBe(false);
  });

  it('name is a real link and the row is intentionally not click-navigable (issue #129)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    // AC #2 - the document name cell is a real link to the report editor route
    const link = el.querySelector('tbody tr.dt-row a.rq-item-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent?.trim()).toBe('Actor Catalog');
    expect(link.getAttribute('href')).toBe('/projects/proj1/reports/41');

    // AC #3 - this page opts out of whole-row click ([rowClickable]="false");
    // the name link and the row Edit/Run actions are the only nav paths.
    const row = el.querySelector('tbody tr.dt-row') as HTMLElement;
    expect(row.classList.contains('dt-row--clickable')).toBe(false);
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(router.navigate).not.toHaveBeenCalled();
  });

  // #496: a generator with no parameters runs at once.
  it('onRun downloads at once when the generator takes no parameters', async () => {
    fixture.detectChanges();
    await flush();
    await comp.onRun(MOCK_REPORTS[0]);
    expect(reportServiceMock.downloadReport).toHaveBeenCalledWith('proj1', 40, 'Requirements Spec', {});
    expect(comp.paramsFor()).toBeNull();
  });

  // #496: one with parameters asks for them, then runs with what was typed.
  it('onRun asks for the parameters, then runs with them', async () => {
    const gherkin = { id: 42, version: 0, name: 'Gherkin Features', text: null, createdBy: 'admin',
      builtinKey: 'gherkin', parameters: ['tag'] };
    fixture.detectChanges();
    await flush();
    await comp.onRun(gherkin);
    expect(reportServiceMock.downloadReport).not.toHaveBeenCalled();
    expect(comp.paramsFor()).toBe(gherkin);
    fixture.detectChanges();
    await flush();
    const input = document.body.querySelector('[data-testid="report-run-param-tag"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    comp.setParam('tag', 'smoke');
    await comp.runWithParams();
    expect(reportServiceMock.downloadReport).toHaveBeenCalledWith('proj1', 42, 'Gherkin Features', { tag: 'smoke' });
    expect(comp.paramsFor()).toBeNull();
  });

  it('closing the parameter dialog runs nothing', async () => {
    fixture.detectChanges();
    await flush();
    await comp.onRun({ ...MOCK_REPORTS[0], parameters: ['tag'] });
    comp.closeParams();
    await comp.runWithParams();
    expect(reportServiceMock.downloadReport).not.toHaveBeenCalled();
  });

  it('a failed run shows the server reason', async () => {
    reportServiceMock.downloadReport.mockRejectedValue(new ReportRunError(400, 'it takes none.'));
    fixture.detectChanges();
    await flush();
    await comp.onRun(MOCK_REPORTS[0]);
    expect(comp.errorMessage()).toBe('it takes none.');
    expect(comp.runningId()).toBeNull();
  });
});
