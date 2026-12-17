import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { TraceabilityComponent } from './traceability';
import { TraceabilityService } from '../../core/traceability.service';
import { TraceabilityDto } from '../../models/traceability';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const TRACE: TraceabilityDto = {
  goals: [
    { id: 1, name: 'Fast checkout', realized: true,
      stakeholders: [{ entityType: 'Stakeholder', id: 20, name: 'Owner' }],
      actors: [{ entityType: 'Actor', id: 5, name: 'Clerk' }],
      stories: [{ entityType: 'Story', id: 6, name: 'Clerk scans' }],
      useCases: [{ entityType: 'UseCase', id: 7, name: 'Check out' }] },
    { id: 2, name: 'Fewer refunds', realized: false,
      stakeholders: [{ entityType: 'Stakeholder', id: 21, name: 'Sponsor' }], actors: [], stories: [], useCases: [] },
  ],
  gaps: [
    { kind: 'GOAL_NOT_REALIZED', entity: { entityType: 'Goal', id: 2, name: 'Fewer refunds' } },
    { kind: 'ACTOR_NOT_USED', entity: { entityType: 'Actor', id: 8, name: 'Auditor' } },
    { kind: 'SCENARIO_NOT_IN_USE_CASE', entity: { entityType: 'Scenario', id: 9, name: 'Stray' } },
    { kind: 'STAKEHOLDER_WITHOUT_GOAL', entity: { entityType: 'Stakeholder', id: 22, name: 'Quiet' } },
  ],
};

const flush = () => new Promise(r => setTimeout(r, 0));

describe('TraceabilityComponent (#497)', () => {
  let getTraceability: ReturnType<typeof vi.fn>;
  let queryParamMap: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  async function open() {
    const fixture = TestBed.createComponent(TraceabilityComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement as HTMLElement;
  const all = (fixture: { nativeElement: HTMLElement }, testid: string) =>
    Array.from(el(fixture).querySelectorAll(`[data-testid="${testid}"]`)) as HTMLElement[];

  beforeEach(() => {
    getTraceability = vi.fn().mockResolvedValue(TRACE);
    queryParamMap = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [TraceabilityComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ name: 'proj1' }) }, queryParamMap } },
        { provide: TraceabilityService, useValue: { getTraceability } },
      ],
    });
  });

  it('shows a row per goal with each referencing entity linked in its column', async () => {
    const fixture = await open();
    expect(getTraceability).toHaveBeenCalledWith('proj1');
    const rows = all(fixture, 'trace-goal-row');
    expect(rows).toHaveLength(2);
    const cells = Array.from(rows[0].querySelectorAll('td:not(.dt-actions-col)')).map(td => td.textContent!.replace(/\s+/g, ' ').trim());
    expect(cells).toEqual(['Fast checkout', 'Owner', 'Clerk', 'Clerk scans', 'Check out']);
    const links = Array.from(rows[0].querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(links).toEqual(['/projects/proj1/goals/1', '/projects/proj1/stakeholders/20',
      '/projects/proj1/actors/5', '/projects/proj1/stories/6', '/projects/proj1/use-cases/7']);
  });

  it('shows the key in front of each goal, reference and gap that has one (#542)', async () => {
    getTraceability.mockResolvedValue({
      goals: [{ ...TRACE.goals[0], entityKey: 'GO-7Q2K9M',
        actors: [{ entityType: 'Actor', id: 5, name: 'Clerk', entityKey: 'AC-2M8RXQ' }] }],
      gaps: [{ kind: 'ACTOR_NOT_USED', entity: { entityType: 'Actor', id: 8, name: 'Auditor', entityKey: 'AC-4HX0TA' } },
        { kind: 'STAKEHOLDER_WITHOUT_GOAL', entity: { entityType: 'Stakeholder', id: 22, name: 'Quiet' } }],
    });
    const fixture = await open();
    expect(all(fixture, 'trace-goal-key').map(k => k.textContent!.trim())).toEqual(['GO-7Q2K9M']);
    expect(all(fixture, 'trace-ref-key').map(k => k.textContent!.trim())).toEqual(['AC-2M8RXQ']);
    expect(all(fixture, 'trace-gap-key').map(k => k.textContent!.trim())).toEqual(['AC-4HX0TA']);
  });

  it('marks a goal nothing realizes, and only that one', async () => {
    const fixture = await open();
    const rows = all(fixture, 'trace-goal-row');
    expect(rows[0].querySelector('[data-testid="trace-not-realized"]')).toBeNull();
    expect(rows[1].querySelector('[data-testid="trace-not-realized"]')!.textContent).toContain('Not realized');
  });

  it('#609: marks a constraint and a goal realized through refining goals, not as unrealized', async () => {
    getTraceability.mockResolvedValue({ ...TRACE, goals: [
      { ...TRACE.goals[1], id: 2, name: 'Served over HTTPS', realized: false, status: 'CONSTRAINT' },
      { ...TRACE.goals[1], id: 3, name: 'Fast and reliable', realized: false, status: 'THROUGH_REFINING_GOALS' }] });
    const fixture = await open();
    const rows = all(fixture, 'trace-goal-row');
    expect(rows[0].querySelector('[data-testid="trace-constraint"]')!.textContent).toContain('Constraint');
    expect(rows[1].querySelector('[data-testid="trace-through-refining"]')!.textContent).toContain('Through refining goals');
    expect(rows.some(r => r.querySelector('[data-testid="trace-not-realized"]'))).toBe(false);
  });

  it('lists the gaps grouped by kind, in kind order, each linked', async () => {
    const fixture = await open();
    const groups = Array.from(el(fixture).querySelectorAll('[data-testid^="trace-gap-"]'))
      .map(g => g.getAttribute('data-testid'))
      .filter(id => id !== 'trace-gap-link');
    expect(groups).toEqual(['trace-gap-GOAL_NOT_REALIZED', 'trace-gap-ACTOR_NOT_USED',
      'trace-gap-SCENARIO_NOT_IN_USE_CASE', 'trace-gap-STAKEHOLDER_WITHOUT_GOAL']);
    const actorGap = all(fixture, 'trace-gap-ACTOR_NOT_USED')[0];
    expect(actorGap.textContent).toContain('Actors nothing uses');
    expect(actorGap.querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/actors/8');
    expect(el(fixture).textContent).toContain('Gaps 4');
  });

  it('says when there are no gaps, and when there are no goals', async () => {
    getTraceability.mockResolvedValue({ goals: [], gaps: [] });
    const fixture = await open();
    expect(all(fixture, 'trace-no-gaps')).toHaveLength(1);
    expect(all(fixture, 'trace-no-goals')).toHaveLength(1);
    expect(all(fixture, 'trace-goal-row')).toHaveLength(0);
  });

  it('shows an error and loads again on retry', async () => {
    getTraceability.mockRejectedValueOnce(new Error('boom'));
    const fixture = await open();
    expect(all(fixture, 'traceability-error')[0].textContent).toContain('Failed to load traceability.');
    await fixture.componentInstance.load();
    fixture.detectChanges();
    expect(all(fixture, 'trace-goal-row')).toHaveLength(2);
  });

  it('has no axe violations', async () => {
    const fixture = await open();
    await expectNoAxeViolations(el(fixture));
  });

  describe('the solution model (#586)', () => {
    const MODELED: TraceabilityDto = {
      goals: [{ ...TRACE.goals[0],
        elements: [{ entityType: 'SolutionElement', id: 30, name: 'Till' }],
        relationships: [{ entityType: 'ModelRelationship', id: 31, name: 'Clerk → Till' }] }],
      gaps: [
        ...TRACE.gaps,
        { kind: 'USE_CASE_NOT_REALIZED', entity: { entityType: 'UseCase', id: 40, name: 'Refund' } },
        { kind: 'ELEMENT_WITHOUT_USE_CASE', entity: { entityType: 'SolutionElement', id: 41, name: 'Ledger' } },
      ],
      modeled: true,
    };
    const headers = (fixture: { nativeElement: HTMLElement }) =>
      Array.from(el(fixture).querySelectorAll('th')).map(th => th.textContent!.trim())
        .filter(Boolean);

    it('adds the model columns only to a project with a model', async () => {
      const plain = await open();
      expect(headers(plain)).not.toContain('Solution elements');

      getTraceability.mockResolvedValue(MODELED);
      const fixture = await open();
      expect(headers(fixture)).toEqual(expect.arrayContaining(['Solution elements', 'Relationships']));
      const row = all(fixture, 'trace-goal-row')[0];
      const links = Array.from(row.querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links).toEqual(expect.arrayContaining(['/projects/proj1/model/elements/30',
        '/projects/proj1/model/relationships/31']));
      expect(row.textContent).toContain('Clerk → Till');
    });

    it('lists the model gaps after the others, each linked', async () => {
      getTraceability.mockResolvedValue(MODELED);
      const fixture = await open();
      const element = all(fixture, 'trace-gap-ELEMENT_WITHOUT_USE_CASE')[0];
      expect(element.textContent).toContain('Solution elements that realize no use case');
      expect(element.querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/model/elements/41');
      expect(all(fixture, 'trace-gap-USE_CASE_NOT_REALIZED')[0].textContent).toContain('Refund');
    });

    it('filters the gaps by the kinds in the URL and counts what it shows', async () => {
      getTraceability.mockResolvedValue(MODELED);
      queryParamMap.next(convertToParamMap({ kinds: 'ELEMENT_WITHOUT_USE_CASE,ACTOR_NOT_USED,NOPE' }));
      const fixture = await open();
      const groups = Array.from(el(fixture).querySelectorAll('section[data-testid^="trace-gap-"]'))
        .map(g => g.getAttribute('data-testid'));
      expect(groups).toEqual(['trace-gap-ACTOR_NOT_USED', 'trace-gap-ELEMENT_WITHOUT_USE_CASE']);
      expect(all(fixture, 'trace-gaps-count')[0].textContent!.trim()).toBe('2 of 6');
      expect(fixture.componentInstance.selectedKinds()).toEqual(['ACTOR_NOT_USED', 'ELEMENT_WITHOUT_USE_CASE']);
    });

    it('keeps the chosen kinds in the URL, in kind order, and clears them', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = await open();
      fixture.componentInstance.chooseKinds(['STAKEHOLDER_WITHOUT_GOAL', 'GOAL_NOT_REALIZED']);
      fixture.detectChanges();
      expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
        queryParams: { kinds: 'GOAL_NOT_REALIZED,STAKEHOLDER_WITHOUT_GOAL' }, replaceUrl: true }));
      expect(all(fixture, 'trace-gaps-count')[0].textContent!.trim()).toBe('2 of 4');
      fixture.componentInstance.chooseKinds(null);
      fixture.detectChanges();
      expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { kinds: null } }));
      expect(all(fixture, 'trace-gaps-count')[0].textContent!.trim()).toBe('4');
    });

    it('says when the filter leaves no gaps, and offers no filter when there are none', async () => {
      queryParamMap.next(convertToParamMap({ kinds: 'USE_CASE_NOT_REALIZED' }));
      const filtered = await open();
      expect(all(filtered, 'trace-no-filtered-gaps')).toHaveLength(1);
      expect(all(filtered, 'trace-no-gaps')).toHaveLength(0);

      getTraceability.mockResolvedValue({ goals: [], gaps: [] });
      const empty = await open();
      expect(all(empty, 'trace-kind-filter')).toHaveLength(0);
    });

    it('has no axe violations with the model and the filter', async () => {
      getTraceability.mockResolvedValue(MODELED);
      queryParamMap.next(convertToParamMap({ kinds: 'ELEMENT_WITHOUT_USE_CASE' }));
      const fixture = await open();
      await expectNoAxeViolations(el(fixture));
    });
  });
});
