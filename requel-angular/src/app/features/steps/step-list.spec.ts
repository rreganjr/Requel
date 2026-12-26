import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, Params } from '@angular/router';
import { StepListComponent } from './step-list';
import { ScenarioService } from '../../core/scenario.service';
import { StepSummaryDto } from '../../models/scenario';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { FakeListRoute } from '../../shared/testing/list-route';

// #505: a shared step, a single-use step, and a step with a HIGH open issue and a named actor.
const STEPS: StepSummaryDto[] = [
  { id: 1, name: 'enters the order', scenarioType: 'Primary', usedIn: 2, openIssues: 0,
    actorRole: 'PRIMARY_ACTOR', displayName: 'Primary actor enters the order' },
  { id: 2, name: 'Clerk counts the shelf', scenarioType: 'Optional', usedIn: 1, openIssues: 0 },
  { id: 3, name: 'prints a receipt', scenarioType: 'Primary', usedIn: 1, openIssues: 2,
    highestOpenSeverity: 'HIGH', actorRole: 'NAMED', actorName: 'Printer', displayName: 'Printer prints a receipt' },
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('StepListComponent (#505)', () => {
  let listSteps: ReturnType<typeof vi.fn>;
  let router: Router;
  let route: FakeListRoute;

  async function open(queryParams: Params = {}) {
    route = new FakeListRoute(queryParams);
    TestBed.overrideProvider(ActivatedRoute, route.provider);
    const fixture = TestBed.createComponent(StepListComponent);
    router = TestBed.inject(Router);
    route.follow(router);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const rows = (fixture: { nativeElement: HTMLElement }) =>
    Array.from(fixture.nativeElement.querySelectorAll('[data-testid="step-row"]')) as HTMLElement[];
  const names = (fixture: { nativeElement: HTMLElement; detectChanges(): void }) => {
    fixture.detectChanges();
    return Array.from(fixture.nativeElement.querySelectorAll('[data-testid="step-row"] .rq-item-link'))
      .map(a => a.textContent!.trim());
  };
  const type = (fixture: { nativeElement: HTMLElement }, text: string) => {
    const box = fixture.nativeElement.querySelector<HTMLInputElement>('[data-testid="data-table-search"]')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
  };

  beforeEach(() => {
    listSteps = vi.fn().mockResolvedValue(STEPS);
    TestBed.configureTestingModule({
      imports: [StepListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {} },
        { provide: ScenarioService, useValue: { listSteps } },
      ],
    });
  });

  it('lists every step with who does it, its usage and its open issues', async () => {
    const fixture = await open();
    expect(listSteps).toHaveBeenCalledWith('proj1');
    const r = rows(fixture);
    expect(r).toHaveLength(3);
    const text = r.map(row => row.textContent!.replace(/\s+/g, ' '));
    // By name.
    expect(text[1]).toContain('Enters the order');
    expect(text[1]).toContain('Primary actor');
    expect(text[1]).toContain('2 scenarios');
    expect(text[0]).toContain('1 scenario');
    expect(text[2]).toContain('Printer');
    const issues = r.map(row => row.querySelector('[data-testid="step-open-issues"]')!.textContent!.trim());
    expect(issues).toEqual(['0', '0', '2 open, High']);
    expect(fixture.nativeElement.querySelector('[data-testid="step-list-summary"]')!.textContent).toBe('3 steps · 1 shared across scenarios');
  });

  it('a shared step\'s count goes to where it is used, and Open step to its page (#628)', async () => {
    const fixture = await open({ shared: '1' });
    const row = rows(fixture)[0];
    expect(rows(fixture)).toHaveLength(1);
    const count = row.querySelector<HTMLAnchorElement>('[data-testid="step-shared"]')!;
    expect(count.getAttribute('href')).toBe('/projects/proj1/steps/1#used-in');
    expect(row.querySelector('[data-testid="step-open"]')!.getAttribute('href')).toBe('/projects/proj1/steps/1');
    // The link opens the page; the row under it doesn't open it a second time, without the place on it.
    const follow = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.mocked(router.navigate).mockClear();
    count.click();
    expect(follow).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('"Has open issues" shows only the step with issues, and goes in the URL', async () => {
    const fixture = await open();
    fixture.componentInstance.setWithIssues(true);
    fixture.detectChanges();
    expect(names(fixture)).toEqual(['Prints a receipt']);
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
      replaceUrl: true, queryParams: { issues: '1', page: null } }));
    expect(route.query).toEqual({ issues: '1' });
  });

  it('"Shared" shows only the step used by more than one scenario', async () => {
    const fixture = await open();
    fixture.componentInstance.setShared(true);
    expect(names(fixture)).toEqual(['Enters the order']);
  });

  it('filters by type and by name, including the name as it reads', async () => {
    const fixture = await open();
    expect(fixture.componentInstance.typeOptions()).toEqual(['Optional', 'Primary']);
    fixture.componentInstance.setType('Optional');
    expect(names(fixture)).toEqual(['Clerk counts the shelf']);
    fixture.componentInstance.setType(null);
    await flush();
    type(fixture, 'printer');
    expect(names(fixture)).toEqual(['Prints a receipt']);
    await flush();
    expect(route.query).toEqual({ q: 'printer' });
  });

  it('restores its filters from the URL', async () => {
    const fixture = await open({ q: 'order', type: 'Primary', shared: '1' });
    expect(names(fixture)).toEqual(['Enters the order']);
    const search = fixture.nativeElement.querySelector('[data-testid="data-table-search"]') as HTMLInputElement;
    expect(search.value).toBe('order');
    expect(fixture.componentInstance.shared()).toBe(true);
  });

  it('opens a step page telling it where Back goes: this list as it is', async () => {
    const fixture = await open({ q: 'order', shared: '1' });
    rows(fixture)[0].click();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'steps', 1],
      { state: { listUrl: '/projects/proj1/steps?q=order&shared=1' } });
    const link = rows(fixture)[0].querySelector('a.rq-item-link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/projects/proj1/steps/1');
  });

  it('says when there are no steps, and when none match', async () => {
    listSteps.mockResolvedValue([]);
    const empty = await open();
    expect(empty.nativeElement.textContent).toContain('No steps yet');

    listSteps.mockResolvedValue(STEPS);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StepListComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: {} },
        { provide: ScenarioService, useValue: { listSteps } }],
    });
    const none = await open({ q: 'zzz' });
    expect(none.nativeElement.textContent).toContain('No steps match “zzz”');
  });

  it('shows an error when the steps cannot be loaded', async () => {
    listSteps.mockRejectedValue(new Error('boom'));
    const fixture = await open();
    expect(fixture.nativeElement.querySelector('[data-testid="step-list-error"]')!.textContent)
      .toContain('Failed to load steps.');
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    await expectNoAxeViolations(fixture.nativeElement);
  });
});
