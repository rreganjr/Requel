import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { MessageService } from '@openng/optimus-ui/api';
import { ReportEditorComponent } from './report-editor';
import { ReportRunError, ReportService } from '../../core/report.service';
import { PermissionService } from '../../core/permission.service';

const MOCK_REPORT = {
  id: 7, version: 0, name: 'Requirements Doc', text: '<xsl:stylesheet>...</xsl:stylesheet>'
};

const FILE = { blob: new Blob(['x']), fileName: 'Requirements_Doc.html' };

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ReportEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let reportServiceMock: {
    getReport: ReturnType<typeof vi.fn>;
    saveReport: ReturnType<typeof vi.fn>;
    deleteReport: ReturnType<typeof vi.fn>;
    generate: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ReportEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', reportId: 'new' }));

    reportServiceMock = {
      getReport: vi.fn().mockResolvedValue(MOCK_REPORT),
      saveReport: vi.fn().mockResolvedValue({ success: true, entity: MOCK_REPORT }),
      deleteReport: vi.fn().mockResolvedValue({ success: true }),
      generate: vi.fn().mockResolvedValue(FILE),
      save: vi.fn()
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true)
    };

    TestBed.configureTestingModule({
      imports: [ReportEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: ReportService, useValue: reportServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(ReportEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  function fill(name: string, text = ''): void {
    comp.form.setValue({ name, text });
    comp.form.markAsDirty();
  }

  it('isNew() is true when reportId param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
    expect(comp.reportId()).toBeNull();
  });

  it('loadReport populates reportName() and reportId()', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
    fixture.detectChanges();
    await flush();
    expect(reportServiceMock.getReport).toHaveBeenCalledWith('proj1', 7);
    expect(comp.reportName()).toBe('Requirements Doc');
    expect(comp.reportId()).toBe(7);
    expect(comp.form.controls.name.value).toBe('Requirements Doc');
  });

  it('#648: opens by key, shows it, and saves to the id', async () => {
    reportServiceMock.getReport.mockResolvedValue({ ...MOCK_REPORT, entityKey: 'RP-7Q2K9M' });
    paramMap$.next(convertToParamMap({ name: 'proj1', reportId: 'RP-7Q2K9M' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(reportServiceMock.getReport).toHaveBeenLastCalledWith('proj1', 'RP-7Q2K9M');
    expect(comp.reportId()).toBe(7);
    expect(fixture.nativeElement.querySelector('[data-testid="report-editor-key-value"]').textContent)
      .toContain('RP-7Q2K9M');
    fill('Renamed');
    await comp.onSave();
    expect(reportServiceMock.saveReport).toHaveBeenCalledWith('proj1', 7, 'Renamed', '');
    expect(reportServiceMock.getReport).toHaveBeenLastCalledWith('proj1', 7);
  });

  it('#648: a new report goes to its key once saved', async () => {
    reportServiceMock.saveReport.mockResolvedValue({ success: true, entity: { ...MOCK_REPORT, entityKey: 'RP-7Q2K9M' } });
    fixture.detectChanges();
    await flush();
    fill('My Template');
    await comp.onSave();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'reports', 'RP-7Q2K9M'], { replaceUrl: true });
  });

  it('#648: shows the not-found state for a 404 and for an address that names nothing', async () => {
    reportServiceMock.getReport.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    const el = fixture.nativeElement as HTMLElement;
    for (const reportId of ['RP-000000', 'abc']) {
      reportServiceMock.getReport.mockClear();
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(el.querySelector('h1')!.textContent).toContain('Report not found');
      expect(el.querySelector('[data-testid="report-editor-not-found-list"]')!.getAttribute('href'))
        .toBe('/projects/proj1/reports');
      expect(el.querySelector('[data-testid="report-run"]')).toBeNull();
    }
    expect(reportServiceMock.getReport).not.toHaveBeenCalled();
  });

  it('onSave calls reportService.saveReport with name and text', async () => {
    fixture.detectChanges();
    await flush();
    fill('My Template', '<xsl:stylesheet/>');
    await comp.onSave();
    expect(reportServiceMock.saveReport).toHaveBeenCalledWith(
      'proj1', null, 'My Template', '<xsl:stylesheet/>'
    );
  });

  // #636: the editor runs reports as the list does.
  describe('running the saved template (#636)', () => {
    const el = () => fixture.nativeElement as HTMLElement;
    const find = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    async function open(over = {}): Promise<void> {
      reportServiceMock.getReport.mockResolvedValue({ ...MOCK_REPORT, ...over });
      document.body.appendChild(el());
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    }
    async function run(): Promise<void> {
      find('report-run')!.querySelector('button')!.click();
      await flush();
      fixture.detectChanges();
    }
    afterEach(() => el().remove());

    it('downloads a report without parameters at once, and leaves unsaved edits as they are', async () => {
      await open();
      expect(find('report-run')!.textContent).toContain('Run & download');
      expect(find('report-saved-note')).toBeNull();
      fill('Not saved yet', '<xsl:edited/>');
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(find('report-saved-note')!.textContent).toContain('uses the saved template');
      await run();
      expect(reportServiceMock.generate).toHaveBeenCalledExactlyOnceWith('proj1', expect.objectContaining({ id: 7, name: 'Requirements Doc' }));
      expect(reportServiceMock.save).toHaveBeenCalledExactlyOnceWith(FILE);
      expect(comp.form.getRawValue()).toEqual({ name: 'Not saved yet', text: '<xsl:edited/>' });
      expect(comp.form.dirty).toBe(true);
      expect(reportServiceMock.saveReport).not.toHaveBeenCalled();
      expect(comp.running()).toBe(false);
    });

    it('asks for the parameters of one that has them, in the same drawer as the list', async () => {
      await open({ parameters: ['audience'] });
      expect(find('report-run')!.textContent).toContain('Configure run');
      fill('Not saved yet');
      await run();
      expect(reportServiceMock.generate).not.toHaveBeenCalled();
      expect(find('report-run-name')!.textContent).toBe('Requirements Doc');
      expect(find('report-run-saved-note')).not.toBeNull();
      find('report-run-cancel')!.querySelector('button')!.click();
      await flush();
      fixture.detectChanges();
      expect(find('report-run-drawer')).toBeNull();
    });

    it('says why a run failed, and tries again', async () => {
      reportServiceMock.generate.mockRejectedValueOnce(new ReportRunError(422,
        'Report "Requirements Doc" failed: The report references step STP_9, which is not in the project.'));
      await open();
      await run();
      expect(find('report-run-failed')!.textContent).toContain('The report references step STP_9, which is not in the project.');
      expect(comp.errorMessage()).toBeNull();
      find('report-run-failed-retry')!.querySelector('button')!.click();
      await flush();
      fixture.detectChanges();
      expect(find('report-run-failed')).toBeNull();
      expect(reportServiceMock.save).toHaveBeenCalledTimes(1);
    });

    it('drops why a run failed once the template is saved', async () => {
      reportServiceMock.generate.mockRejectedValueOnce(new ReportRunError(422, 'The template is not valid.'));
      await open();
      await run();
      expect(find('report-run-failed')).not.toBeNull();
      fill('Requirements Doc', '<xsl:fixed/>');
      await comp.onSave();
      fixture.detectChanges();
      expect(find('report-run-failed')).toBeNull();
    });

    it("doesn't save a file for a project that was left, and still does for one that wasn't", async () => {
      let answer!: (file: unknown) => void;
      reportServiceMock.generate.mockImplementation(() => new Promise(r => { answer = r; }));
      await open();
      await run();
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: 'new' }));
      await flush();
      answer(FILE);
      await flush();
      expect(reportServiceMock.save).toHaveBeenCalledTimes(1);
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      await flush();
      fixture.detectChanges();
      await run();
      paramMap$.next(convertToParamMap({ name: 'proj2', reportId: 'new' }));
      await flush();
      answer(FILE);
      await flush();
      expect(reportServiceMock.save).toHaveBeenCalledTimes(1);
    });
  });

  // #185: the edit route renders before the detail GET resolves, so the reset had a window to
  // overwrite whatever the user typed into it - and clearing `dirty` left Save disabled with
  // nothing on screen explaining why.
  it('does not clobber a value typed while the initial load is still in flight', async () => {
    let resolveGet: (report: unknown) => void = () => {};
    reportServiceMock.getReport.mockImplementation(
      () => new Promise(resolve => { resolveGet = resolve; })
    );

    paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
    fixture.detectChanges();
    await flush();

    // The user is faster than the network.
    comp.form.controls.name.setValue('Typed while loading');
    comp.form.controls.name.markAsDirty();

    resolveGet(MOCK_REPORT);
    await flush();

    expect(comp.form.controls.name.value).toBe('Typed while loading');
    expect(comp.form.dirty).toBe(true);
    // Server state still landed, so the editor knows which report it is holding.
    expect(comp.report()?.id).toBe(7);
    expect(comp.reportId()).toBe(7);
  });

  // Guards the ordering inside onSave: the post-save refetch has to run against a form already
  // marked pristine, or the #185 guard makes loadReport skip its own result. term-editor had a
  // test for this; report-editor did not.
  it('marks the form pristine after a successful save of an existing report', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
    fixture.detectChanges();
    await flush();
    comp.form.controls.text.setValue('<xsl:edited/>');
    comp.form.controls.text.markAsDirty();

    await comp.onSave();
    await flush();

    expect(comp.form.pristine).toBe(true);
  });

  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadReport() is then belt-and-braces for the SSE / post-save paths.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (report: unknown) => void = () => {};
      reportServiceMock.getReport.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="report-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('input#name')).toBeNull();

      resolveGet(MOCK_REPORT);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="report-editor-loading"]')).toBeNull();
      expect(el().querySelector('input#name')).not.toBeNull();
    });

    // #275: a bundled generator says that new text detaches it; a user's own does not.
    it('explains that editing a bundled generator detaches it', async () => {
      reportServiceMock.getReport.mockResolvedValue({ ...MOCK_REPORT, builtinKey: 'ticket-markdown' });
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(el().querySelector('[data-testid="report-bundled-hint"]')?.textContent)
        .toContain('Saving new template');
    });

    it('shows no bundled note for a generator of the project\'s own', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(el().querySelector('input#name')).not.toBeNull();
      expect(el().querySelector('[data-testid="report-bundled-hint"]')).toBeNull();
    });

    // The create route never loads, so the gate has to be resolved synchronously in ngOnInit -
    // otherwise a new report sits behind the skeleton forever.
    it('renders the create form immediately, with no skeleton', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="report-editor-loading"]')).toBeNull();
      expect(el().querySelector('input#name')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      reportServiceMock.getReport.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="report-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('input#name')).toBeNull();

      reportServiceMock.getReport.mockResolvedValue(MOCK_REPORT);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="report-editor-load-error"]')).toBeNull();
      expect(comp.form.controls.name.value).toBe('Requirements Doc');
    });

    // The post-save refetch passes skeleton=false: blanking the form the user just saved would be
    // worse than a stale moment, and a failure there belongs inline rather than in place of it.
    it('does not blank the form for the post-save refetch', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (report: unknown) => void = () => {};
      reportServiceMock.getReport.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );
      fill('Edited', '<xsl:edited/>');
      const saving = comp.onSave();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('input#name')).not.toBeNull();

      resolveGet(MOCK_REPORT);
      await saving;
    });
  });

  describe('reactive form (issue #132)', () => {
    it('loads the report into the form and leaves it pristine', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();

      expect(comp.form.getRawValue()).toEqual({
        name: 'Requirements Doc',
        text: '<xsl:stylesheet>...</xsl:stylesheet>',
      });
      expect(comp.form.pristine).toBe(true);
    });

    it('does not save an empty name, and reports it inline rather than page-level', async () => {
      fixture.detectChanges();
      await flush();
      fill('');

      await comp.onSave();

      expect(reportServiceMock.saveReport).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toBeNull();
      expect(comp.form.controls.name.hasError('required')).toBe(true);
      expect(comp.submitted()).toBe(true);
    });

    // #316: the server reads null as "leave it as it is", so an empty template goes as ''.
    it('sends an empty string rather than null for an empty template', async () => {
      fixture.detectChanges();
      await flush();
      fill('Doc', '');

      await comp.onSave();

      expect(reportServiceMock.saveReport).toHaveBeenCalledWith('proj1', null, 'Doc', '');
    });

    it('hasUnsavedChanges() derives from form.dirty', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.hasUnsavedChanges()).toBe(false);

      comp.form.controls.text.setValue('changed');
      comp.form.controls.text.markAsDirty();
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('disables Save while pristine', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', reportId: '7' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="report-save"] button'
      );
      expect(button?.disabled).toBe(true);
    });

    it('keeps the #name and #text ids the e2e page objects locate', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('input#name')).not.toBeNull();
      expect(el.querySelector('textarea#text')).not.toBeNull();
    });
  });

  describe('XSLT upload (issue #132)', () => {
    /** Minimal FileReader stand-in — jsdom's needs a real Blob and fires async. */
    function stubFileReader(contents: string): void {
      class StubReader {
        result: string | null = null;
        onload: (() => void) | null = null;
        readAsText(): void {
          this.result = contents;
          this.onload?.();
        }
      }
      vi.stubGlobal('FileReader', StubReader);
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('puts the uploaded text in the form and marks it dirty so Save enables', async () => {
      fixture.detectChanges();
      await flush();
      stubFileReader('<xsl:stylesheet>uploaded</xsl:stylesheet>');

      comp.onFileUpload(new File([''], 'my-template.xsl'));

      expect(comp.form.controls.text.value).toBe('<xsl:stylesheet>uploaded</xsl:stylesheet>');
      expect(comp.form.dirty).toBe(true);
    });

    it('derives the name from the filename only when the name is empty', async () => {
      fixture.detectChanges();
      await flush();
      stubFileReader('<xsl/>');

      comp.onFileUpload(new File([''], 'my-template.xsl'));
      expect(comp.form.controls.name.value).toBe('my-template');
    });

    it('leaves an existing name alone', async () => {
      fixture.detectChanges();
      await flush();
      fill('Chosen name');
      stubFileReader('<xsl/>');

      comp.onFileUpload(new File([''], 'my-template.xsl'));
      expect(comp.form.controls.name.value).toBe('Chosen name');
    });
  });

  describe('command error handling (issue #132)', () => {
    it('puts a field violation on its control instead of the page message', async () => {
      reportServiceMock.saveReport.mockResolvedValue({
        success: false,
        violations: [{ field: 'name', message: 'A document with that name already exists.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Duplicate');

      await comp.onSave();

      expect(comp.form.controls.name.errors).toEqual({
        server: 'A document with that name already exists.',
      });
      expect(comp.errorMessage()).toBeNull();
    });

    it('puts a text violation on the template control', async () => {
      reportServiceMock.saveReport.mockResolvedValue({
        success: false,
        violations: [{ field: 'text', message: 'Not well-formed XSLT.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Doc', '<not-xslt>');

      await comp.onSave();

      expect(comp.form.controls.text.errors).toEqual({ server: 'Not well-formed XSLT.' });
    });

    it('shows a command-level failure page-level', async () => {
      reportServiceMock.saveReport.mockResolvedValue({
        success: false,
        violations: [{ field: null, message: 'Validation failed.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Doc');

      await comp.onSave();

      expect(comp.errorMessage()).toBe('Validation failed.');
    });
  });
});
