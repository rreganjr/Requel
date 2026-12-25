import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnnouncerService } from '../../core/announcer.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import { GoalDto } from '../../models/goal';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { GoalTraceabilityComponent } from './goal-traceability';

const ref = (entityType: string, id: number, name: string, entityKey?: string): EntityReferenceDto => ({ entityType, id, name, entityKey });
const REFS = [
  ref('Actor', 7, 'Rider'), ref('NonUserStakeholder', 7, 'Transit board'), ref('Project', 7, 'proj1'),
  ref('Story', 7, 'Tap without cash', 'ST-7Q2K9M'), ref('UseCase', 7, 'Tap a fare card'), ref('UserStakeholder', 8, 'Transit operations'),
];

describe('GoalTraceabilityComponent (#627)', () => {
  let fixture: ComponentFixture<GoalTraceabilityComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = (testid: string) => el().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const rows = (group: string) => [...q(group)!.querySelectorAll('[data-testid="goal-referrer-row"]')]
    .map(r => r.querySelector('.rq-rel-row-text')!.textContent!.replace(/\s+/g, ' ').trim());

  function create(referencedBy: EntityReferenceDto[] | null = REFS, canEdit = true, entityKey: string | null = 'GO-AAAAAA'): void {
    TestBed.configureTestingModule({
      imports: [GoalTraceabilityComponent],
      providers: [provideRouter([]), { provide: AnnouncerService, useValue: { announce: vi.fn() } }],
    });
    fixture = TestBed.createComponent(GoalTraceabilityComponent);
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('goal', { id: 10, entityKey, name: 'Keep fares accessible', referencedBy } as GoalDto);
    fixture.componentRef.setInput('canEdit', canEdit);
    fixture.detectChanges();
  }

  it('groups what references the goal, with the type where a group has more than one, and without the project', () => {
    create();
    expect(rows('goal-stories')).toEqual(['Tap without cash']);
    expect(rows('goal-use-cases')).toEqual(['Tap a fare card']);
    expect(rows('goal-other-references')).toEqual(['Rider Actor', 'Transit board Stakeholder', 'Transit operations Stakeholder']);
    expect(el().textContent).not.toContain('proj1');
  });

  it('links each to its page, with its type\'s icon', () => {
    create();
    expect([...el().querySelectorAll('[data-testid="goal-referrer-link"]')].map(a => a.getAttribute('href'))).toEqual([
      '/projects/proj1/stories/ST-7Q2K9M', '/projects/proj1/use-cases/7', '/projects/proj1/actors/7',
      '/projects/proj1/stakeholders/7', '/projects/proj1/stakeholders/8']);
    expect([...q('goal-other-references')!.querySelectorAll('.rq-icon-tile i')].map(i => i.className)).toEqual(['pi pi-user', 'pi pi-users', 'pi pi-users']);
  });

  it('goes to the same goal on the project\'s Traceability page, by its key or else its id', () => {
    create();
    expect(q('goal-project-traceability')!.getAttribute('href')).toBe('/projects/proj1/traceability?view=goals&goal=GO-AAAAAA');
    TestBed.resetTestingModule();
    create(REFS, true, null);
    expect(q('goal-project-traceability')!.getAttribute('href')).toBe('/projects/proj1/traceability?view=goals&goal=10');
  });

  it('removes any of them, and takes the focus once it is gone', () => {
    create();
    const removed = vi.fn();
    fixture.componentInstance.remove.subscribe(removed);
    const buttons = el().querySelectorAll<HTMLElement>('[data-testid="goal-remove-referrer"] button');
    expect(buttons.length).toBe(5);
    expect(buttons[3].getAttribute('aria-label')).toBe('Remove reference from Transit board');
    buttons[3].click();
    expect(removed).toHaveBeenCalledWith(REFS[1]);
    fixture.componentInstance.announceRemoved('Transit board');
    expect(TestBed.inject(AnnouncerService).announce).toHaveBeenCalledWith('Removed Transit board');
    expect(document.activeElement).toBe(q('goal-add-referrer')!.querySelector('button'));
  });

  it('gives someone who can\'t edit the links and none of the actions', () => {
    create(REFS, false);
    expect(el().querySelectorAll('[data-testid="goal-referrer-link"]').length).toBe(5);
    expect(q('goal-project-traceability')).not.toBeNull();
    expect(q('goal-add-referrer')).toBeNull();
    expect(q('goal-remove-referrer')).toBeNull();
  });

  it('says which groups have none, and says it once when nothing references the goal', () => {
    create([REFS[0]]);
    expect(q('goal-stories-empty')!.textContent).toBe('No story references this goal.');
    expect(q('goal-use-cases-empty')!.textContent).toBe('No use case references this goal.');
    for (const none of [[REFS[2]], null]) {
      TestBed.resetTestingModule();
      create(none);
      expect(q('goal-referenced-by-empty')!.textContent).toContain('No story, use case, actor or stakeholder references this goal yet.');
      expect(q('goal-stories')).toBeNull();
      expect(q('goal-add-referrer')).not.toBeNull();
    }
  });

  it.each([['everything', REFS, true], ['everything, to read', REFS, false], ['nothing', [], true]])(
    'has no axe-core violations with %s', async (_what, refs, canEdit) => {
      create(refs, canEdit);
      await expectNoAxeViolations(el());
    });
});
