import { GoalDto, GoalRelationTypeDto } from '../../models/goal';
import { relatedGoals } from './related-goals';

const type = (value: string, label: string, inverseLabel: string): GoalRelationTypeDto =>
  ({ value, label, inverseLabel, symmetric: label === inverseLabel, description: '' });
const TYPES = [type('Refines', 'Refines', 'Refined by'), type('Conflicts', 'Conflicts', 'Conflicts')];
const relation = (id: number, relationType: string, goalId: number) => ({ id, version: 0, goalId, goalName: `Goal ${goalId}`, relationType });
const goal = (from: ReturnType<typeof relation>[], to: ReturnType<typeof relation>[]) =>
  ({ id: 1, relationsFromThisGoal: from, relationsToThisGoal: to } as unknown as GoalDto);
const read = (g: GoalDto | null, types = TYPES) => relatedGoals(g, types).map(r => `${r.label} ${r.relation.goalName}${r.own ? '' : ' (theirs)'}`);

describe('relatedGoals (#627)', () => {
  it('reads each relation from this goal\'s side, its own first', () => {
    expect(read(goal([relation(1, 'Refines', 2)], [relation(2, 'Refines', 3)]))).toEqual(['Refines Goal 2', 'Refined by Goal 3 (theirs)']);
  });

  it('counts a symmetric relation that both goals state once, as this goal\'s own', () => {
    expect(read(goal([relation(1, 'Conflicts', 2)], [relation(2, 'Conflicts', 2), relation(3, 'Conflicts', 3)])))
      .toEqual(['Conflicts Goal 2', 'Conflicts Goal 3 (theirs)']);
  });

  it('keeps two directed relations between the same goals: they say different things', () => {
    expect(read(goal([relation(1, 'Refines', 2)], [relation(2, 'Refines', 2)]))).toEqual(['Refines Goal 2', 'Refined by Goal 2 (theirs)']);
  });

  it('shows the name of a type the vocabulary doesn\'t have, and nothing for a goal without relations', () => {
    expect(read(goal([], [relation(2, 'New', 3)]))).toEqual(['New Goal 3 (theirs)']);
    expect(read({ relationsFromThisGoal: null, relationsToThisGoal: null } as GoalDto)).toEqual([]);
    expect(read(null)).toEqual([]);
  });
});
