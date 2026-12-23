import { TestBed } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { EntitySelectorDialogComponent } from './entity-selector-dialog';
import { GoalService } from '../core/goal.service';
import { StoryService } from '../core/story.service';
import { ActorService } from '../core/actor.service';
import { ScenarioService } from '../core/scenario.service';
import { SolutionElementService } from '../core/solution-element.service';

const MOCK_GOALS = [
  { id: 1, name: 'Goal A' },
  { id: 2, name: 'Goal B' },
  { id: 3, name: 'Goal C' },
];

describe('EntitySelectorDialogComponent', () => {
  let goalServiceMock: { listGoals: ReturnType<typeof vi.fn> };
  let storyServiceMock: { listStories: ReturnType<typeof vi.fn> };
  let actorServiceMock: { listActors: ReturnType<typeof vi.fn> };
  let scenarioServiceMock: { listScenarios: ReturnType<typeof vi.fn> };
  let comp: EntitySelectorDialogComponent;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;

  beforeEach(() => {
    goalServiceMock = { listGoals: vi.fn().mockResolvedValue(MOCK_GOALS) };
    storyServiceMock = { listStories: vi.fn().mockResolvedValue([]) };
    actorServiceMock = { listActors: vi.fn().mockResolvedValue([]) };
    scenarioServiceMock = { listScenarios: vi.fn().mockResolvedValue([]) };

    TestBed.configureTestingModule({
      imports: [EntitySelectorDialogComponent],
      providers: [
        { provide: GoalService, useValue: goalServiceMock },
        { provide: StoryService, useValue: storyServiceMock },
        { provide: ActorService, useValue: actorServiceMock },
        { provide: ScenarioService, useValue: scenarioServiceMock },
        { provide: SolutionElementService, useValue: { listElements: vi.fn().mockResolvedValue([
          { id: 2, version: 0, name: 'Shop', kind: 'SYSTEM', depth: 0 },
          { id: 3, version: 0, name: 'Web App', kind: 'CONTAINER', depth: 1 },
        ]) } },
      ]
    });
    fixture = TestBed.createComponent(EntitySelectorDialogComponent);
    comp = fixture.componentInstance;
  });

  it('does not load entities when visible is false', async () => {
    comp.visible = false;
    comp.projectName = 'proj1';
    comp.entityType = 'Goal';
    comp.ngOnChanges({ visible: new SimpleChange(undefined, false, true) });
    await fixture.whenStable();
    expect(goalServiceMock.listGoals).not.toHaveBeenCalled();
  });

  it('loads goals when visible becomes true', async () => {
    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityType = 'Goal';
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();
    expect(goalServiceMock.listGoals).toHaveBeenCalledWith('proj1');
    expect(comp.entities().length).toBe(3);
  });

  it('gives the search box an entity-specific accessible name (#138)', async () => {
    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityType = 'Goal';
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();
    fixture.detectChanges();
    // p-dialog uses appendTo="body", so the search input renders in the document.
    const search = document.querySelector('[data-testid="entity-selector-search"]');
    expect(search?.getAttribute('aria-label')).toBe('Search goals');
  });

  it('filters out excludeIds from loaded entities', async () => {
    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityType = 'Goal';
    comp.excludeIds = [2];
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();
    expect(comp.entities().length).toBe(2);
    expect(comp.entities().some(e => e.id === 2)).toBe(false);
  });

  it('displayedEntities filters by typeFilter', async () => {
    scenarioServiceMock.listScenarios.mockResolvedValue([
      { id: 1, name: 'S1', scenarioType: 'Primary' },
      { id: 2, name: 'S2', scenarioType: 'Optional' },
    ]);

    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityType = 'Scenario';
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();

    expect(comp.displayedEntities().length).toBe(2);
    comp.typeFilter.set('Primary');
    expect(comp.displayedEntities().length).toBe(1);
    expect(comp.displayedEntities()[0].name).toBe('S1');
  });

  it('onSelect emits selected entity and closed', () => {
    const selectedSpy = vi.fn();
    const closedSpy = vi.fn();
    comp.selected.subscribe(selectedSpy);
    comp.closed.subscribe(closedSpy);
    const entity = { entityType: 'Goal', id: 1, name: 'Goal A' };
    comp.onSelect({ data: entity });
    expect(selectedSpy).toHaveBeenCalledWith(entity);
    expect(closedSpy).toHaveBeenCalled();
  });

  describe('#643: closing', () => {
    let opener: HTMLButtonElement;
    let elsewhere: HTMLInputElement;

    beforeEach(() => {
      opener = document.body.appendChild(document.createElement('button'));
      elsewhere = document.body.appendChild(document.createElement('input'));
      opener.focus();
      comp.visible = true;
      comp.projectName = 'proj1';
      comp.entityType = 'Goal';
      comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    });

    afterEach(() => {
      opener.remove();
      elsewhere.remove();
    });

    it('returns focus to the opener after a selection and emits closed once', () => {
      const closedSpy = vi.fn();
      comp.closed.subscribe(closedSpy);
      opener.blur();
      comp.onSelect({ data: { entityType: 'Goal', id: 1, name: 'Goal A' } });
      comp.onHidden();
      expect(document.activeElement).toBe(opener);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    });

    it('returns focus to the opener and emits closed when dismissed', () => {
      const closedSpy = vi.fn();
      comp.closed.subscribe(closedSpy);
      opener.blur();
      comp.onHidden();
      expect(document.activeElement).toBe(opener);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    });

    it('returns focus from a control still inside the closing picker', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      const search = document.querySelector<HTMLElement>('[data-testid="entity-selector-search"]')!;
      search.focus();
      expect(document.activeElement).toBe(search);
      comp.onHidden();
      expect(document.activeElement).toBe(opener);
    });

    it('leaves focus alone when the selection moved it, as the goal relation dialog does', () => {
      comp.onSelect({ data: { entityType: 'Goal', id: 1, name: 'Goal A' } });
      elsewhere.focus();
      comp.onHidden();
      expect(document.activeElement).toBe(elsewhere);
    });

    it('does nothing when the opener is gone', () => {
      opener.blur();
      opener.remove();
      comp.onHidden();
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('#584: lists solution elements with their kind as the type', async () => {
    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityType = 'SolutionElement';
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();
    expect(comp.entities().map(e => [e.name, e.typeName])).toEqual([['Shop', 'System'], ['Web App', 'Container']]);
  });

  it('#584: excludeRefs hides by type and id, so an actor and an element with one id stay apart', async () => {
    actorServiceMock.listActors.mockResolvedValue([{ id: 2, name: 'Customer' }, { id: 3, name: 'Clerk' }]);
    comp.visible = true;
    comp.projectName = 'proj1';
    comp.entityTypes = ['Actor', 'SolutionElement'];
    comp.excludeRefs = [{ entityType: 'Actor', id: 2 }, { entityType: 'SolutionElement', id: 3 }];
    comp.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    await fixture.whenStable();
    expect(comp.entities().map(e => e.entityType + ':' + e.name)).toEqual(['Actor:Clerk', 'SolutionElement:Shop']);
    expect(comp.typeLabel('SolutionElement')).toBe('Solution element');
    expect(comp.typeLabel('Actor')).toBe('Actor');
  });
});
