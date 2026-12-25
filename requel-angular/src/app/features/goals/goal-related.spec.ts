import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AnnouncerService } from '../../core/announcer.service';
import { DiagramService } from '../../core/diagram.service';
import { ThemeService } from '../../core/theme.service';
import { GoalDto } from '../../models/goal';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { GoalRelatedComponent } from './goal-related';
import { RelatedGoal } from './related-goals';

const flush = () => new Promise(r => setTimeout(r, 0));
const LONG = 'Keep every fare in reach of every rider '.repeat(5).trim();
const relation = (id: number, goalName: string, goalKey: string | null = null) =>
  ({ id, version: 0, goalId: id + 10, goalName, goalKey, relationType: 'Refines' });
const RELATED: RelatedGoal[] = [
  { relation: relation(1, LONG, 'GO-7Q2K9M'), label: 'Refines', own: true },
  { relation: relation(2, 'Honor the daily cap'), label: 'Refined by', own: false },
];

describe('GoalRelatedComponent (#627)', () => {
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let diagrams: { goalGraph: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<GoalRelatedComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = (testid: string) => el().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const all = (testid: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];

  async function create(inputs: { related?: RelatedGoal[]; canEdit?: boolean; view?: string } = {}): Promise<void> {
    query$ = new BehaviorSubject(convertToParamMap(inputs.view ? { view: inputs.view } : {}));
    TestBed.configureTestingModule({
      imports: [GoalRelatedComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: query$ } },
        { provide: AnnouncerService, useValue: { announce: vi.fn() } },
        { provide: DiagramService, useValue: diagrams },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg><title>g</title></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    fixture = TestBed.createComponent(GoalRelatedComponent);
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('goal', { id: 10, entityKey: 'GO-AAAAAA', name: 'Keep fares accessible' } as GoalDto);
    fixture.componentRef.setInput('related', inputs.related ?? RELATED);
    fixture.componentRef.setInput('canEdit', inputs.canEdit ?? true);
    await settle();
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 2; i++) {
      fixture.detectChanges();
      await flush();
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    diagrams = { goalGraph: vi.fn().mockResolvedValue({ type: 'goals', format: 'mermaid', title: 'g', text: 'flowchart BT' }) };
  });

  it('opens on the list: how each goal is related, its name, and the way to it', async () => {
    await create();
    expect(all('goal-relation-type').map(e => e.textContent!.trim())).toEqual(['Refines', 'Refined by']);
    expect(all('goal-relation-name').map(e => e.textContent)).toEqual([LONG, 'Honor the daily cap']);
    expect(all('goal-relation-link').map(a => a.getAttribute('href'))).toEqual(['/projects/proj1/goals/GO-7Q2K9M', '/projects/proj1/goals/12']);
    expect(all('goal-relation-link')[1].getAttribute('aria-label')).toBe('Open goal: Honor the daily cap');
    expect(diagrams.goalGraph).not.toHaveBeenCalled();
  });

  it('removes only the goal\'s own relations: the others are removed on the goal that has them', async () => {
    await create();
    const removed = vi.fn();
    fixture.componentInstance.remove.subscribe(removed);
    const buttons = all('goal-remove-relation');
    expect(buttons.length).toBe(1);
    expect(buttons[0].querySelector('button')!.getAttribute('aria-label')).toBe('Remove relation: Refines ' + LONG);
    buttons[0].querySelector('button')!.click();
    expect(removed).toHaveBeenCalledWith(RELATED[0].relation);
  });

  it('gives someone who can\'t edit the list and the graph, and no actions', async () => {
    await create({ canEdit: false });
    expect(all('goal-relation-row').length).toBe(2);
    expect(q('goal-related-view')).not.toBeNull();
    expect(q('goal-add-relation')).toBeNull();
    expect(q('goal-remove-relation')).toBeNull();
    expect(el().querySelectorAll('th').length).toBe(3);
  });

  it('keeps the view in the address, with the list as the one that leaves it out', async () => {
    await create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.showView('graph');
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { view: 'graph' }, queryParamsHandling: 'merge' }));
    query$.next(convertToParamMap({ view: 'graph' }));
    await settle();
    expect(q('goal-related-list')).toBeNull();
    expect(diagrams.goalGraph).toHaveBeenCalledWith('proj1', 'mermaid', 10, 1);
    fixture.componentInstance.showView('list');
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { view: null } }));
  });

  it('keeps the depth picked while the list is looked at, and the list when the graph fails', async () => {
    await create({ view: 'graph' });
    const three = [...q('goal-graph-depth')!.querySelectorAll<HTMLElement>('[role="button"]')].find(b => b.textContent!.trim() === '3')!;
    diagrams.goalGraph.mockRejectedValue(new Error('down'));
    three.click();
    await settle();
    expect(q('diagram-error')).not.toBeNull();
    query$.next(convertToParamMap({}));
    await settle();
    expect(all('goal-relation-row').length).toBe(2);
    query$.next(convertToParamMap({ view: 'graph' }));
    await settle();
    expect(diagrams.goalGraph).toHaveBeenLastCalledWith('proj1', 'mermaid', 10, 3);
  });

  it('says a goal isn\'t related to any other, whichever view is asked for, and draws nothing', async () => {
    await create({ related: [], view: 'graph' });
    expect(q('goal-relations-empty')!.textContent).toContain("isn't related to any other goal yet");
    expect(q('goal-related-view')).toBeNull();
    expect(q('goal-add-relation')).not.toBeNull();
    expect(diagrams.goalGraph).not.toHaveBeenCalled();
  });

  it.each([['the list', {}], ['the list, to read', { canEdit: false }], ['the graph', { view: 'graph' }], ['no related goals', { related: [] }]])(
    'has no axe-core violations on %s', async (_page, inputs) => {
      await create(inputs);
      await expectNoAxeViolations(el());
    });
});
