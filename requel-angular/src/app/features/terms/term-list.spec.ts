import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { TermListComponent } from './term-list';
import { TermService } from '../../core/term.service';
import { PermissionService } from '../../core/permission.service';

const MOCK_TERMS = [
  { id: 20, version: 0, name: 'Actor', text: 'A role played by a user.', createdBy: 'alice',
    canonicalTermId: null, canonicalTermName: null, alternateTerms: null, referers: null },
  { id: 21, version: 0, name: 'Scenario', text: 'A sequence of steps.', createdBy: 'bob',
    canonicalTermId: null, canonicalTermName: null, alternateTerms: null, referers: null }
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('TermListComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let termServiceMock: { listTerms: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: TermListComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    termServiceMock = { listTerms: vi.fn().mockResolvedValue(MOCK_TERMS) };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true)
    };

    TestBed.configureTestingModule({
      imports: [TermListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParamMap$.asObservable() } },
        { provide: TermService, useValue: termServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock }
      ]
    });
    fixture = TestBed.createComponent(TermListComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('terms() populated from termService.listTerms on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(termServiceMock.listTerms).toHaveBeenCalledWith('proj1');
    expect(comp.terms().length).toBe(2);
    expect(comp.terms()[0].name).toBe('Actor');
    expect(comp.loading()).toBe(false);
  });

  it('canEdit() reflects permissionService.canEdit("GlossaryTerm")', async () => {
    fixture.detectChanges();
    await flush();
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('GlossaryTerm');
    expect(comp.canEdit()).toBe(true);
  });

  it('onRowSelect navigates to term editor', async () => {
    fixture.detectChanges();
    await flush();
    comp.onRowSelect(comp.terms()[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'terms', 20],
      { state: { listUrl: '/projects/proj1/terms' } });
  });

  describe('preferred terms and alternate names (#633)', () => {
    const FARE_CARD = { id: 1, name: 'Fare card', text: 'A reusable card.', entityKey: 'GT-7Q2K9M', canonicalTermId: null,
      review: { status: 'Approved', changedSinceApproval: false } };
    const TRANSIT_CARD = { id: 2, name: 'Transit card', text: '', canonicalTermId: 1, canonicalTermName: 'Fare card', canonicalTermKey: 'GT-7Q2K9M' };
    const el = () => fixture.nativeElement as HTMLElement;
    const names = () => [...el().querySelectorAll('tbody tr.dt-row .rq-item-link')].map(a => a.textContent!.trim());

    beforeEach(async () => {
      termServiceMock.listTerms.mockResolvedValue([TRANSIT_CARD, FARE_CARD]);
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    });

    it('is the Glossary, with each term\'s definition, type and review status', () => {
      expect(el().querySelector('h1')!.textContent).toBe('Glossary');
      expect([...el().querySelectorAll('th')].map(th => th.textContent!.trim()).filter(Boolean))
        .toEqual(['Term', 'Key', 'Term type', 'Review status', 'Actions']);
      const rows = [...el().querySelectorAll('tbody tr.dt-row')];
      expect(rows.map(r => r.querySelector('.dt-item-description')?.textContent)).toEqual(['A reusable card.', undefined]);
      expect(rows.map(r => r.querySelector('app-tag')!.textContent!.trim())).toEqual(['Preferred term', 'Alternate name']);
      expect(rows.map(r => r.querySelector('.rq-icon-tile i')!.className)).toEqual(['pi pi-list', 'pi pi-link']);
    });

    it('links an alternate name to its preferred term, and the row still opens the alternate', () => {
      const links = [...el().querySelectorAll<HTMLAnchorElement>('[data-testid="term-list-related"]')];
      expect(links.map(a => a.textContent!.trim())).toEqual(['Fare card']);
      expect(links[0].closest('p')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Preferred term Fare card');
      expect(links[0].getAttribute('href')).toBe('/projects/proj1/terms/GT-7Q2K9M');
      vi.mocked(router.navigate).mockClear();
      const open = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      links[0].click();
      expect(open).toHaveBeenCalledTimes(1);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('filters by type and review status together, and keeps the type in the address', async () => {
      queryParamMap$.next(convertToParamMap({ type: 'alternate' }));
      fixture.detectChanges();
      expect(names()).toEqual(['Transit card']);
      queryParamMap$.next(convertToParamMap({ type: 'preferred', review: 'Approved' }));
      fixture.detectChanges();
      expect(names()).toEqual(['Fare card']);
      queryParamMap$.next(convertToParamMap({ type: 'alternate', review: 'Approved' }));
      fixture.detectChanges();
      expect(names()).toEqual([]);
      queryParamMap$.next(convertToParamMap({ type: 'unknown' }));
      fixture.detectChanges();
      expect(names()).toEqual(['Fare card', 'Transit card']);
      comp.chooseType('alternate');
      fixture.detectChanges();
      expect(names()).toEqual(['Transit card']);
      await flush();
      expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { type: 'alternate', page: null } }));
    });
  });

  it('onNewTerm navigates to new term', async () => {
    fixture.detectChanges();
    await flush();
    comp.onNewTerm();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'terms', 'new'],
      { state: { listUrl: '/projects/proj1/terms' } });
  });

  it('errorMessage set when listTerms throws', async () => {
    termServiceMock.listTerms.mockRejectedValue(new Error('Network error'));
    fixture.detectChanges();
    await flush();
    expect(comp.errorMessage()).toBe('Failed to load glossary terms.');
    expect(comp.loading()).toBe(false);
  });

  it('renders the name as a real link and still navigates on row click (issue #129)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    // AC #2 - the term name cell is a real link to the term editor route
    const link = el.querySelector('tbody tr.dt-row a.rq-item-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent?.trim()).toBe('Actor');
    expect(link.getAttribute('href')).toBe('/projects/proj1/terms/20');

    // AC #3 - whole-row click still navigates to the same target (kept as a convenience)
    const row = el.querySelector('tbody tr.dt-row') as HTMLElement;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'terms', 20],
      { state: { listUrl: '/projects/proj1/terms' } });
  });
});
