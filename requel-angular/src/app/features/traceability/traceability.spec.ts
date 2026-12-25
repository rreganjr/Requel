import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Component } from '@angular/core';
import { TraceabilityComponent } from './traceability';
import { TraceabilityGapsViewComponent } from './traceability-gaps-view';
import { TraceabilityService } from '../../core/traceability.service';
import { GoalTraceDto, TraceabilityCoverageDto, TraceabilityDto } from '../../models/traceability';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

@Component({ template: '' })
class BlankComponent {}

const BASE = '/projects/proj1/traceability';
const goal = (id: number, name: string, over: Partial<GoalTraceDto> = {}): GoalTraceDto => ({ id, name, realized: false,
  status: 'NOT_REALIZED', stakeholders: [], actors: [], stories: [], useCases: [], ...over });

const TRACE: TraceabilityDto = {
  goals: [
    goal(1, 'Fast checkout', { realized: true, status: 'REALIZED', entityKey: 'GO-7Q2K9M',
      stakeholders: [{ entityType: 'Stakeholder', id: 20, name: 'Owner' }],
      actors: [{ entityType: 'Actor', id: 5, name: 'Clerk', entityKey: 'AC-2M8RXQ' }],
      stories: [{ entityType: 'Story', id: 6, name: 'Clerk scans' }],
      useCases: [{ entityType: 'UseCase', id: 7, name: 'Check out', entityKey: 'UC-XAPEF2' }] }),
    goal(2, 'Fewer refunds'),
  ],
  gaps: [
    { kind: 'GOAL_NOT_REALIZED', entity: { entityType: 'Goal', id: 2, name: 'Fewer refunds' } },
    { kind: 'ACTOR_NOT_USED', entity: { entityType: 'Actor', id: 8, name: 'Auditor', entityKey: 'AC-4HX0TA' } },
    // One story with both of a story's gaps.
    { kind: 'STORY_WITHOUT_GOAL', entity: { entityType: 'Story', id: 9, name: 'Stray story' } },
    { kind: 'STORY_NOT_IN_USE_CASE', entity: { entityType: 'Story', id: 9, name: 'Stray story' } },
  ],
};
const MODELED: TraceabilityDto = {
  goals: [{ ...TRACE.goals[0], elements: [{ entityType: 'SolutionElement', id: 30, name: 'Till' }],
    relationships: [{ entityType: 'ModelRelationship', id: 31, name: 'Clerk → Till' }] }],
  gaps: [...TRACE.gaps,
    { kind: 'USE_CASE_WITHOUT_GOAL', entity: { entityType: 'UseCase', id: 40, name: 'Refund' } },
    { kind: 'USE_CASE_NOT_REALIZED', entity: { entityType: 'UseCase', id: 40, name: 'Refund' } },
    { kind: 'USE_CASE_NOT_REALIZED', entity: { entityType: 'UseCase', id: 42, name: 'Exchange' } },
    { kind: 'ELEMENT_WITHOUT_USE_CASE', entity: { entityType: 'SolutionElement', id: 41, name: 'Ledger' } }],
  modeled: true,
};
const c = (entityType: string, eligibleCount: number, withGapsCount: number): TraceabilityCoverageDto =>
  ({ entityType, eligibleCount, withGapsCount });
const COVERAGE = [c('Goal', 2, 1), c('UseCase', 1, 0), c('SolutionElement', 0, 0), c('Stakeholder', 1, 0),
  c('Actor', 2, 1), c('Scenario', 0, 0), c('Story', 2, 1)];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('TraceabilityComponent (#497, #617)', () => {
  let getTraceability: ReturnType<typeof vi.fn>;
  let getCoverage: ReturnType<typeof vi.fn>;
  let harness: RouterTestingHarness;

  async function settle() {
    await flush();
    harness.detectChanges();
    await flush();
    harness.detectChanges();
  }
  async function open(url = '') {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(BASE + url);
    await settle();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const all = (testid: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
  const at = (testid: string) => all(testid)[0];
  const text = (testid: string) => at(testid)?.textContent?.replace(/\s+/g, ' ').trim();
  const url = () => decodeURIComponent(TestBed.inject(Router).url).replace(BASE, '');
  const follow = async (testid: string, index = 0) => { all(testid)[index].click(); await settle(); };
  const type = async (testid: string, value: string) => {
    const input = at(testid) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const groups = () => Array.from(el().querySelectorAll('section[data-testid^="trace-gap-"]'))
    .map(g => g.getAttribute('data-testid')!.replace('trace-gap-', ''));

  beforeEach(() => {
    getTraceability = vi.fn().mockResolvedValue(TRACE);
    getCoverage = vi.fn().mockResolvedValue(COVERAGE);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projects/:name/traceability', component: TraceabilityComponent },
          { path: '**', component: BlankComponent }]),
        { provide: TraceabilityService, useValue: { getTraceability, getCoverage } },
      ],
    });
  });

  describe('views', () => {
    const current = () => el().querySelector('.views [aria-current="page"]')!.getAttribute('data-testid');

    it('opens Coverage, without reading the goals and gaps', async () => {
      await open();
      expect(current()).toBe('trace-view-coverage');
      expect(getCoverage).toHaveBeenCalledWith('proj1');
      expect(getTraceability).not.toHaveBeenCalled();
      expect(at('trace-badge-gaps')).toBeUndefined();
    });

    it('reads the goals and gaps once, when a view needs them, then shows both badges', async () => {
      await open();
      await follow('trace-view-gaps');
      expect(url()).toBe('?view=gaps');
      expect(text('trace-badge-gaps')).toBe('4'); // findings, not items
      expect(text('trace-badge-goals')).toBe('2');
      await follow('trace-view-goals');
      await follow('trace-view-coverage');
      expect(url()).toBe('');
      expect(getTraceability).toHaveBeenCalledTimes(1);
      expect(text('trace-badge-gaps')).toBe('4');
    });

    it.each([
      ['?kinds=ACTOR_NOT_USED', 'trace-view-gaps'], // a link from before the views
      ['?kinds=NOPE', 'trace-view-coverage'],
      ['?view=nope', 'trace-view-coverage'],
      ['?view=goals&kinds=ACTOR_NOT_USED', 'trace-view-goals'],
      ['?goal=GO-7Q2K9M', 'trace-view-goals'],
    ])('opens %s at %s', async (query, view) => {
      await open(query);
      expect(current()).toBe(view);
    });

    it('drops the answers for a project that is no longer open', async () => {
      const release: Record<string, (t: TraceabilityDto) => void> = {};
      getTraceability.mockImplementation((name: string) => new Promise(r => { release[name] = r; }));
      await open('?view=gaps');
      await harness.navigateByUrl('/projects/other/traceability?view=gaps');
      release['other']({ goals: [], gaps: [TRACE.gaps[1]] });
      await settle();
      release['proj1'](TRACE);
      await settle();
      expect(text('trace-badge-gaps')).toBe('1');
      expect(getCoverage).toHaveBeenLastCalledWith('other');
    });
  });

  describe('Coverage', () => {
    const row = (id: string) => at('trace-coverage-' + id);

    it('lists all checked items first, then each type with its count and bar', async () => {
      await open();
      const rows = Array.from(el().querySelectorAll('tbody tr')).map(r => r.getAttribute('data-testid'));
      expect(rows).toEqual(['all', 'Goal', 'UseCase', 'Stakeholder', 'Actor', 'Scenario', 'Story'].map(t => 'trace-coverage-' + t));
      expect(row('all').querySelector('.count')!.textContent).toBe('3 of 8 with gaps');
      expect(row('Story').querySelector('.count')!.textContent).toBe('1 of 2 with gaps');
      expect(Array.from(row('all').querySelectorAll<HTMLElement>('app-coverage-bar span')).map(s => s.style.flexGrow))
        .toEqual(['5', '3']);
      expect(row('UseCase').textContent).toContain('No gaps');
      expect(row('UseCase').querySelector('a')).toBeNull();
      expect(row('Scenario').textContent).toContain('No items to check');
      expect(row('Scenario').querySelector('app-coverage-bar')).toBeNull();
    });

    it('describes and links the model checks only for a project with a solution model', async () => {
      await open();
      expect(row('UseCase').querySelector('.checks')!.textContent!.trim()).toBe('Goal links');
      TestBed.resetTestingModule();
      getCoverage.mockResolvedValue([c('UseCase', 3, 2), c('SolutionElement', 2, 1)]);
      TestBed.configureTestingModule({ providers: [
        provideRouter([{ path: 'projects/:name/traceability', component: TraceabilityComponent }]),
        { provide: TraceabilityService, useValue: { getTraceability, getCoverage } }] });
      await open();
      expect(row('UseCase').querySelector('.checks')!.textContent!.trim()).toBe('Goal links and model relationships');
      expect(decodeURIComponent(row('UseCase').querySelector('a')!.getAttribute('href')!))
        .toBe(BASE + '?view=gaps&kinds=USE_CASE_WITHOUT_GOAL,USE_CASE_NOT_REALIZED');
      expect(row('Goal').textContent).toContain('Not available');
    });

    it('View gaps opens the type\'s gaps, unfolded, and moves the focus to the first', async () => {
      await open();
      row('Story').querySelector('a')!.click();
      await settle();
      expect(url()).toBe('?view=gaps&kinds=STORY_WITHOUT_GOAL,STORY_NOT_IN_USE_CASE');
      expect(groups()).toEqual(['STORY_WITHOUT_GOAL', 'STORY_NOT_IN_USE_CASE']);
      expect(document.activeElement!.textContent).toContain('Stories without a goal');
      expect(document.activeElement!.getAttribute('aria-expanded')).toBe('true');
    });

    it('View all gaps shows every gap', async () => {
      await open();
      await follow('trace-view-all-gaps');
      expect(url()).toBe('?view=gaps');
      expect(groups()).toHaveLength(4);
    });

    it('says when there is nothing to check at all', async () => {
      getCoverage.mockResolvedValue(COVERAGE.map(x => c(x.entityType, 0, 0)));
      await open();
      expect(row('all').textContent).toContain('No items to check yet');
      expect(row('all').querySelector('app-coverage-bar')).toBeNull();
    });

    it('can fail and be tried again without the other views', async () => {
      getCoverage.mockRejectedValueOnce(new Error('boom'));
      await open();
      expect(at('trace-coverage-error').textContent).toContain("Coverage isn't available right now.");
      expect(el().textContent).not.toContain('with gaps');
      await follow('trace-view-gaps');
      expect(groups()).toHaveLength(4);
      await follow('trace-view-coverage');
      at('error-state-retry').querySelector('button')!.click();
      await settle();
      expect(row('all').textContent).toContain('3 of 8 with gaps');
    });
  });

  describe('Gaps', () => {
    it('groups the findings by missing link, in kind order, each linked; one item can be in two', async () => {
      await open('?view=gaps');
      expect(text('trace-gaps-count')).toBe('4 findings');
      expect(groups()).toEqual(['GOAL_NOT_REALIZED', 'ACTOR_NOT_USED', 'STORY_WITHOUT_GOAL', 'STORY_NOT_IN_USE_CASE']);
      const actor = at('trace-gap-ACTOR_NOT_USED');
      expect(actor.textContent).toContain('Actors that nothing uses');
      expect(actor.querySelector('[data-testid="trace-gap-key"]')!.textContent).toBe('AC-4HX0TA');
      const link = actor.querySelector('a')!;
      expect(link.getAttribute('href')).toBe('/projects/proj1/actors/AC-4HX0TA');
      expect(link.getAttribute('aria-label')).toBe('Open actor: Auditor');
      expect(at('trace-gap-STORY_WITHOUT_GOAL').textContent).toContain('Stray story');
      expect(at('trace-gap-STORY_NOT_IN_USE_CASE').textContent).toContain('Stray story');
      expect(document.activeElement).toBe(document.body); // nothing took the focus
    });

    it('filters by type, then by one missing link, and back to all', async () => {
      getTraceability.mockResolvedValue(MODELED);
      await open('?view=gaps');
      expect(Array.from(el().querySelectorAll('.chips a')).map(a => a.textContent!.replace(/\s+/g, ' ').trim())).toEqual(
        ['All gaps 8', 'Goals 1', 'Use cases 3', 'Solution elements 1', 'Actors 1', 'Stories 2']);
      await follow('trace-type-UseCase');
      expect(url()).toBe('?view=gaps&kinds=USE_CASE_WITHOUT_GOAL,USE_CASE_NOT_REALIZED');
      expect(text('trace-gaps-count')).toBe('Showing 3 of 8 findings');
      expect(at('trace-type-UseCase').getAttribute('aria-current')).toBe('true');
      await follow('trace-kind-USE_CASE_NOT_REALIZED');
      expect(groups()).toEqual(['USE_CASE_NOT_REALIZED']);
      expect(at('trace-type-UseCase').getAttribute('aria-current')).toBe('true');
      expect(text('trace-gaps-count')).toBe('Showing 2 of 8 findings');
      await follow('trace-type-all');
      expect(url()).toBe('?view=gaps');
      expect(groups()).toHaveLength(7);
    });

    it('keeps an older link\'s kinds of several types, in kind order, ignoring an unknown one', async () => {
      getTraceability.mockResolvedValue(MODELED);
      await open('?kinds=ELEMENT_WITHOUT_USE_CASE,ACTOR_NOT_USED,NOPE');
      expect(groups()).toEqual(['ACTOR_NOT_USED', 'ELEMENT_WITHOUT_USE_CASE']);
      expect(text('trace-gaps-count')).toBe('Showing 2 of 8 findings');
      expect(el().querySelector('.chips [aria-current]')).toBeNull();
    });

    it('finds a gap by name or key within the filter, and clears both', async () => {
      await open('?view=gaps');
      await type('trace-gap-search', 'stray');
      expect(text('trace-gaps-count')).toBe('Showing 2 of 4 findings');
      await type('trace-gap-search', 'ac-4hx');
      expect(groups()).toEqual(['ACTOR_NOT_USED']);
      await follow('trace-type-Goal');
      expect(at('trace-no-filtered-gaps').textContent).toContain('No gap matches');
      at('empty-state-action').querySelector('button')!.click();
      await settle();
      expect(url()).toBe('?view=gaps');
      expect(groups()).toHaveLength(4);
      expect((at('trace-gap-search') as HTMLInputElement).value).toBe('');
    });

    it('folds a group away, and unfolds it for a new filter', async () => {
      await open('?view=gaps');
      const button = () => at('trace-gap-ACTOR_NOT_USED').querySelector('button')!;
      const list = () => el().querySelector<HTMLElement>('#gap-list-ACTOR_NOT_USED')!;
      button().click();
      await settle();
      expect([button().getAttribute('aria-expanded'), list().hidden]).toEqual(['false', true]);
      await follow('trace-type-Actor');
      expect([button().getAttribute('aria-expanded'), list().hidden]).toEqual(['true', false]);
    });

    it('tells a project without gaps from one without anything to check', async () => {
      getTraceability.mockResolvedValue({ goals: [], gaps: [] });
      await open('?view=gaps');
      expect(at('trace-no-gaps').textContent).toContain('Every checked item has the links it needs.');
      expect(at('trace-gap-search')).toBeUndefined();
      expect(harness.routeDebugElement!.query(d => d.componentInstance instanceof TraceabilityGapsViewComponent)).toBeTruthy();
      TestBed.resetTestingModule();
      getCoverage.mockResolvedValue(COVERAGE.map(x => c(x.entityType, 0, 0)));
      TestBed.configureTestingModule({ providers: [
        provideRouter([{ path: 'projects/:name/traceability', component: TraceabilityComponent }]),
        { provide: TraceabilityService, useValue: { getTraceability, getCoverage } }] });
      await open('?view=gaps');
      expect(at('trace-no-gaps').textContent).toContain('Nothing to check yet');
    });

    it('shows an error, apart from an empty list, and loads again on retry', async () => {
      getTraceability.mockRejectedValueOnce(new Error('boom'));
      await open('?view=gaps');
      expect(at('traceability-error').textContent).toContain('Failed to load traceability.');
      expect(at('trace-no-gaps')).toBeUndefined();
      at('error-state-retry').querySelector('button')!.click();
      await settle();
      expect(groups()).toHaveLength(4);
    });
  });

  describe('Goal links', () => {
    const STATUSES: TraceabilityDto = { gaps: [], goals: [
      TRACE.goals[0], TRACE.goals[1],
      goal(3, 'Served over HTTPS', { status: 'CONSTRAINT' }), goal(4, 'Fast and reliable', { status: 'THROUGH_REFINING_GOALS' })] };
    const names = () => all('trace-goal-item').map(g => g.querySelector('.goal-name')!.textContent);

    it('lists the goals with their status, and none selected', async () => {
      getTraceability.mockResolvedValue(STATUSES);
      await open('?view=goals');
      expect(text('trace-goals-count')).toBe('4 goals · 1 with gaps');
      expect(all('trace-goal-item').map(g => g.querySelector('app-tag')!.textContent!.trim())).toEqual(
        ['Realized', 'Gap', 'Constraint', 'Through refining goals']);
      expect(at('trace-goal-detail')).toBeUndefined();
      expect(at('trace-choose-goal')).toBeDefined();
    });

    it('selects a goal, by key in the URL, and lists its references with links', async () => {
      await open('?view=goals');
      await follow('trace-goal-item');
      expect(url()).toBe('?view=goals&goal=GO-7Q2K9M');
      expect(at('trace-goal-item').getAttribute('aria-current')).toBe('true');
      expect(text('trace-goal-title')).toBe('Fast checkout');
      expect(at('trace-open-goal').getAttribute('href')).toBe('/projects/proj1/goals/GO-7Q2K9M?tab=traceability');
      const links = (id: string) => Array.from(at(id).querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links('trace-detail-use-cases')).toEqual(['/projects/proj1/use-cases/UC-XAPEF2']);
      expect(links('trace-detail-other')).toEqual(['/projects/proj1/stories/6', '/projects/proj1/stakeholders/20',
        '/projects/proj1/actors/AC-2M8RXQ']);
      expect(at('trace-detail-model')).toBeUndefined();
      await follow('trace-goal-item', 1);
      expect(url()).toBe('?view=goals&goal=2'); // no key, so the id
      expect(at('trace-detail-use-cases').textContent).toContain('No use cases reference this goal.');
    });

    it('shows the solution model behind the goal when the project has one', async () => {
      getTraceability.mockResolvedValue(MODELED);
      await open('?view=goals&goal=go-7q2k9m');
      const links = Array.from(at('trace-detail-model').querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links).toEqual(['/projects/proj1/model/elements/30', '/projects/proj1/model/relationships/31']);
    });

    it('selects nothing for a goal that isn\'t there', async () => {
      await open('?view=goals&goal=GO-NOPE00');
      expect(all('trace-goal-item')).toHaveLength(2);
      expect(at('trace-choose-goal')).toBeDefined();
    });

    it('searches by name or key and says when nothing matches', async () => {
      await open('?view=goals');
      await type('trace-goal-search', '7q2');
      expect(names()).toEqual(['Fast checkout']);
      expect(text('trace-goals-shown')).toBe('Showing 1 of 2 goals');
      await type('trace-goal-search', 'nothing like it');
      expect(at('trace-no-filtered-goals')).toBeDefined();
      at('empty-state-action').querySelector('button')!.click();
      await settle();
      expect(names()).toHaveLength(2);
    });

    it('pages the list, starting at the selected goal\'s page', async () => {
      getTraceability.mockResolvedValue({ gaps: [], goals: Array.from({ length: 19 }, (_, i) => goal(i + 1, `Goal ${i + 1}`)) });
      await open('?view=goals&goal=12');
      expect(names()).toEqual(['Goal 9', 'Goal 10', 'Goal 11', 'Goal 12', 'Goal 13', 'Goal 14', 'Goal 15', 'Goal 16']);
      expect(text('trace-goals-shown')).toBe('Showing 9–16 of 19 goals');
      at('trace-goals-next').querySelector('button')!.click();
      await settle();
      expect(names()).toEqual(['Goal 17', 'Goal 18', 'Goal 19']);
      expect(text('trace-goal-title')).toBe('Goal 12');
    });

    it('says when there are no goals, without a matrix to open', async () => {
      getTraceability.mockResolvedValue({ goals: [], gaps: [] });
      await open('?view=goals&matrix=1');
      expect(at('trace-no-goals')).toBeDefined();
      expect(at('trace-open-matrix')).toBeUndefined();
    });
  });

  describe('the matrix', () => {
    const headers = () => Array.from(el().querySelectorAll('th')).map(th => th.textContent!.trim()).filter(Boolean);

    it('opens from Goal links and goes back to the selected goal', async () => {
      await open('?view=goals&goal=GO-7Q2K9M');
      await follow('trace-open-matrix');
      expect(url()).toBe('?view=goals&goal=GO-7Q2K9M&matrix=1');
      expect(all('trace-goal-row')).toHaveLength(2);
      await follow('trace-close-matrix');
      expect(url()).toBe('?view=goals&goal=GO-7Q2K9M');
      expect(text('trace-goal-title')).toBe('Fast checkout');
    });

    it('shows a row per goal with its key and each referencing entity linked in its column (#497, #542)', async () => {
      await open('?view=goals&matrix=1');
      const rows = all('trace-goal-row');
      expect(rows).toHaveLength(2);
      const links = Array.from(rows[0].querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links).toEqual(['/projects/proj1/goals/GO-7Q2K9M', '/projects/proj1/stakeholders/20',
        '/projects/proj1/actors/AC-2M8RXQ', '/projects/proj1/stories/6', '/projects/proj1/use-cases/UC-XAPEF2']);
      expect(at('trace-goal-key').textContent).toBe('GO-7Q2K9M');
      expect(all('trace-ref-key').map(k => k.textContent)).toEqual(['AC-2M8RXQ', 'UC-XAPEF2']);
      expect(rows[0].querySelector('[data-testid="trace-not-realized"]')).toBeNull();
      expect(rows[1].querySelector('[data-testid="trace-not-realized"]')!.textContent).toContain('Not realized');
      expect(headers()).not.toContain('Solution elements');
    });

    it('#609: marks a constraint and a goal realized through refining goals, not as unrealized', async () => {
      getTraceability.mockResolvedValue({ gaps: [], goals: [goal(2, 'Served over HTTPS', { status: 'CONSTRAINT' }),
        goal(3, 'Fast and reliable', { status: 'THROUGH_REFINING_GOALS' })] });
      await open('?view=goals&matrix=1');
      const rows = all('trace-goal-row');
      expect(rows[0].querySelector('[data-testid="trace-constraint"]')!.textContent).toContain('Constraint');
      expect(rows[1].querySelector('[data-testid="trace-through-refining"]')!.textContent).toContain('Through refining goals');
      expect(at('trace-not-realized')).toBeUndefined();
    });

    it('adds the model columns to a project with a model (#586)', async () => {
      getTraceability.mockResolvedValue(MODELED);
      await open('?view=goals&matrix=1');
      expect(headers()).toEqual(expect.arrayContaining(['Solution elements', 'Relationships']));
      const links = Array.from(at('trace-goal-row').querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links).toEqual(expect.arrayContaining(['/projects/proj1/model/elements/30',
        '/projects/proj1/model/relationships/31']));
    });
  });

  it.each(['', '?view=gaps', '?view=gaps&kinds=STORY_WITHOUT_GOAL', '?view=goals&goal=GO-7Q2K9M', '?view=goals&matrix=1'])(
    'has no axe violations at %s', async query => {
      await open(query);
      await expectNoAxeViolations(el());
    });
});
