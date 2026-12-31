import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PermissionService } from '../../core/permission.service';
import { GeneratedReport, ReportRunError, ReportService } from '../../core/report.service';
import { ReportGeneratorDto } from '../../models/report';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ReportListComponent } from './report-list';

const report = (id: number, name: string, over: Partial<ReportGeneratorDto> = {}): ReportGeneratorDto =>
  ({ id, version: 0, name, text: null, createdBy: 'admin', entityKey: `RP-00000${id}`, ...over });
const HTML = report(1, 'Our specification', { builtinKey: 'project-html' });
const GHERKIN = report(2, 'Gherkin Features', { builtinKey: 'gherkin', parameters: ['tag'] });
const CUSTOM = report(3, 'Board pack', { createdBy: 'nina', parameters: [] });
const FILE: GeneratedReport = { blob: new Blob(['x']), fileName: 'Board_pack.csv' };

describe('ReportListComponent', () => {
  const service = { listReports: vi.fn(), generate: vi.fn(), save: vi.fn() };
  const loadForProject = vi.fn();
  let canEdit: boolean;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    canEdit = true;
    service.listReports.mockReset().mockResolvedValue([HTML, GHERKIN, CUSTOM]);
    service.generate.mockReset().mockResolvedValue(FILE);
    service.save.mockReset();
    loadForProject.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'projects/:name/reports', component: ReportListComponent }, { path: '**', children: [] }]),
      { provide: ReportService, useValue: service },
      { provide: PermissionService, useValue: { loadForProject, canEdit: (type: string) => canEdit && type === 'ReportGenerator' } }] });
  });

  async function settle() {
    for (let i = 0; i < 2; i++) {
      await harness.fixture.whenStable();
      await new Promise(r => setTimeout(r));
      harness.detectChanges();
    }
  }
  async function open(url = '/projects/Harbor%20Transit/reports') {
    harness = await RouterTestingHarness.create(url);
    await settle();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const find = (testid: string, within: HTMLElement = document.body) => within.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const row = (name: string) => [...el().querySelectorAll<HTMLElement>('[data-testid="report-list-row"]')].find(r => r.textContent!.includes(name))!;
  const names = () => [...el().querySelectorAll('[data-testid="report-list-name"]')].map(n => n.textContent!.trim());
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim();
  async function press(testid: string, within?: HTMLElement) {
    find(testid, within)!.querySelector('button')!.click();
    await settle();
  }

  it('lists each report with what it is and the file it gives, by its bundled key (#636)', async () => {
    await open();
    expect(service.listReports).toHaveBeenCalledExactlyOnceWith('Harbor Transit');
    expect(text(el().querySelector('h1'))).toBe('Reports');
    expect(names()).toEqual(['Board pack', 'Gherkin Features', 'Our specification']);
    // Renamed, and still known for what it is.
    expect(text(row('Our specification'))).toContain('A browsable specification of the project.');
    expect(['Our specification', 'Gherkin Features', 'Board pack'].map(n => text(find('report-list-type', row(n)))))
      .toEqual(['.html', '.feature', 'Template-defined']);
    expect(['Our specification', 'Gherkin Features'].map(n => text(find('report-list-run', row(n))))).toEqual(['Run & download', 'Configure run']);
    expect(text(find('report-list-count'))).toBe('3 reports');
    await expectNoAxeViolations(el());
  });

  it('filters by what it shows, and by who made it', async () => {
    await open();
    for (const [q, expected] of [['nina', ['Board pack']], ['browsable', ['Our specification']], ['.feature', ['Gherkin Features']]] as const) {
      await harness.navigateByUrl(`/projects/Harbor%20Transit/reports?q=${q}`);
      await settle();
      expect(names(), q).toEqual(expected);
    }
  });

  it('Run & download generates once and saves the file', async () => {
    await open();
    await press('report-list-run', row('Board pack'));
    expect(service.generate).toHaveBeenCalledExactlyOnceWith('Harbor Transit', expect.objectContaining({ id: 3, name: 'Board pack' }));
    expect(service.save).toHaveBeenCalledExactlyOnceWith(FILE);
    expect(find('report-run-drawer')).toBeNull();
  });

  it("two reports can run at once, a report can't run twice, and each says why it failed in its own row", async () => {
    let answer!: (file: GeneratedReport) => void;
    service.listReports.mockResolvedValue([HTML, CUSTOM]);
    service.generate.mockReturnValueOnce(new Promise(r => { answer = r; }))
      .mockRejectedValueOnce(new ReportRunError(422, 'Report "Our specification" failed: The report references step STP_9.'));
    await open();
    await press('report-list-run', row('Board pack'));
    find('report-list-run', row('Board pack'))!.querySelector('button')!.click();
    await press('report-list-run', row('Our specification'));
    expect(service.generate).toHaveBeenCalledTimes(2);
    expect(text(find('report-list-run-error', row('Our specification')))).toBe('Report generation failed. The report references step STP_9.');
    expect(find('report-list-run-error', row('Board pack'))).toBeNull();
    answer(FILE);
    await settle();
    expect(service.save).toHaveBeenCalledTimes(1);
    // Running it again clears what it said.
    await press('report-list-run', row('Our specification'));
    expect(find('report-list-run-error')).toBeNull();
  });

  it('Configure run opens the drawer instead', async () => {
    await open();
    await press('report-list-run', row('Gherkin Features'));
    expect(service.generate).not.toHaveBeenCalled();
    expect(text(find('report-run-name'))).toBe('Gherkin Features');
    await press('report-run-cancel');
    expect(find('report-run-drawer')).toBeNull();
  });

  it('leaving for another project drops the drawer, the errors and a file still on its way', async () => {
    let answer!: (file: GeneratedReport) => void;
    service.generate.mockReturnValueOnce(new Promise(r => { answer = r; }));
    await open();
    await press('report-list-run', row('Board pack'));
    await press('report-list-run', row('Gherkin Features'));
    await harness.navigateByUrl('/projects/Other/reports');
    await settle();
    answer(FILE);
    await settle();
    expect(service.save).not.toHaveBeenCalled();
    expect(find('report-run-drawer')).toBeNull();
    expect(find('report-list-run', row('Board pack'))!.querySelector('button')!.disabled).toBe(false);
  });

  it.each([['/projects/Harbor%20Transit/goals', 1], ['/projects/Other/goals', 0], ['/', 0]])(
    'a file ready after the page was left for %s is saved %d times', async (url, saved) => {
      let answer!: (file: GeneratedReport) => void;
      service.generate.mockReturnValueOnce(new Promise(r => { answer = r; }));
      await open();
      await press('report-list-run', row('Board pack'));
      await harness.navigateByUrl(url);
      answer(FILE);
      await new Promise(r => setTimeout(r));
      expect(service.save).toHaveBeenCalledTimes(saved);
    });

  it('shows that it is loading in the next project, not that it has no reports or the last failure', async () => {
    service.listReports.mockRejectedValueOnce(new Error('offline'));
    await open();
    expect(find('report-list-error')).not.toBeNull();
    let permitted!: () => void;
    loadForProject.mockReturnValueOnce(new Promise<void>(r => { permitted = r; }));
    await harness.navigateByUrl('/projects/Other/reports');
    harness.detectChanges();
    expect(find('report-list-error')).toBeNull();
    expect(find('report-list-empty')).toBeNull();
    expect(text(el())).toContain('Loading reports');
    permitted();
    await settle();
    expect(names()).toHaveLength(3);
  });

  it("opens a report's template from its name or its menu, by its key, and comes back to the list as it was, on its row", async () => {
    await open('/projects/Harbor%20Transit/reports?q=board');
    await press('report-list-menu', row('Board pack'));
    const link = document.querySelector<HTMLAnchorElement>('[role="menuitem"] a')!;
    expect(text(link)).toBe('Edit template');
    expect(link.getAttribute('href')).toBe('/projects/Harbor%20Transit/reports/RP-000003');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    link.click();
    await settle();
    expect(navigate.mock.lastCall![1]).toEqual(expect.objectContaining({ state: { listUrl: '/projects/Harbor%20Transit/reports?q=board' } }));
    await TestBed.inject(Router).navigateByUrl('/projects/Harbor%20Transit/reports?q=board', { state: { returning: true } });
    await settle();
    expect(document.activeElement).toBe(find('report-list-name'));
    expect(document.activeElement!.getAttribute('href')).toBe('/projects/Harbor%20Transit/reports/RP-000003');
  });

  it('someone who can only read the project runs reports and views templates, and adds none', async () => {
    canEdit = false;
    await open();
    expect(find('report-list-new')).toBeNull();
    await press('report-list-menu', row('Board pack'));
    expect(text(document.querySelector('[role="menuitem"]'))).toBe('View template');
    await press('report-list-run', row('Board pack'));
    expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('New report template opens the editor', async () => {
    await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await press('report-list-new');
    expect(navigate).toHaveBeenCalledWith(['/projects', 'Harbor Transit', 'reports', 'new'],
      { state: { listUrl: '/projects/Harbor%20Transit/reports' } });
  });

  it('tells no reports from a failed load, which can be tried again', async () => {
    service.listReports.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
    await open();
    expect(text(find('report-list-error'))).toContain('Failed to load the reports.');
    find('report-list-error')!.querySelector('button')!.click();
    await settle();
    expect(text(find('report-list-empty'))).toContain('No reports yet');
  });
});
