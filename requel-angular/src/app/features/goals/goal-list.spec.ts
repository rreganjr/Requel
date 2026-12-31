import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GoalListComponent } from './goal-list';
import { GoalService } from '../../core/goal.service';
import { TagService } from '../../core/tag.service';
import { PermissionService } from '../../core/permission.service';
import { DiagramService } from '../../core/diagram.service';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { ThemeService } from '../../core/theme.service';

const MOCK_GOALS = [
  { id: 1, version: 0, name: 'Improve login', text: 'Make login faster.', createdBy: 'alice',
    relationsFromThisGoal: null, relationsToThisGoal: null, referencedBy: null },
  { id: 2, version: 0, name: 'Add reporting', text: 'Support PDF reports.', createdBy: 'bob',
    relationsFromThisGoal: null, relationsToThisGoal: null, referencedBy: null }
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('GoalListComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let goalServiceMock: { listGoals: ReturnType<typeof vi.fn> };
  let tagServiceMock: { getTagsForProject: ReturnType<typeof vi.fn>; getEntitiesWithTag: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: GoalListComponent;
  let router: Router;
  let queryParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let diagramServiceMock: { goalGraph: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));
    queryParams$ = new BehaviorSubject(convertToParamMap({}));
    diagramServiceMock = {
      goalGraph: vi.fn().mockImplementation((_p: string, format = 'mermaid') => Promise.resolve(
        { type: 'goals', format, title: 'proj1: goals', text: format === 'plantuml' ? '@startuml' : 'flowchart BT' })),
      download: vi.fn(),
    };

    goalServiceMock = { listGoals: vi.fn().mockResolvedValue(MOCK_GOALS) };
    tagServiceMock = {
      getTagsForProject: vi.fn().mockResolvedValue([]),
      getEntitiesWithTag: vi.fn().mockResolvedValue([])
    };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true)
    };

    TestBed.configureTestingModule({
      imports: [GoalListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: queryParams$.asObservable() } },
        { provide: DiagramService, useValue: diagramServiceMock },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
        { provide: GoalService, useValue: goalServiceMock },
        { provide: TagService, useValue: tagServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock }
      ]
    });
    fixture = TestBed.createComponent(GoalListComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('goals() populated from goalService.listGoals on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(goalServiceMock.listGoals).toHaveBeenCalledWith('proj1');
    expect(comp.goals().length).toBe(2);
    expect(comp.goals()[0].name).toBe('Improve login');
    expect(comp.loading()).toBe(false);
  });

  it('shows each goal\'s review status and filters by it (#501)', async () => {
    goalServiceMock.listGoals.mockResolvedValue([
      { ...MOCK_GOALS[0], review: { status: 'Approved', changedSinceApproval: true } },
      { ...MOCK_GOALS[1], review: { status: 'Draft', changedSinceApproval: false } },
    ]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const headers = Array.from(el.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers).toContain('Review status');
    const cells = Array.from(el.querySelectorAll('[data-testid="review-cell"]')).map(c => c.textContent?.trim());
    expect(cells).toEqual(['Draft', 'Approved']); // by name
    expect(el.querySelectorAll('[data-testid="review-cell-changed"]').length).toBe(1);
    expect(el.querySelector('[data-testid="review-filter"]')).not.toBeNull();

    comp.reviewFilter.set('Changed');
    expect(comp.reviewFiltered().map(g => g.name)).toEqual(['Improve login']);
    comp.reviewFilter.set('Draft');
    expect(comp.reviewFiltered().map(g => g.name)).toEqual(['Add reporting']);
    comp.reviewFilter.set(null);
    expect(comp.reviewFiltered().length).toBe(2);
  });

  it('shows each goal\'s key in a Key column (#542)', async () => {
    goalServiceMock.listGoals.mockResolvedValue([
      { ...MOCK_GOALS[0], entityKey: 'GO-7Q2K9M' },
      { ...MOCK_GOALS[1], entityKey: 'GO-4HX0TA' },
    ]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const headers = Array.from(el.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers.slice(0, 2)).toEqual(['Goal', 'Key']);
    const text = el.textContent ?? '';
    expect(text).toContain('GO-7Q2K9M');
    expect(text).toContain('GO-4HX0TA');
  });

  describe('tag filter in the URL (#632)', () => {
    beforeEach(() => {
      tagServiceMock.getTagsForProject.mockResolvedValue([{ id: 7, name: 'Fares' }, { id: 8, name: 'Access' }]);
      tagServiceMock.getEntitiesWithTag.mockImplementation((id: number) =>
        Promise.resolve(id === 7 ? [{ entityType: 'Goal', entityId: 2 }] : []));
    });

    it('waits for the goals\' tags, then shows the ones with the tag', async () => {
      queryParams$.next(convertToParamMap({ tag: '7' }));
      let answer: (tags: unknown[]) => void = () => undefined;
      tagServiceMock.getTagsForProject.mockImplementation(() => new Promise(resolve => answer = resolve));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="goal-list-no-match"]')).toBeNull();
      answer([{ id: 7, name: 'Fares' }]);
      await flush();
      fixture.detectChanges();
      expect(comp.displayedGoals().map(g => g.id)).toEqual([2]);
      expect(comp.waitingForTags()).toBe(false);
    });

    it('a choice goes in the URL and back to the first page', () => {
      comp.chooseTag(7);
      expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { tag: '7', page: null } }));
      comp.chooseTag(null);
      expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { tag: null, page: null } }));
    });
  });

  it('canEdit() reflects permissionService.canEdit("Goal")', async () => {
    fixture.detectChanges();
    await flush();
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('Goal');
    expect(comp.canEdit()).toBe(true);
  });

  it('openGoal navigates to goal editor', async () => {
    fixture.detectChanges();
    await flush();
    comp.openGoal(MOCK_GOALS[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 1],
      { state: { listUrl: '/projects/proj1/goals' } });
  });

  it('onNewGoal navigates to new goal', async () => {
    fixture.detectChanges();
    await flush();
    comp.onNewGoal();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 'new'],
      { state: { listUrl: '/projects/proj1/goals' } });
  });

  it('errorMessage set when listGoals throws', async () => {
    goalServiceMock.listGoals.mockRejectedValue(new Error('Network error'));
    fixture.detectChanges();
    await flush();
    expect(comp.errorMessage()).toBe('Failed to load goals.');
    expect(comp.loading()).toBe(false);
  });

  it('renders the name as a real link and still navigates on row click (issue #129)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    // AC #2 - the name cell is a real link pointing at the goal editor route
    const link = el.querySelector('tbody tr.dt-row a.rq-item-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent?.trim()).toBe('Add reporting');
    expect(link.getAttribute('href')).toBe('/projects/proj1/goals/2');

    // AC #3 - whole-row click still navigates to the same target (kept as a convenience)
    const row = el.querySelector('tbody tr.dt-row') as HTMLElement;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 2],
      { state: { listUrl: '/projects/proj1/goals' } });
  });

  /**
   * Issue #276. The component used to snapshot the permission once, after its load, so a grant or
   * revoke arriving later changed nothing until the page was reloaded. Deriving it means the
   * control follows the service without the component re-running anything — which is exactly what
   * this asserts: the service's answer changes, nothing else is touched, and the control follows.
   */
  it('follows a permission change without re-running its load path', async () => {
    // The signal inside the stub is the point. `computed` only recomputes when a signal it read
    // has changed, so a stub returning a constant would memoize its first answer forever and this
    // test would pass against the old snapshot code too. The real service reads its `_permissions`
    // signal inside `hasPermission`, which is what makes the derivation work; this mirrors that.
    const granted = signal(false);
    permissionServiceMock.canEdit = vi.fn(() => granted());

    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(comp.canEdit()).toBe(false);

    granted.set(true);
    expect(comp.canEdit()).toBe(true);
  });

  describe('Table / Graph view (#577)', () => {
    it('shows the table and fetches no graph by default', async () => {
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(comp.view()).toBe('table');
      expect(diagramServiceMock.goalGraph).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('app-data-table')).not.toBeNull();
    });

    it('?view=graph replaces the table with the project goal graph', async () => {
      queryParams$.next(convertToParamMap({ view: 'graph' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(comp.view()).toBe('graph');
      expect(diagramServiceMock.goalGraph).toHaveBeenCalledWith('proj1');
      expect(comp.graph()?.text).toBe('flowchart BT');
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="goal-list-graph"]')).not.toBeNull();
      expect(el.querySelector('app-data-table')).toBeNull();
    });

    it('fetches the graph once per project across view switches', async () => {
      queryParams$.next(convertToParamMap({ view: 'graph' }));
      fixture.detectChanges();
      await flush();
      queryParams$.next(convertToParamMap({}));
      fixture.detectChanges();
      queryParams$.next(convertToParamMap({ view: 'graph' }));
      fixture.detectChanges();
      await flush();
      expect(diagramServiceMock.goalGraph).toHaveBeenCalledTimes(1);

      paramMap$.next(convertToParamMap({ name: 'proj2' }));
      fixture.detectChanges();
      await flush();
      expect(diagramServiceMock.goalGraph).toHaveBeenLastCalledWith('proj2');
    });

    it('shows the error when the graph fails to load', async () => {
      diagramServiceMock.goalGraph.mockRejectedValue(new Error('x'));
      queryParams$.next(convertToParamMap({ view: 'graph' }));
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="diagram-error"]').textContent)
        .toContain('could not be loaded');
    });

    it('downloads the goal graph as PlantUML', async () => {
      fixture.detectChanges();
      await flush();
      await comp.downloadPlantUml();
      expect(diagramServiceMock.goalGraph).toHaveBeenCalledWith('proj1', 'plantuml');
      expect(diagramServiceMock.download).toHaveBeenCalledWith(
        expect.objectContaining({ text: '@startuml' }), 'proj1-goals');
    });
  });
});
