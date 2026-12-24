import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { BehaviorSubject } from 'rxjs';
import { OpenIssuesComponent } from './open-issues';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

// Server order (#271): severity first.
const MOCK_ISSUES = [
  { issueId: 1, issueText: 'Missing details', mustBeResolved: true, severity: 'HIGH' as const,
    entityType: 'Goal', entityId: 10, entityName: 'Goal A' },
  { issueId: 2, issueText: 'Ambiguous text', mustBeResolved: false, severity: 'LOW' as const,
    entityType: 'Story', entityId: 20, entityName: 'Story B' }
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('OpenIssuesComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let httpTesting: HttpTestingController;
  let router: Router;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: OpenIssuesComponent;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));

    TestBed.configureTestingModule({
      imports: [OpenIssuesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } }
      ]
    });

    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(OpenIssuesComponent);
    comp = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loadIssues makes GET request to project open-issues URL', async () => {
    fixture.detectChanges();
    const req = httpTesting.expectOne(r => r.url.includes('open-issues'));
    expect(req.request.method).toBe('GET');
    req.flush(MOCK_ISSUES);
    await flush();
  });

  it('issues() populated from HTTP response', async () => {
    fixture.detectChanges();
    const req = httpTesting.expectOne(r => r.url.includes('open-issues'));
    req.flush(MOCK_ISSUES);
    await flush();
    expect(comp.issues().length).toBe(2);
    expect(comp.issues()[0].entityName).toBe('Goal A');
  });

  it('mustResolveCount() counts mustBeResolved issues', async () => {
    fixture.detectChanges();
    const req = httpTesting.expectOne(r => r.url.includes('open-issues'));
    req.flush(MOCK_ISSUES);
    await flush();
    expect(comp.mustResolveCount()).toBe(1);
  });

  it('routeFor returns the entity route for a known type', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush([]);
    await flush();
    expect(comp.routeFor(MOCK_ISSUES[0])).toEqual(['/projects', 'proj1', 'goals', '10']);
  });

  it('routeFor links a step issue to the step page (#476)', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush([]);
    await flush();
    expect(comp.routeFor({ ...MOCK_ISSUES[0], entityType: 'Step', entityId: 9 }))
      .toEqual(['/projects', 'proj1', 'steps', '9']);
  });

  it('routeFor returns null for an unmapped entity type', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush([]);
    await flush();
    expect(comp.routeFor({ ...MOCK_ISSUES[0], entityType: 'Unknown' })).toBeNull();
  });

  it('renders a routerLink anchor for mapped issues', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush(MOCK_ISSUES);
    await flush();
    fixture.detectChanges();
    const a = fixture.nativeElement.querySelector('[data-testid="open-issue-entity-link"]');
    expect(a.tagName).toBe('A');
    expect(a.getAttribute('href')).toBe('/projects/proj1/goals/10');
  });

  it('#609: links an issue on the project to the overview, at its notes and issues', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues'))
      .flush([{ ...MOCK_ISSUES[0], entityType: 'Project', entityId: 3, entityName: 'proj1' }]);
    await flush();
    fixture.detectChanges();
    const a = fixture.nativeElement.querySelector('[data-testid="open-issue-entity-link"]');
    expect(a.getAttribute('href')).toBe('/projects/proj1#annotations');
  });

  it('#625: links an issue on a use case to its Notes & issues tab', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues'))
      .flush([{ ...MOCK_ISSUES[0], entityType: 'UseCase', entityId: 30, entityName: 'Tap in' }]);
    await flush();
    fixture.detectChanges();
    const a = fixture.nativeElement.querySelector('[data-testid="open-issue-entity-link"]');
    expect(a.getAttribute('href')).toBe('/projects/proj1/use-cases/30?tab=notes');
  });

  // Issue #141 (WCAG 1.4.1 Use of Color): the "Required" column must convey
  // required vs optional with text, not color alone. Required renders "Yes",
  // optional renders "No" (previously a bare em-dash, which is not a label).
  it('renders text labels (not color alone) for the Required column', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush(MOCK_ISSUES);
    await flush();
    fixture.detectChanges();
    const required = fixture.nativeElement.querySelector('[data-testid="open-issue-required"]');
    const optional = fixture.nativeElement.querySelector('[data-testid="open-issue-optional"]');
    expect(required.textContent.trim()).toBe('Yes');
    expect(optional.textContent.trim()).toBe('No');
  });

  it('has no axe-core violations for the issues table', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush(MOCK_ISSUES);
    await flush();
    fixture.detectChanges();
    await expectNoAxeViolations(fixture.nativeElement);
  });

  // #271: severity column, sorted by rank (not alphabetically: HIGH < LOW < MEDIUM).
  it('adds a severity rank to each row and sorts by it, highest first', async () => {
    fixture.detectChanges();
    httpTesting.expectOne(r => r.url.includes('open-issues')).flush(MOCK_ISSUES);
    await flush();
    expect(comp.issues().map(i => i.severityRank)).toEqual([3, 1]);
    // #270: the Severity column sorts on severity, then fresh before stale.
    expect(comp.columns[0].field).toBe('sortRank');
    fixture.detectChanges();
    const tags = fixture.nativeElement.querySelectorAll('[data-testid="open-issue-severity"]');
    expect(Array.from(tags as NodeListOf<Element>).map(t => t.getAttribute('data-severity')))
      .toEqual(['HIGH', 'LOW']);
    expect(tags[0].textContent.trim()).toBe('High');
  });

  // #270: issues that may no longer apply.
  describe('stale issues', () => {
    const row = (issueId: number, severity: 'HIGH' | 'MEDIUM' | 'LOW', stale: boolean) => ({
      issueId, issueText: `Issue ${issueId}`, mustBeResolved: false, severity,
      entityType: 'Goal', entityId: 10, entityName: 'Goal A',
      source: stale ? 'ASSISTANT:requirements-review' : null, stale
    });
    // Server order: severity, then fresh before stale.
    const STALE_ISSUES = [row(1, 'HIGH', false), row(2, 'HIGH', true), row(3, 'LOW', false)];

    async function load(data: object[] = STALE_ISSUES) {
      fixture.detectChanges();
      httpTesting.expectOne(r => r.url.includes('open-issues')).flush(data);
      await flush();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('sort key puts a stale HIGH after a fresh HIGH and before a fresh LOW', async () => {
      await load();
      const keys = comp.issues().map(i => i.sortRank);
      expect(keys).toEqual([7, 6, 3]);
      expect([...keys].sort((a, b) => b - a)).toEqual(keys);
    });

    it('badges and mutes a stale issue only', async () => {
      const el = await load();
      const badges = el.querySelectorAll('[data-testid="open-issue-stale"]');
      expect(badges.length).toBe(1);
      expect(badges[0].textContent!.trim()).toBe('May no longer apply');
      expect(el.querySelectorAll('[data-testid="open-issue-text"][data-stale="true"]').length).toBe(1);
    });

    it('Hide stale drops the stale rows and Show stale restores them', async () => {
      const el = await load();
      const toggle = el.querySelector('[data-testid="open-issues-hide-stale"] button') as HTMLButtonElement;
      toggle.click();
      fixture.detectChanges();
      expect(comp.issues().map(i => i.issueId)).toEqual([1, 3]);
      toggle.click();
      fixture.detectChanges();
      expect(comp.issues().map(i => i.issueId)).toEqual([1, 2, 3]);
    });

    it('has no Hide stale toggle when nothing is stale', async () => {
      const el = await load(MOCK_ISSUES);
      expect(el.querySelector('[data-testid="open-issues-hide-stale"]')).toBeNull();
    });
  });

  // #338: the minimum-severity filter, applied to the rows already loaded.
  describe('severity filter', () => {
    const row = (issueId: number, severity: 'HIGH' | 'MEDIUM' | 'LOW', stale = false,
                 mustBeResolved = false) => ({
      issueId, issueText: `Issue ${issueId}`, mustBeResolved, severity,
      entityType: 'Goal', entityId: 10, entityName: 'Goal A',
      source: stale ? 'ASSISTANT:requirements-review' : null, stale
    });
    // Server order: severity, then fresh before stale.
    const ISSUES = [row(1, 'HIGH'), row(3, 'MEDIUM'), row(2, 'MEDIUM', true), row(4, 'LOW', false, true)];

    async function load(data: object[] = ISSUES) {
      fixture.detectChanges();
      httpTesting.expectOne(r => r.url.includes('open-issues')).flush(data);
      await flush();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    const ids = () => comp.issues().map(i => i.issueId);
    const emptyTitle = (el: HTMLElement) =>
      el.querySelector('[data-testid="open-issues-empty"]')?.textContent ?? '';

    it('shows every issue by default, with a labelled selector in the toolbar', async () => {
      const el = await load();
      expect(comp.minSeverity()).toBe('ALL');
      expect(ids()).toEqual([1, 3, 2, 4]);
      const select = el.querySelector('[data-testid="open-issues-min-severity"]');
      expect(select).not.toBeNull();
      expect(comp.severityFilterOptions.map(o => o.label))
        .toEqual(['All severities', 'Medium and up', 'High only']);
    });

    it('Medium and up drops the LOW rows, High only keeps the HIGH ones, All restores them', async () => {
      await load();
      comp.minSeverity.set('MEDIUM');
      expect(ids()).toEqual([1, 3, 2]);
      comp.minSeverity.set('HIGH');
      expect(ids()).toEqual([1]);
      comp.minSeverity.set('ALL');
      expect(ids()).toEqual([1, 3, 2, 4]);
    });

    it('does not reload: the filter works on the rows already fetched', async () => {
      await load();
      comp.minSeverity.set('HIGH');
      fixture.detectChanges();
      httpTesting.expectNone(r => r.url.includes('open-issues'));
    });

    it('combines with Hide stale', async () => {
      await load();
      comp.minSeverity.set('MEDIUM');
      comp.hideStale.set(true);
      expect(ids()).toEqual([1, 3]);
    });

    it('leaves the must-resolve badge counting every open issue', async () => {
      const el = await load();
      comp.minSeverity.set('HIGH');
      fixture.detectChanges();
      expect(comp.mustResolveCount()).toBe(1);
      expect(el.querySelector('[data-testid="open-issues-badge"]')!.textContent!.trim()).toBe('1');
    });

    it('says when nothing matches the filters, not that nothing is open', async () => {
      const el = await load([row(4, 'LOW')]);
      comp.minSeverity.set('HIGH');
      fixture.detectChanges();
      expect(emptyTitle(el)).toContain('No issues match the filters');
      expect(emptyTitle(el)).toContain('Lower the severity filter');
      expect(emptyTitle(el)).not.toContain('No open issues');
    });

    it('still says nothing is open when there are no issues at all', async () => {
      const el = await load([]);
      comp.minSeverity.set('HIGH');
      fixture.detectChanges();
      expect(emptyTitle(el)).toContain('No open issues');
    });

    it('has no axe-core violations with the selector in the toolbar', async () => {
      const el = await load();
      await expectNoAxeViolations(el);
    });
  });

  it('errorMessage set when HTTP request fails', async () => {
    fixture.detectChanges();
    const req = httpTesting.expectOne(r => r.url.includes('open-issues'));
    req.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });
    await flush();
    expect(comp.errorMessage()).toBe('Failed to load open issues.');
    expect(comp.loading()).toBe(false);
  });
});
