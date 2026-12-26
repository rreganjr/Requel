import { describe, expect, it } from 'vitest';
import { StepDto, StepSummaryDto } from '../../models/scenario';
import {
  SequenceRow, adoptSaved, copyProblem, copyRow, editsClash, insertAt, isEdited, isSaved, linkedRow, moveRow, nameTaken, newRow, otherUses,
  rebaseRows, replaceRow, rowsOf, stepInputs, subScenarioRow,
} from './step-sequence';

const step = (id: number, name: string, more: Partial<StepDto> = {}): StepDto => ({
  id, version: 0, name, text: null, scenarioType: 'Primary', isScenario: false, scenarioId: null, entityKey: `SP-00000${id}`, ...more,
});
const summary = (id: number, name: string, usedIn = 1): StepSummaryDto => ({ id, name, usedIn, openIssues: 0, scenarioType: 'Primary' });
const usage = (...steps: StepSummaryDto[]) => new Map(steps.map(s => [s.id, s]));
const names = (rows: readonly SequenceRow[]) => rows.map(r => r.content.name);
const content = (name: string) => ({ who: '', name, type: 'Primary', text: '' });
const edit = (row: SequenceRow, change: Partial<SequenceRow['content']>): SequenceRow => ({ ...row, content: { ...row.content, ...change } });

describe('step-sequence (#628)', () => {
  const saved = rowsOf([step(1, 'taps the card', { actorRole: 'PRIMARY_ACTOR' }), step(2, 'boards', { text: 'By the front door.' }),
    step(9, 'Check the balance', { isScenario: true })]);

  describe('what a save sends', () => {
    it('sends rows that are kept, moved or linked as references, with nothing they say', () => {
      const rows = insertAt(moveRow(saved, 0, 1), 0, linkedRow(summary(5, 'shows the fare')));
      expect(stepInputs(rows)).toEqual([
        { stepId: 5, isScenario: false }, { stepId: 2, isScenario: false }, { stepId: 1, isScenario: false }, { stepId: 9, isScenario: true },
      ]);
    });

    it('sends only the fields that were edited, so a newer edit of another field stays', () => {
      expect(stepInputs([edit(saved[1], { name: ' boards the bus ' })])).toEqual([{ stepId: 2, isScenario: false, name: 'boards the bus' }]);
      expect(stepInputs([edit(saved[1], { text: '' })])).toEqual([{ stepId: 2, isScenario: false, text: '' }]);
      expect(stepInputs([edit(saved[0], { who: '', type: 'Optional' })]))
        .toEqual([{ stepId: 1, isScenario: false, scenarioTypeName: 'Optional', actorRole: 'NONE' }]);
      expect(stepInputs([edit(saved[0], { who: 'NAMED:Clerk' })]))
        .toEqual([{ stepId: 1, isScenario: false, actorRole: 'NAMED', actorName: 'Clerk' }]);
    });

    it('sends all of a new step, and which step a copy replaces', () => {
      expect(stepInputs([newRow({ who: 'SYSTEM', name: 'opens the gate', type: 'Primary', text: '' })])).toEqual([
        { stepId: null, isScenario: false, name: 'opens the gate', text: '', scenarioTypeName: 'Primary', actorRole: 'SYSTEM' }]);
      expect(stepInputs([copyRow(saved[1], 'boards slowly', new Set([2]))])).toEqual([
        { stepId: null, isScenario: false, name: 'boards slowly', text: 'By the front door.', scenarioTypeName: 'Primary',
          actorRole: 'NONE', copyOfStepId: 2 }]);
    });

    it('a copy of a step that was only linked since the last save replaces nothing', () => {
      expect(stepInputs([copyRow(linkedRow(summary(5, 'shows the fare')), 'shows it', new Set([1, 2]))])[0].copyOfStepId).toBeUndefined();
    });
  });

  describe('a draft on top of what someone else saved', () => {
    const before = rowsOf([step(1, 'A'), step(2, 'B'), step(3, 'C')]);
    const after = (...steps: StepDto[]) => rowsOf(steps, before);

    it('has a step that was put in there, after the one it follows there', () => {
      const mine = [...moveRow(before, 0, 1), newRow(content('Mine'))];
      expect(names(rebaseRows(mine, before, after(step(1, 'A'), step(7, 'X'), step(2, 'B'), step(3, 'C'))))).toEqual(['B', 'A', 'X', 'C', 'Mine']);
      expect(names(rebaseRows(mine, before, after(step(7, 'X'), step(1, 'A'), step(2, 'B'), step(3, 'C'))))).toEqual(['X', 'B', 'A', 'C', 'Mine']);
      // The step it follows is not here any more, so it comes last.
      const without = replaceRow(before, before[1].uid, null);
      expect(names(rebaseRows(without, before, after(step(1, 'A'), step(2, 'B'), step(7, 'X'), step(3, 'C'))))).toEqual(['A', 'C', 'X']);
    });

    it('no longer has one that was taken out there, unless the user wrote to it', () => {
      const mine = moveRow(before, 0, 2);
      expect(names(rebaseRows(mine, before, after(step(1, 'A'), step(3, 'C'))))).toEqual(['C', 'A']);
      const edited = replaceRow(before, before[1].uid, edit(before[1], { name: 'B2' }));
      expect(names(rebaseRows(edited, before, after(step(1, 'A'), step(3, 'C'))))).toEqual(['A', 'C', 'B2']);
    });

    it('takes a new order when the user changed none, with their edits, copies and new wording', () => {
      const edited = replaceRow(before, before[1].uid, edit(before[1], { name: 'B2' }));
      const mine = replaceRow(edited, before[2].uid, copyRow(before[2], 'C2', new Set([3])));
      const now = after(step(3, 'C'), step(2, 'B', { text: 'New notes.' }), step(1, 'A1'));
      const merged = rebaseRows(mine, before, now);
      expect(names(merged)).toEqual(['C2', 'B2', 'A1']);
      expect(merged[1].uid).toBe(before[1].uid);
      expect(stepInputs(merged)[1]).toEqual({ stepId: 2, isScenario: false, name: 'B2' });
      expect(isSaved(rebaseRows(before, before, now), now)).toBe(true);
    });

    it('keeps the user\'s order, a step linked here, and a copy whose original has left', () => {
      const linked = insertAt(before, 0, linkedRow(summary(5, 'L')));
      const mine = replaceRow(linked, before[2].uid, copyRow(before[2], 'C2', new Set([3])));
      expect(names(rebaseRows(mine, before, after(step(2, 'B'), step(1, 'A'))))).toEqual(['L', 'A', 'B', 'C2']);
    });

    it('keeps the rows apart when a step is in the scenario twice', () => {
      const twice = rowsOf([step(1, 'A'), step(2, 'B'), step(1, 'A')]);
      const mine = replaceRow(twice, twice[1].uid, edit(twice[1], { name: 'B2' }));
      const merged = rebaseRows(mine, twice, rowsOf([step(1, 'A'), step(1, 'A'), step(2, 'B')], twice));
      expect(names(merged)).toEqual(['A', 'A', 'B2']);
      expect(new Set(merged.map(row => row.uid)).size).toBe(3);
    });

    it('says when both changed what the same step says', () => {
      const edited = replaceRow(before, before[1].uid, edit(before[1], { name: 'B2' }));
      expect(editsClash(edited, before, after(step(1, 'A'), step(2, 'B3')))).toBe(true);
      expect(editsClash(edited, before, after(step(1, 'A1'), step(2, 'B')))).toBe(false);
      expect(editsClash(before, before, after(step(1, 'A1'), step(2, 'B3')))).toBe(false);
    });
  });

  describe('the draft', () => {
    it('is the saved sequence again once a change is undone', () => {
      expect(isSaved(saved, saved)).toBe(true);
      const moved = moveRow(saved, 2, 0);
      expect(names(moved)).toEqual(['Check the balance', 'taps the card', 'boards']);
      expect(isSaved(moved, saved)).toBe(false);
      expect(isSaved(moveRow(moved, 0, 2), saved)).toBe(true);
      const edited = edit(saved[1], { name: 'gets on' });
      expect(isEdited(edited)).toBe(true);
      expect(isSaved(replaceRow(saved, saved[1].uid, edited), saved)).toBe(false);
      expect(isSaved(replaceRow(saved, saved[1].uid, null), saved)).toBe(false);
      expect(isSaved([...saved, newRow(content('sits'))], saved)).toBe(false);
    });

    it('a move past either end changes nothing', () => {
      expect(moveRow(saved, 0, -1)).toEqual(saved);
      expect(moveRow(saved, 2, 3)).toEqual(saved);
    });

    it('a row keeps its identity when the scenario is read again', () => {
      const again = rowsOf([step(2, 'boards'), step(1, 'taps the card'), step(3, 'sits')], saved);
      expect(again.map(r => r.uid).slice(0, 2)).toEqual([saved[1].uid, saved[0].uid]);
      expect(saved.map(r => r.uid)).not.toContain(again[2].uid);
      // Older data can have a step twice.
      const twice = rowsOf([step(1, 'taps the card'), step(1, 'taps the card')], saved);
      expect(new Set(twice.map(r => r.uid)).size).toBe(2);
    });
  });

  describe('after a save', () => {
    const fresh = newRow(content('sits'));
    const sent = [saved[0], fresh];
    const answer = [step(1, 'taps the card', { actorRole: 'PRIMARY_ACTOR' }), step(7, 'sits')];

    it('gives a new row its step', () => {
      const rows = adoptSaved(sent, sent, answer);
      expect(rows.map(r => [r.uid, r.stepId, r.key])).toEqual([[saved[0].uid, 1, 'SP-000001'], [fresh.uid, 7, 'SP-000007']]);
      expect(isSaved(rows, rowsOf(answer))).toBe(true);
    });

    it('keeps what was changed while it was on its way, by row and not by place', () => {
      const late = newRow(content('waves'));
      const rows = adoptSaved([late, edit(fresh, { name: 'sits down' }), saved[0]], sent, answer);
      expect(rows.map(r => r.stepId)).toEqual([null, 7, 1]);
      expect(stepInputs(rows)[1]).toEqual({ stepId: 7, isScenario: false, name: 'sits down' });
    });
  });

  describe('where a step is used', () => {
    const ids = new Set([1, 2]);

    it('counts the other scenarios, whether or not the row is saved here', () => {
      expect(otherUses(saved[0], ids, usage(summary(1, 'taps the card', 1)))).toBe(0);
      expect(otherUses(saved[0], ids, usage(summary(1, 'taps the card', 3)))).toBe(2);
      expect(otherUses(linkedRow(summary(5, 'shows the fare')), ids, usage(summary(5, 'shows the fare', 1)))).toBe(1);
      expect(otherUses(newRow(content('sits')), ids, null)).toBe(0);
      expect(otherUses(subScenarioRow({ id: 9, name: 'Check', scenarioType: null }), ids, null)).toBe(0);
    });

    it('is unknown until it is read', () => {
      expect(otherUses(saved[0], ids, null)).toBeNull();
    });

    it('a copy can take the place of a step that others keep', () => {
      const copy = copyRow(saved[1], 'boards slowly', ids);
      const rows = [saved[0], copy];
      expect(copyProblem(copy, rows, ids, usage(summary(2, 'boards', 2)))).toBeNull();
      expect(copyProblem(copy, rows, ids, null)).toBeNull();
      expect(copyProblem(copy, rows, ids, usage(summary(2, 'boards', 1)))).toBe('last-use');
      expect(copyProblem(copy, rows, new Set([1]), usage(summary(2, 'boards', 1)))).toBe('gone');
      expect(copyProblem(copy, [...rows, saved[1]], ids, usage(summary(2, 'boards', 1)))).toBeNull();
      expect(copyProblem(saved[0], rows, ids, null)).toBeNull();
    });
  });

  describe('a name that is taken', () => {
    const steps = [summary(1, 'taps the card'), summary(5, 'Shows the fare')];
    const scenarios = [{ id: 20, name: 'Check the balance' }];

    it('offers the step that has it, unless it is here already', () => {
      expect(nameTaken('shows the FARE ', saved, steps, scenarios)).toEqual({
        message: "Another step in this project is already named 'Shows the fare'. Reuse it, or choose a different name.", reuse: steps[1] });
      expect(nameTaken('taps the card', saved, steps, scenarios)?.reuse).toBeNull();
      expect(nameTaken('taps the card', saved, steps, scenarios)?.message).toContain('already a step in this scenario');
    });

    it('points to Add sub-scenario for a scenario, and finds one written here', () => {
      expect(nameTaken('check the balance', [], steps, scenarios)?.message).toContain('Use Add sub-scenario');
      expect(nameTaken('sits', [newRow(content('Sits'))], steps, scenarios)?.message).toContain("already has a step named 'sits'");
    });

    it('lets a step keep its own name, and a free one be used', () => {
      expect(nameTaken('taps the card', saved, steps, scenarios, saved[0])).toBeNull();
      expect(nameTaken('sits', saved, steps, scenarios)).toBeNull();
      expect(nameTaken('  ', saved, steps, scenarios)).toBeNull();
    });
  });
});
