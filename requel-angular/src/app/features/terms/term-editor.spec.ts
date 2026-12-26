import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY, Subject } from 'rxjs';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { TermEditorComponent } from './term-editor';
import { By } from '@angular/platform-browser';
import { ChangeDetectorRef } from '@angular/core';
import { AiReviewButtonComponent } from '../../shared/ai-review-button';
import { TermService } from '../../core/term.service';
import { PermissionService } from '../../core/permission.service';
import { EventStreamService } from '../../core/event-stream.service';
import { TermsUsedComponent } from '../../shared/terms-used';

const MOCK_TERMS = [
  { id: 1, name: 'Actor', text: 'A participant.' },
  { id: 2, name: 'Goal', text: 'An objective.' },
  { id: 3, name: 'Story', text: 'A narrative.' }
];

const MOCK_TERM = {
  id: 2, version: 0, name: 'Goal', text: 'A desired outcome.',
  canonicalTermId: null, alternateTerms: [], referers: []
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('TermEditorComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let events$: Subject<{ targetType: string; targetId: number }>;
  let termServiceMock: {
    listTerms: ReturnType<typeof vi.fn>;
    getTerm: ReturnType<typeof vi.fn>;
    saveTerm: ReturnType<typeof vi.fn>;
    deleteTerm: ReturnType<typeof vi.fn>;
  };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn>; canDelete: ReturnType<typeof vi.fn> };
  let eventStreamServiceMock: { events$: unknown; addSubscription: ReturnType<typeof vi.fn>; removeSubscription: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: TermEditorComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1', termId: 'new' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    events$ = new Subject();

    termServiceMock = {
      listTerms: vi.fn().mockResolvedValue(MOCK_TERMS),
      getTerm: vi.fn().mockResolvedValue(MOCK_TERM),
      saveTerm: vi.fn().mockResolvedValue({ success: true, entity: MOCK_TERM }),
      deleteTerm: vi.fn().mockResolvedValue({ success: true })
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true),
      canDelete: vi.fn().mockReturnValue(true)
    };
    eventStreamServiceMock = {
      events$: EMPTY,
      addSubscription: vi.fn().mockResolvedValue(undefined),
      removeSubscription: vi.fn().mockResolvedValue(undefined)
    };

    TestBed.configureTestingModule({
      imports: [TermEditorComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: TermService, useValue: termServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock },
        { provide: EventStreamService, useValue: eventStreamServiceMock },
        { provide: MessageService, useValue: { add: vi.fn() } }
      ]
    });
    fixture = TestBed.createComponent(TermEditorComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  /** Fills the form the way a user would, leaving it dirty. */
  function fill(name: string, text = '', canonicalTermId: number | null = null): void {
    comp.form.setValue({ name, text, canonicalTermId });
    comp.form.markAsDirty();
  }

  it("never lists the term being edited in its own Terms used row (#506)", async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.excludeTermId()).toBe(2);
  });

  it('feeds the Terms used row the name and text as typed (#506)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    comp.form.controls.name.setValue('Speed up the Host');
    const text = fixture.nativeElement.querySelector('textarea#text') as HTMLTextAreaElement;
    text.value = 'The Host ends the video room';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const row = fixture.debugElement.query(By.directive(TermsUsedComponent)).componentInstance as TermsUsedComponent;
    expect(row.projectName()).toBe('proj1');
    expect(row.name()).toBe('Speed up the Host');
    expect(row.text()).toBe('The Host ends the video room');
  });

  it('isNew() is true when termId param is "new"', async () => {
    fixture.detectChanges();
    await flush();
    expect(comp.isNew()).toBe(true);
    expect(comp.termId()).toBeNull();
  });

  it('canonicalOptions loaded from listTerms excluding current term', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
    fixture.detectChanges();
    await flush();
    const options = comp.canonicalOptions();
    expect(options.some(o => o.value === 2)).toBe(false);
    expect(options.length).toBe(MOCK_TERMS.length - 1);
  });

  it('loadTerm populates termName() and termId()', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
    fixture.detectChanges();
    await flush();
    expect(termServiceMock.getTerm).toHaveBeenCalledWith('proj1', 2);
    expect(comp.termName()).toBe('Goal');
    expect(comp.termId()).toBe(2);
  });

  it('onSave calls termService.saveTerm with name and text', async () => {
    fixture.detectChanges();
    await flush();
    fill('New Term', 'A definition');
    await comp.onSave();
    expect(termServiceMock.saveTerm).toHaveBeenCalledWith(
      'proj1', null, 'New Term', 'A definition', null
    );
  });

  // #185. The gate is the structural half of the fix: with the form absent until the detail GET
  // resolves, there is no input for a user - or a fast e2e test - to type into before the load
  // lands. The dirty-guard in loadTerm() is then belt-and-braces for the SSE / post-save paths.
  describe('render gate (#185, finishing #131)', () => {
    function el(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the skeleton and no form until the detail GET resolves', async () => {
      let resolveGet: (term: unknown) => void = () => {};
      termServiceMock.getTerm.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="term-editor-loading"]')).not.toBeNull();
      // The point of the gate: nothing to type into yet.
      expect(el().querySelector('input#name')).toBeNull();

      resolveGet(MOCK_TERM);
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="term-editor-loading"]')).toBeNull();
      expect(el().querySelector('input#name')).not.toBeNull();
    });

    // The create route never loads, so the gate has to be resolved synchronously in ngOnInit -
    // otherwise a new term sits behind the skeleton forever.
    it('renders the create form immediately, with no skeleton', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('[data-testid="term-editor-loading"]')).toBeNull();
      expect(el().querySelector('input#name')).not.toBeNull();
    });

    it('shows a retryable error state when the load fails, and recovers on retry', async () => {
      termServiceMock.getTerm.mockRejectedValueOnce(new Error('boom'));

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="term-editor-load-error"]')).not.toBeNull();
      expect(el().querySelector('input#name')).toBeNull();

      termServiceMock.getTerm.mockResolvedValue(MOCK_TERM);
      comp.retryLoad();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="term-editor-load-error"]')).toBeNull();
      expect(comp.form.controls.name.value).toBe('Goal');
    });

    it('#648: opens by key, reads by the id after that, and never offers itself as the preferred term', async () => {
      termServiceMock.getTerm.mockResolvedValue({ ...MOCK_TERM, entityKey: 'GT-7Q2K9M' });
      termServiceMock.listTerms.mockResolvedValue([{ ...MOCK_TERM, entityKey: 'GT-7Q2K9M' },
        { ...MOCK_TERM, id: 77, name: 'Other', entityKey: 'GT-000001' }]);
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: 'GT-7Q2K9M' }));
      fixture.detectChanges();
      await flush();
      await flush();
      expect(termServiceMock.getTerm).toHaveBeenLastCalledWith('proj1', 'GT-7Q2K9M');
      expect(comp.termId()).toBe(MOCK_TERM.id);
      expect(comp.canonicalOptions().map(o => o.value)).toEqual([77]);

      await comp.onIssueResolved();
      expect(termServiceMock.getTerm).toHaveBeenLastCalledWith('proj1', MOCK_TERM.id);

    });

    it('shows the not-found state, with no actions or sections, when the term read answers 404 (#525)', async () => {
      termServiceMock.getTerm.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '999' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      expect(el().querySelector('[data-testid="term-editor-not-found"]')).not.toBeNull();
      expect(el().querySelector('h1')!.textContent).toContain('Glossary term not found');
      expect(el().querySelector('[data-testid="term-editor-load-error"]')).toBeNull();
      expect(el().querySelector('[data-testid="term-back"]')).toBeNull();
      expect(el().querySelector('[data-testid="term-delete"]')).toBeNull();
      expect(el().querySelector('app-annotations-section')).toBeNull();
      expect(el().querySelector('app-sources-section')).toBeNull();
      expect(el().querySelector('input#name')).toBeNull();
    });

    // An SSE refresh passes skeleton=false. Blanking the form under a user who is reading it
    // because someone else touched the term would be its own bug.
    it('does not blank the form for an SSE refresh', async () => {
      eventStreamServiceMock.events$ = events$.asObservable();

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();

      let resolveGet: (term: unknown) => void = () => {};
      termServiceMock.getTerm.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      events$.next({ targetType: 'GlossaryTerm', targetId: 2 });
      await flush();
      fixture.detectChanges();

      expect(comp.loading()).toBe(false);
      expect(el().querySelector('input#name')).not.toBeNull();

      resolveGet(MOCK_TERM);
      await flush();
    });
  });

  describe('reactive form (issue #132)', () => {
    it('loads the term into the form and leaves it pristine', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();

      expect(comp.form.getRawValue()).toEqual({
        name: 'Goal',
        text: 'A desired outcome.',
        canonicalTermId: null,
      });
      expect(comp.form.pristine).toBe(true);
    });

    it('resets the form for the new-term path', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: 'new' }));
      await flush();

      expect(comp.form.getRawValue()).toEqual({ name: '', text: '', canonicalTermId: null });
      expect(comp.form.pristine).toBe(true);
    });

    /**
     * Replaces the imperative `if (!this.name.trim())` guard and its page-level "Term
     * name is required." message. The complaint now renders under the field, so the
     * page-level slot is left for things that have no field.
     */
    it('does not save an empty name, and reports it inline rather than page-level', async () => {
      fixture.detectChanges();
      await flush();
      fill('');

      await comp.onSave();

      expect(termServiceMock.saveTerm).not.toHaveBeenCalled();
      expect(comp.errorMessage()).toBeNull();
      expect(comp.form.controls.name.hasError('required')).toBe(true);
      expect(comp.form.controls.name.touched).toBe(true);
      expect(comp.submitted()).toBe(true);
    });

    it('treats a whitespace-only name as present but trims it before sending', async () => {
      fixture.detectChanges();
      await flush();
      fill('  Spaced  ', 'text');

      await comp.onSave();

      expect(termServiceMock.saveTerm).toHaveBeenCalledWith('proj1', null, 'Spaced', 'text', null);
    });

    // #316: the server reads null as "leave it as it is", so a blank definition goes as ''.
    it('sends an empty string rather than null for a blank definition', async () => {
      fixture.detectChanges();
      await flush();
      fill('Term', '');

      await comp.onSave();

      expect(termServiceMock.saveTerm).toHaveBeenCalledWith('proj1', null, 'Term', '', null);
    });

    it('hasUnsavedChanges() derives from form.dirty', async () => {
      fixture.detectChanges();
      await flush();
      expect(comp.hasUnsavedChanges()).toBe(false);

      comp.form.controls.name.setValue('Changed');
      comp.form.controls.name.markAsDirty();
      expect(comp.hasUnsavedChanges()).toBe(true);
    });

    it('marks the form pristine after a successful save of an existing term', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();
      comp.form.controls.text.setValue('Edited');
      comp.form.controls.text.markAsDirty();

      await comp.onSave();
      await flush();

      expect(comp.form.pristine).toBe(true);
    });

    it('disables Save while pristine and enables it once dirty and valid', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();

      const save = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
          '[data-testid="term-save"] button'
        );
      expect(save()?.disabled).toBe(true);

      comp.form.controls.name.setValue('Renamed');
      comp.form.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(save()?.disabled).toBe(false);
    });

    it('keeps the #name and #text ids the e2e page objects locate', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('input#name')).not.toBeNull();
      expect(el.querySelector('textarea#text')).not.toBeNull();
      expect(el.querySelector('[data-testid="term-canonical-select"]')).not.toBeNull();
    });
  });

  describe('command error handling (issue #132)', () => {
    it('puts a field violation on its control instead of the page message', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: [{ field: 'name', message: 'A term with that name already exists.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Duplicate');

      await comp.onSave();

      expect(comp.form.controls.name.errors).toEqual({
        server: 'A term with that name already exists.',
      });
      expect(comp.errorMessage()).toBeNull();
    });

    it('routes a canonicalTermId violation onto the canonicalTermId control (#176)', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: [{ field: 'canonicalTermId', message: 'Cannot be its own canonical term.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Term', '', 2);

      await comp.onSave();

      expect(comp.form.controls.canonicalTermId.errors).toEqual({
        server: 'Cannot be its own canonical term.',
      });
    });

    it('shows an unmappable violation page-level rather than dropping it', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: [{ field: 'somethingElse', message: 'Deeply unexpected.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Term');

      await comp.onSave();

      expect(comp.errorMessage()).toBe('Deeply unexpected.');
    });

    it('falls back to the page-level error when there are no violations at all', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: null,
        error: 'Save failed.',
      });
      fixture.detectChanges();
      await flush();
      fill('Term');

      await comp.onSave();

      expect(comp.errorMessage()).toBe('Save failed.');
    });

    describe('network retry (issue #133)', () => {
      it('marks the error retryable when the save fails with a network error (status 0)', async () => {
        termServiceMock.saveTerm.mockResolvedValue({
          success: false, violations: null, error: 'Network error', status: 0,
        });
        fixture.detectChanges();
        await flush();
        fill('Term');

        await comp.onSave();
        fixture.detectChanges();

        expect(comp.errorMessage()).toBe('Network error');
        expect(comp.retryable()).toBe(true);
        expect(fixture.nativeElement.querySelector('[data-testid="term-error-retry"]')).not.toBeNull();
      });

      it('leaves an ordinary (non-network) save failure non-retryable', async () => {
        termServiceMock.saveTerm.mockResolvedValue({
          success: false, violations: null, error: 'Save failed.', status: 400,
        });
        fixture.detectChanges();
        await flush();
        fill('Term');

        await comp.onSave();
        fixture.detectChanges();

        expect(comp.retryable()).toBe(false);
        expect(fixture.nativeElement.querySelector('[data-testid="term-error-retry"]')).toBeNull();
      });

      it('re-runs onSave when the user clicks Retry', async () => {
        termServiceMock.saveTerm.mockResolvedValue({
          success: false, violations: null, error: 'Network error', status: 0,
        });
        fixture.detectChanges();
        await flush();
        fill('Term');
        await comp.onSave();
        fixture.detectChanges();
        expect(termServiceMock.saveTerm).toHaveBeenCalledTimes(1);

        const retry = fixture.nativeElement
          .querySelector('[data-testid="term-error-retry"] button') as HTMLButtonElement;
        retry.click();
        await flush();

        expect(termServiceMock.saveTerm).toHaveBeenCalledTimes(2);
      });
    });

    /**
     * A server error makes its control invalid, which is what disables Save until the
     * user changes something. The trap: if onSave cleared those errors *after* its
     * validity guard, the guard would see the stale error, bail, and the form would be
     * stuck at that value forever with no retry and no feedback.
     */
    it('clears a previous attempt\'s server error before re-submitting', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: [{ field: 'name', message: 'Taken.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Duplicate');
      await comp.onSave();
      expect(comp.form.controls.name.errors?.['server']).toBe('Taken.');

      // Same value, so no valueChanges to clear it implicitly — onSave must do it.
      termServiceMock.saveTerm.mockResolvedValue({ success: true, entity: MOCK_TERM });
      await comp.onSave();

      expect(comp.form.controls.name.errors).toBeNull();
      expect(termServiceMock.saveTerm).toHaveBeenCalledTimes(2);
    });

    it('a standing server error disables Save until something changes', async () => {
      termServiceMock.saveTerm.mockResolvedValue({
        success: false,
        violations: [{ field: 'name', message: 'Taken.' }],
        error: 'Validation failed',
      });
      fixture.detectChanges();
      await flush();
      fill('Duplicate');
      await comp.onSave();
      fixture.detectChanges();

      const save = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
          '[data-testid="term-save"] button'
        );
      expect(save()?.disabled).toBe(true);

      comp.form.controls.name.setValue('Something else');
      fixture.detectChanges();
      expect(save()?.disabled).toBe(false);
    });
  });

  describe('SSE reload (issue #132)', () => {
    beforeEach(() => {
      eventStreamServiceMock.events$ = events$.asObservable();
    });

    // #185 changed the shape of this guarantee. The guard used to be an early `return` on this
    // subscription, so a remote change while dirty issued no fetch at all and `term` / `termId`
    // went stale behind the edit - the same trap #184 found in `actor-editor`. The reload now
    // always runs and always adopts server state; only the form is protected.
    it('refetches on a remote change but does not clobber in-progress edits', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();

      comp.form.controls.text.setValue('My unsaved edit');
      comp.form.controls.text.markAsDirty();
      const callsBefore = termServiceMock.getTerm.mock.calls.length;
      termServiceMock.getTerm.mockResolvedValue({
        ...MOCK_TERM, name: 'Renamed remotely', text: 'Remote definition.'
      });

      events$.next({ targetType: 'GlossaryTerm', targetId: 2 });
      await flush();

      // Server state landed...
      expect(termServiceMock.getTerm.mock.calls.length).toBeGreaterThan(callsBefore);
      expect(comp.term()?.name).toBe('Renamed remotely');
      // ...but the form and its dirty flag are untouched.
      expect(comp.form.controls.text.value).toBe('My unsaved edit');
      expect(comp.form.dirty).toBe(true);
    });

    it('does not clobber a value typed while the initial load is still in flight', async () => {
      let resolveGet: (term: unknown) => void = () => {};
      termServiceMock.getTerm.mockImplementation(
        () => new Promise(resolve => { resolveGet = resolve; })
      );

      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();

      // The user is faster than the network.
      comp.form.controls.name.setValue('Typed while loading');
      comp.form.controls.name.markAsDirty();

      resolveGet({ ...MOCK_TERM, name: 'Goal' });
      await flush();

      expect(comp.form.controls.name.value).toBe('Typed while loading');
      expect(comp.form.dirty).toBe(true);
      // Server state still landed, so the editor knows which term it is holding.
      expect(comp.term()?.id).toBe(2);
      expect(comp.termId()).toBe(2);
    });

    it('reloads when the form is clean', async () => {
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      fixture.detectChanges();
      await flush();
      const callsBefore = termServiceMock.getTerm.mock.calls.length;

      events$.next({ targetType: 'GlossaryTerm', targetId: 2 });
      await flush();

      expect(termServiceMock.getTerm.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });
  // #387: Review with AI sits beside Save, bound to the entity and told about unsaved changes.
  it('puts Review with AI beside Save, bound to the entity and the dirty state', async () => {
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
    fixture.detectChanges();
    await flush();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const de = fixture.debugElement.query(By.directive(AiReviewButtonComponent));
    expect(de).not.toBeNull();
    expect(de.nativeElement.closest('.form-actions')).not.toBeNull();
    const button = de.componentInstance as AiReviewButtonComponent;
    expect(button.entityType()).toBe('GlossaryTerm');
    expect(button.entityId()).toBe(2);
    expect(button.dirty()).toBe(false);
    comp.form.markAsDirty();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(button.dirty()).toBe(true);
  });

  /** The page of the saved term, on a tab. */
  async function open(term: unknown = MOCK_TERM, tab?: string): Promise<HTMLElement> {
    if (tab) queryParamMap$.next(convertToParamMap({ tab }));
    termServiceMock.getTerm.mockResolvedValue(term);
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const q = (testid: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);
  const textsOf = (testid: string) => [...(fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testid}"]`)]
    .map(e => e.textContent!.replace(/\s+/g, ' ').trim());
  const hrefOf = (testid: string) => q(testid)?.getAttribute('href');

  const FARE_CARD = { ...MOCK_TERM, name: 'Fare card', text: 'A reusable card.\n\nIt carries a balance.', entityKey: 'GT-7Q2K9M',
    alternateTerms: [{ entityType: 'GlossaryTerm', id: 9, name: 'Transit card', entityKey: 'GT-000009' }],
    referers: [{ entityType: 'Actor', id: 7, name: 'Rider' }, { entityType: 'Goal', id: 3, name: 'Fair fares' }],
    nameUses: [{ entityType: 'Actor', id: 7, name: 'Rider' }, { entityType: 'Story', id: 7, name: 'Tap' }],
    synonymUses: [{ synonymId: 9, synonymName: 'Transit card', referers: [{ entityType: 'Story', id: 7, name: 'Tap' }] }] };
  const TRANSIT_CARD = { ...MOCK_TERM, name: 'Transit card', text: null, canonicalTermId: 9, canonicalTermName: 'Fare card',
    canonicalTermKey: 'GT-7Q2K9M' };

  describe('the page by permission (#633)', () => {
    it('lands someone who can edit on the form, with Save term in its head and the other names under it', async () => {
      await open(FARE_CARD);
      expect(q('term-reader')).toBeNull();
      expect(q('term-edit-form')!.querySelector('.rq-form-head [data-testid="term-save"]')!.textContent).toContain('Save term');
      expect(textsOf('term-header-type')).toEqual(['Preferred term']);
      expect(textsOf('term-alternate-terms-section')).toEqual(['Alternate name Transit card']);
      expect(hrefOf('term-alternate-row')).toBe('/projects/proj1/terms/GT-000009');
      expect(q('term-preferred-link')).toBeNull();
      expect(q('term-back')!.textContent).toContain('Glossary');
    });

    it('links an alternate name to its preferred term, whatever is picked in the form', async () => {
      await open(TRANSIT_CARD);
      expect(textsOf('term-header-type')).toEqual(['Alternate name']);
      expect(textsOf('term-preferred-link')).toEqual(['Open Fare card']);
      expect(hrefOf('term-preferred-link')).toBe('/projects/proj1/terms/GT-7Q2K9M');
      comp.form.controls.canonicalTermId.setValue(1);
      fixture.detectChanges();
      expect(textsOf('term-preferred-link')).toEqual(['Open Fare card']);
    });

    it('shows a reader the definition in paragraphs, the other names, and the way to Used in', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      permissionServiceMock.canDelete.mockReturnValue(false);
      const el = await open(FARE_CARD);
      for (const id of ['term-edit-form', 'term-save', 'term-delete']) expect(q(id), id).toBeNull();
      expect([...el.querySelectorAll('[data-testid="term-reader"] .rq-prose > p')].map(p => p.textContent))
        .toEqual(['A reusable card.', 'It carries a balance.']);
      expect(textsOf('term-alternate-row')).toEqual(['Transit card']);
      expect(hrefOf('term-view-usage')).toContain('tab=usage');
    });

    it('shows a reader what an alternate name without a definition stands for, and says when a preferred term has none', async () => {
      permissionServiceMock.canEdit.mockReturnValue(false);
      await open(TRANSIT_CARD);
      expect(textsOf('term-reader-alternate')).toEqual(['Another name for Fare card.']);
      expect(textsOf('term-preferred-link')).toEqual(['Fare card']);
      await open({ ...TRANSIT_CARD, text: 'The old card.' });
      paramMap$.next(convertToParamMap({ name: 'proj1', termId: '2' }));
      await flush();
      fixture.detectChanges();
      expect(q('term-reader-alternate')).toBeNull();
      expect(hrefOf('term-preferred-link')).toBe('/projects/proj1/terms/GT-7Q2K9M');
      await open({ ...MOCK_TERM, text: '' });
      expect(textsOf('term-reader-empty')).toEqual(['This term has no definition yet.']);
    });

    it('counts each item that uses the term once, and keeps the form while another tab is open', async () => {
      await open(FARE_CARD);
      expect(textsOf('term-editor-count-usage')).toEqual(['3']);
      comp.form.controls.text.setValue('Mine');
      comp.form.controls.text.markAsDirty();
      queryParamMap$.next(convertToParamMap({ tab: 'usage' }));
      fixture.detectChanges();
      expect(textsOf('term-usage-title')).toEqual(['Uses “Transit card”', 'Uses “Fare card”', 'Other references']);
      queryParamMap$.next(convertToParamMap({}));
      fixture.detectChanges();
      expect((q('term-edit-form')!.querySelector('#text') as HTMLTextAreaElement).value).toBe('Mine');
    });

    it('offers nothing to clear a saved preferred term to, since the server keeps the link', async () => {
      const el = await open(TRANSIT_CARD);
      expect(el.querySelector('[data-testid="term-canonical-select"] [data-pc-section="clearicon"]')).toBeNull();
      await open(MOCK_TERM);
      comp.form.controls.canonicalTermId.setValue(1);
      fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="term-canonical-select"] [data-pc-section="clearicon"]')).not.toBeNull();
    });
  });

  describe('unsaved changes and changes elsewhere (#633)', () => {
    beforeEach(() => { eventStreamServiceMock.events$ = events$.asObservable(); });
    const changed = async (term: unknown) => {
      termServiceMock.getTerm.mockResolvedValue(term);
      events$.next({ targetType: 'GlossaryTerm', targetId: 2 });
      await flush();
      fixture.detectChanges();
    };
    const type = (text: string) => {
      comp.form.controls.text.setValue(text);
      comp.form.controls.text.markAsDirty();
    };

    it('warns when the definition changed elsewhere, until Reload, and not about a new alternate name', async () => {
      await open();
      type('Mine');
      await changed({ ...MOCK_TERM, version: 1, alternateTerms: FARE_CARD.alternateTerms });
      expect(q('term-update-banner')).toBeNull();
      expect(textsOf('term-alternate-row')).toEqual(['Transit card']);
      await changed({ ...MOCK_TERM, version: 2, text: 'Theirs' });
      expect(q('term-update-banner')).not.toBeNull();
      expect(comp.form.controls.text.value).toBe('Mine');
      await comp.reloadFromExternalChange();
      expect(comp.form.controls.text.value).toBe('Theirs');
      expect(comp.updateAvailable()).toBe(false);
    });

    it('takes a preferred term picked elsewhere, unless one was picked here', async () => {
      await open();
      type('Mine');
      await changed({ ...TRANSIT_CARD, text: MOCK_TERM.text, name: MOCK_TERM.name, version: 1 });
      expect(comp.form.controls.canonicalTermId.value).toBe(9);
      expect(comp.updateAvailable()).toBe(false);
      comp.form.controls.canonicalTermId.setValue(1);
      comp.form.controls.canonicalTermId.markAsDirty();
      await changed({ ...MOCK_TERM, version: 2, canonicalTermId: 8, canonicalTermName: 'Other' });
      expect(comp.form.controls.canonicalTermId.value).toBe(1);
      expect(comp.updateAvailable()).toBe(true);
      comp.keepDraft();
      expect(comp.updateAvailable()).toBe(false);
    });

    it('keeps what was typed while a save was on its way as unsaved, and stays on the form', async () => {
      await open();
      type('Reworded');
      let saved: (result: unknown) => void = () => {};
      termServiceMock.saveTerm.mockImplementation(() => new Promise(resolve => { saved = resolve; }));
      const saving = comp.onSave();
      void comp.onSave(); // Enter, again
      type('Reworded. And more.');
      termServiceMock.getTerm.mockResolvedValue({ ...MOCK_TERM, version: 1, text: 'Reworded' });
      saved({ success: true, entity: { ...MOCK_TERM, version: 1, text: 'Reworded' } });
      await saving;
      expect(termServiceMock.saveTerm).toHaveBeenCalledTimes(1);
      expect(comp.hasUnsavedChanges()).toBe(true);
      expect(comp.form.controls.text.value).toBe('Reworded. And more.');
      expect(comp.updateAvailable()).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('shows the old name as an alternate after a rename, here and in the preferred terms', async () => {
      await open();
      comp.form.controls.name.setValue('Objective');
      comp.form.controls.name.markAsDirty();
      const renamed = { ...MOCK_TERM, version: 1, name: 'Objective', alternateTerms: [{ entityType: 'GlossaryTerm', id: 12, name: 'Goal' }] };
      termServiceMock.saveTerm.mockResolvedValue({ success: true, entity: renamed });
      termServiceMock.getTerm.mockResolvedValue(renamed);
      termServiceMock.listTerms.mockResolvedValue([...MOCK_TERMS, { id: 12, name: 'Goal', text: '' }]);
      await comp.onSave();
      fixture.detectChanges();
      expect(comp.termName()).toBe('Objective');
      expect(textsOf('term-alternate-row')).toEqual(['Goal']);
      expect(comp.canonicalOptions().map(o => o.value)).toContain(12);
    });
  });

  it('opens another term in the same page with none of the last one\'s changes, errors or answers (#633)', async () => {
    await open(FARE_CARD);
    comp.form.controls.text.setValue('Not saved');
    comp.form.controls.text.markAsDirty();
    let answer: (result: unknown) => void = () => {};
    termServiceMock.saveTerm.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
    const pending = comp.onSave();
    const OTHER = { ...MOCK_TERM, id: 9, name: 'Transit card', text: '' };
    termServiceMock.getTerm.mockResolvedValue(OTHER);
    paramMap$.next(convertToParamMap({ name: 'proj1', termId: '9' }));
    await flush();
    answer({ success: false, status: 0, error: 'Could not reach the server.' });
    await pending;
    comp.onReviewChanged({ id: 2, version: 12, review: { status: 'Approved', changedSinceApproval: false } });
    expect(eventStreamServiceMock.removeSubscription).toHaveBeenCalledWith('GlossaryTerm', 2);
    expect(eventStreamServiceMock.addSubscription).toHaveBeenLastCalledWith('GlossaryTerm', 9);
    expect(comp.term()).toEqual(OTHER);
    expect(comp.errorMessage()).toBeNull();
    expect(comp.saving()).toBe(false);
    expect(comp.form.getRawValue()).toEqual({ name: 'Transit card', text: '', canonicalTermId: null });
    expect(comp.hasUnsavedChanges()).toBe(false);
  });

  it('goes back to the glossary as it was, and leaves without a question after a delete (#633)', async () => {
    history.replaceState({ listUrl: '/projects/proj1/terms?q=card&type=alternate' }, '');
    try {
      await open(FARE_CARD);
      expect(hrefOf('term-back')).toBe('/projects/proj1/terms?q=card&type=alternate');
      vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockImplementation((question: any) => question.accept());
      comp.form.markAsDirty();
      comp.onDelete();
      await flush();
      expect(comp.hasUnsavedChanges()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'terms'],
        { queryParams: { q: 'card', type: 'alternate' }, state: { returning: true } });
    } finally {
      history.replaceState(null, '');
    }
  });
});
