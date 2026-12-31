/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { EditStepInput, ScenarioDto, StepDto, StepSummaryDto } from '../../models/scenario';
import { ActorRoleFields, actorRoleFieldsOf, fromActorRoleChoice, toActorRoleChoice } from '../../shared/actor-role';
import { ScenarioRef } from '../../shared/scenario-selector-dialog';

/** What a step says, as its form has it: `who` is a "Who does it" choice (actor-role). */
export interface StepContent {
  who: string;
  name: string;
  type: string;
  text: string;
}

/** The shared step that a copy takes the place of. */
export interface CopiedStep {
  id: number;
  name: string;
  /** The row as it was, to put back when the copy is cancelled. */
  row: SequenceRow;
}

/**
 * #628: a row of a scenario's sequence while it is being edited. The sequence is a list of links to
 * steps, which have a life of their own, so a row knows what its step said when it was read: only what
 * the user changed since is ever sent.
 */
export interface SequenceRow {
  /** This row, wherever it is moved. */
  uid: number;
  /** Null for a step written here and not saved yet. */
  stepId: number | null;
  key: string | null;
  isScenario: boolean;
  content: StepContent;
  /** What the step said when it was read; null for one that isn't saved yet. */
  read: StepContent | null;
  /** For a copy, the step it replaces. */
  copyOf: CopiedStep | null;
}

let nextUid = 1;

function contentOf(step: ActorRoleFields & { name: string; text?: string | null; scenarioType?: string | null }): StepContent {
  return { who: toActorRoleChoice(step), name: step.name, type: step.scenarioType ?? 'Primary', text: step.text ?? '' };
}

/**
 * The rows for a scenario's steps as they were read. A step that has a row in `before` keeps that row's
 * `uid`, so one that is open, or has the focus, stays so when the scenario is read again.
 */
export function rowsOf(steps: readonly StepDto[] | null | undefined, before: readonly SequenceRow[] = []): SequenceRow[] {
  const uids = [...before];
  return (steps ?? []).map(step => {
    const content = contentOf(step);
    const at = uids.findIndex(row => row.stepId === step.id);
    const uid = at >= 0 ? uids.splice(at, 1)[0].uid : nextUid++;
    return { uid, stepId: step.id, key: step.entityKey ?? null, isScenario: step.isScenario, content, read: content, copyOf: null };
  });
}

/** A row that links one of the project's steps. */
export function linkedRow(step: StepSummaryDto): SequenceRow {
  const content = contentOf(step);
  return { uid: nextUid++, stepId: step.id, key: step.entityKey ?? null, isScenario: false, content, read: content, copyOf: null };
}

export function subScenarioRow(ref: ScenarioRef): SequenceRow {
  const content: StepContent = { who: '', name: ref.name, type: ref.scenarioType ?? 'Primary', text: '' };
  return { uid: nextUid++, stepId: ref.id, key: null, isScenario: true, content, read: content, copyOf: null };
}

/** A row for a step written here. */
export function newRow(content: StepContent): SequenceRow {
  return { uid: nextUid++, stepId: null, key: null, isScenario: false, content, read: null, copyOf: null };
}

/**
 * A copy of `row`'s step to go in its place. A step that was only linked here since the last save has no
 * place to take yet, so its copy is a new step like any other.
 */
export function copyRow(row: SequenceRow, name: string, savedIds: ReadonlySet<number>): SequenceRow {
  return { ...newRow({ ...row.content, name }), copyOf: row.stepId == null || !savedIds.has(row.stepId) ? null
    : { id: row.stepId, name: row.content.name, row } };
}

export function insertAt(rows: readonly SequenceRow[], index: number, row: SequenceRow): SequenceRow[] {
  return [...rows.slice(0, index), row, ...rows.slice(index)];
}

export function moveRow(rows: readonly SequenceRow[], from: number, to: number): SequenceRow[] {
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return [...rows];
  const without = rows.filter((_, i) => i !== from);
  return insertAt(without, to, rows[from]);
}

export function replaceRow(rows: readonly SequenceRow[], uid: number, row: SequenceRow | null): SequenceRow[] {
  return rows.flatMap(r => r.uid !== uid ? [r] : row ? [row] : []);
}

function sameContent(a: StepContent, b: StepContent): boolean {
  return a.who === b.who && a.name === b.name && a.type === b.type && a.text === b.text;
}

/** Whether the user changed what the row's step says. */
export function isEdited(row: SequenceRow): boolean {
  return row.read != null && !sameContent(row.content, row.read);
}

/** Whether `rows` is the saved sequence: the same steps in the same order, with nothing written to any. */
export function isSaved(rows: readonly SequenceRow[], saved: readonly SequenceRow[]): boolean {
  return rows.length === saved.length
    && rows.every((row, i) => row.stepId != null && row.stepId === saved[i].stepId && !isEdited(row));
}

/** What was changed from `was` to `mine`, on top of what the step says now. */
export function mergeContent(was: StepContent, mine: StepContent, now: StepContent): StepContent {
  const pick = (field: keyof StepContent) => mine[field] === was[field] ? now[field] : mine[field];
  return { who: pick('who'), name: pick('name'), type: pick('type'), text: pick('text') };
}

/** The row with its step as it was just read. What the user wrote to it stays. */
export function rereadRow(row: SequenceRow, step: ActorRoleFields & { name: string; text?: string | null; scenarioType?: string | null }): SequenceRow {
  return withRead(row, contentOf(step));
}

function withRead(row: SequenceRow, now: StepContent): SequenceRow {
  return row.read ? { ...row, content: mergeContent(row.read, row.content, now), read: now } : row;
}

/**
 * The draft on top of what someone else saved meanwhile, so that saving it undoes nobody's change: a step
 * that was put in there is in the draft too, after the one it follows there, and one that was taken out is
 * gone. The user's own order stays, or the new one is taken when the user changed none. A row with work in
 * it stays even if its step was taken out: the save, or the row's notice, says what became of it.
 *
 * @param before the saved rows the draft was made from
 * @param after  the saved rows now
 */
export function rebaseRows(rows: readonly SequenceRow[], before: readonly SequenceRow[], after: readonly SequenceRow[]): SequenceRow[] {
  const placeOf = (row: SequenceRow) => row.stepId ?? row.copyOf?.id ?? null;
  const now = new Map(after.map(row => [row.stepId, row]));
  const was = new Set(before.map(row => row.stepId));
  const reread = (row: SequenceRow) => {
    const next = row.stepId == null ? null : now.get(row.stepId);
    return next ? { ...withRead(row, next.content), key: next.key } : row;
  };
  const stays = (row: SequenceRow) => row.stepId == null || now.has(row.stepId) || !was.has(row.stepId) || isEdited(row);

  if (rows.length === before.length && rows.every((row, i) => placeOf(row) === before[i].stepId)) {
    const mine = [...rows];
    const taken = after.map(next => {
      const at = mine.findIndex(row => placeOf(row) === next.stepId);
      return reread(at < 0 ? next : mine.splice(at, 1)[0]);
    });
    return [...taken, ...mine.filter(row => !now.has(placeOf(row)) && stays(row))];
  }
  const merged = rows.filter(stays).map(reread);
  after.forEach((row, i) => {
    if (was.has(row.stepId) || merged.some(r => r.stepId === row.stepId)) return;
    const previous = i === 0 ? -1 : merged.findIndex(r => placeOf(r) === after[i - 1].stepId);
    merged.splice(i === 0 ? 0 : previous < 0 ? merged.length : previous + 1, 0, row);
  });
  return merged;
}

/** Whether both the user and someone else changed what the same step says. */
export function editsClash(rows: readonly SequenceRow[], before: readonly SequenceRow[], after: readonly SequenceRow[]): boolean {
  const was = new Map(before.map(row => [row.stepId, row.content]));
  const now = new Map(after.map(row => [row.stepId, row.content]));
  return rows.some(row => {
    const [a, b] = [was.get(row.stepId), now.get(row.stepId)];
    return isEdited(row) && !!a && !!b && !sameContent(a, b);
  });
}

/**
 * EditScenario's `steps`. A row that is only kept, moved or linked is its id alone, so a page that has
 * been open for a while can't write an old wording over a newer one. An edited row sends the fields
 * that were edited, and a new one all of them.
 */
export function stepInputs(rows: readonly SequenceRow[]): EditStepInput[] {
  return rows.map(({ stepId, isScenario, content, read, copyOf }) => {
    const input: EditStepInput = { stepId, isScenario };
    if (isScenario) return input;
    if (content.name !== read?.name) input.name = content.name.trim();
    if (content.text !== read?.text) input.text = content.text;
    if (content.type !== read?.type) input.scenarioTypeName = content.type;
    if (content.who !== read?.who) Object.assign(input, fromActorRoleChoice(content.who));
    if (copyOf) input.copyOfStepId = copyOf.id;
    return input;
  });
}

/**
 * The rows after a save: `now` with what the server made of each row that was sent. A row is found by
 * itself, not by its place, so a change made while the save was on its way is kept.
 */
export function adoptSaved(now: readonly SequenceRow[], sent: readonly SequenceRow[],
                           steps: readonly StepDto[] | null | undefined): SequenceRow[] {
  const saved = rowsOf(steps, now);
  if (saved.length !== sent.length) return saved;
  const byUid = new Map(sent.map((row, i) => [row.uid, { row, saved: saved[i] }]));
  return now.map(row => {
    const match = byUid.get(row.uid);
    if (!match) return row;
    return { ...match.saved, uid: row.uid,
      content: sameContent(row.content, match.row.content) ? match.saved.content : row.content };
  });
}

/** The project's plain steps by id, or null while it isn't known where they are used. */
export type StepUsage = ReadonlyMap<number, StepSummaryDto> | null;

/** How many scenarios other than this one use the row's step; null while that isn't known. */
export function otherUses(row: SequenceRow, savedIds: ReadonlySet<number>, usage: StepUsage): number | null {
  if (row.isScenario || row.stepId == null) return 0;
  return usesBesides(row.stepId, savedIds, usage);
}

function usesBesides(stepId: number, savedIds: ReadonlySet<number>, usage: StepUsage): number | null {
  if (!usage) return null;
  return Math.max(0, (usage.get(stepId)?.usedIn ?? 0) - (savedIds.has(stepId) ? 1 : 0));
}

/**
 * Why a copy can't take its original's place any more: the original has left the scenario (`gone`), or
 * no other scenario uses it now, so replacing it would delete it (`last-use`). The server checks the
 * same when it saves.
 */
export function copyProblem(row: SequenceRow, rows: readonly SequenceRow[], savedIds: ReadonlySet<number>,
                            usage: StepUsage): 'gone' | 'last-use' | null {
  const original = row.copyOf;
  // Kept here as well, it isn't replaced.
  if (!original || rows.some(r => r.stepId === original.id)) return null;
  if (!savedIds.has(original.id)) return 'gone';
  return usesBesides(original.id, savedIds, usage) === 0 ? 'last-use' : null;
}

export interface NameTaken {
  message: string;
  /** The step that has the name, when it can be reused here. */
  reuse: StepSummaryDto | null;
}

/**
 * Step and scenario names are unique together in a project. What has `name` already, or null when it
 * can be used; the server has the last word.
 *
 * @param self the row being edited, whose own name isn't in the way
 */
export function nameTaken(name: string, rows: readonly SequenceRow[], steps: Iterable<StepSummaryDto>,
                          scenarios: readonly Pick<ScenarioDto, 'id' | 'name'>[], self: SequenceRow | null = null): NameTaken | null {
  const wanted = fold(name);
  if (!wanted) return null;
  for (const step of steps) {
    if (step.id !== self?.stepId && fold(step.name) === wanted) {
      const here = rows.some(r => r.stepId === step.id);
      return {
        message: here ? `'${step.name}' is already a step in this scenario. Give this one a name of its own.`
          : `Another step in this project is already named '${step.name}'. Reuse it, or choose a different name.`,
        reuse: here ? null : step,
      };
    }
  }
  const scenario = scenarios.find(s => fold(s.name) === wanted);
  if (scenario) {
    return { message: `A scenario in this project is already named '${scenario.name}'. Use Add sub-scenario to include it, `
      + 'or choose a different name.', reuse: null };
  }
  if (rows.some(r => r.uid !== self?.uid && !r.isScenario && fold(r.content.name) === wanted)) {
    return { message: `This scenario already has a step named '${name.trim()}'. Choose a different name.`, reuse: null };
  }
  return null;
}

function fold(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

/** The role fields of a row's content. */
export function roleOf(row: SequenceRow): ActorRoleFields {
  return actorRoleFieldsOf(row.content.who);
}
