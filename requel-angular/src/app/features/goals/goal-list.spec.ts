import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GoalListComponent } from './goal-list';
import { GoalService } from '../../core/goal.service';
import { TagService } from '../../core/tag.service';
import { PermissionService } from '../../core/permission.service';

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

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));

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
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: new BehaviorSubject(convertToParamMap({})).asObservable() } },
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
    expect(headers).toContain('Status');
    const cells = Array.from(el.querySelectorAll('[data-testid="review-cell"]')).map(c => c.textContent?.trim());
    expect(cells).toEqual(['Approved', 'Draft']);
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
    expect(headers.slice(0, 2)).toEqual(['Name', 'Key']);
    const text = el.textContent ?? '';
    expect(text).toContain('GO-7Q2K9M');
    expect(text).toContain('GO-4HX0TA');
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
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 1]);
  });

  it('onNewGoal navigates to new goal', async () => {
    fixture.detectChanges();
    await flush();
    comp.onNewGoal();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 'new']);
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
    const link = el.querySelector('tbody tr.dt-row a.dt-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent?.trim()).toBe('Improve login');
    expect(link.getAttribute('href')).toBe('/projects/proj1/goals/1');

    // AC #3 - whole-row click still navigates to the same target (kept as a convenience)
    const row = el.querySelector('tbody tr.dt-row') as HTMLElement;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'goals', 1]);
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
});
