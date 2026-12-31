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
import {
  ImportCandidateDto, ImportMode, ImportSessionDto, ImportStep, MODEL_ENTITY_TYPES, isApplied,
} from '../../models/document-import';
import { RqTone } from '../../shared/severity';

/** #619: how the review words an import's candidates, shared by its list, inspector and result. */

const TYPE_NAMES: Record<string, string> = {
  Actor: 'Actor', GlossaryTerm: 'Glossary term', Goal: 'Goal', Story: 'Story', UseCase: 'Use case',
  SolutionElement: 'Solution element', ModelRelationship: 'Relationship',
};

/** One item's type, such as "Use case". */
export function typeName(type: string): string {
  return TYPE_NAMES[type] ?? type;
}

/** #587: a proposed solution element or relationship. */
export function isModelItem(c: ImportCandidateDto): boolean {
  return MODEL_ENTITY_TYPES.includes(c.entityType);
}

/** Included, and the last apply left it in conflict, ambiguous, refused or failed. */
export function isUnresolved(c: ImportCandidateDto): boolean {
  return c.decision === 'ACCEPTED' && !!c.applyStatus && !isApplied(c);
}

/** Included, never applied, and applying it would change something (#609). */
export function isReadyToApply(c: ImportCandidateDto): boolean {
  return c.decision === 'ACCEPTED' && !c.applyStatus && !isApplied(c) && !c.unchanged;
}

/** Still to decide; an unchanged one (#614) waits on nothing. */
export function isToReview(c: ImportCandidateDto): boolean {
  return c.decision === 'PENDING' && !isApplied(c) && !c.unchanged;
}

/**
 * It changes an item the project has, so the review compares the two. An apply that left it in
 * conflict names the item as the applied one instead of the matched one.
 */
export function isUpdate(c: ImportCandidateDto): boolean {
  return !isModelItem(c) && !c.unchanged && !isApplied(c)
    && (c.matchedEntityId != null || c.appliedEntityId != null);
}

/** What an apply did to a candidate, as its result says it. */
export function outcomeName(status: string): string {
  switch (status) {
    case 'CREATED': return 'Added';
    case 'UPDATED': return 'Updated';
    case 'UNCHANGED': return 'Unchanged';
    case 'CONFLICT': return 'Conflict';
    case 'AMBIGUOUS': return 'More than one match';
    case 'REFUSED': return 'Not allowed';
    default: return 'Failed';
  }
}

/** Where a candidate stands, for its row in the list. */
export function candidateState(c: ImportCandidateDto): { label: string; tone: RqTone } {
  if (isApplied(c)) return { label: 'Applied', tone: 'info' };
  if (isUnresolved(c)) {
    return { label: outcomeName(c.applyStatus!),
      tone: c.applyStatus === 'CONFLICT' || c.applyStatus === 'AMBIGUOUS' ? 'warning' : 'danger' };
  }
  if (c.decision === 'REJECTED') return { label: 'Excluded', tone: 'neutral' };
  if (c.unchanged) return { label: 'Unchanged', tone: 'neutral' };
  return c.decision === 'ACCEPTED' ? { label: 'Included', tone: 'success' } : { label: 'To review', tone: 'warning' };
}

/** Where a candidate comes from or what it does, beside its type in the list. */
export function candidateOrigin(c: ImportCandidateDto, mode: ImportMode): string {
  if (c.unchanged) return 'Unchanged';
  if (isUpdate(c)) return 'Updates existing';
  if (mode === 'MODEL') return c.matchedEntityId != null ? 'Already in the project' : 'New';
  if (mode === 'PROPOSE') return c.inferred ? 'Inferred' : 'From your idea';
  return 'New';
}

/**
 * What a session was made from, after its title at the top of the page. A document is called a revision
 * when it repeats something the project has as it is; a matching name alone can come from anywhere.
 */
export function sessionOrigin(s: ImportSessionDto): string {
  if (s.mode === 'PROPOSE') return 'Drafted from an idea';
  if (s.mode === 'MODEL') return 'Proposed from the requirements';
  const revises = s.candidates.some(c => c.unchanged || c.applyStatus === 'UNCHANGED');
  return revises ? 'Document revision' : 'Document import';
}

/** A step as it reads: its actor role filled in. */
export function stepText(step: ImportStep, primaryActor?: string): string {
  if (step.actorRole === 'SYSTEM') return `The system ${step.name}`;
  if (step.actorRole === 'PRIMARY_ACTOR') return `${primaryActor || 'The actor'} ${step.name}`;
  return step.name;
}

/** "1 update", "2 updates". */
export function count(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A run of words, and whether the other text lacks them. */
export interface DiffPart {
  text: string;
  changed: boolean;
}

/** Past this many comparisons the changed middle is marked whole rather than word by word. */
const MAX_COMPARISONS = 1_000_000;

/**
 * The words that differ between two texts: those only {@code current} has are marked in its parts,
 * those only {@code proposed} has in its own. Differences in spacing alone aren't marked.
 */
export function wordDiff(current: string, proposed: string): { current: DiffPart[]; proposed: DiffPart[] } {
  const a = tokens(current);
  const b = tokens(proposed);
  const keepA = new Array<boolean>(a.length).fill(false);
  const keepB = new Array<boolean>(b.length).fill(false);
  const same = (i: number, j: number) => a[i].trim() === b[j].trim();
  let start = 0;
  while (start < a.length && start < b.length && same(start, start)) {
    keepA[start] = keepB[start] = true;
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && same(endA - 1, endB - 1)) {
    keepA[--endA] = keepB[--endB] = true;
  }
  const rows = endA - start;
  const cols = endB - start;
  if (rows * cols <= MAX_COMPARISONS) {
    // the longest common subsequence of the words between the shared start and end
    const longest = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
    for (let i = rows - 1; i >= 0; i--) {
      for (let j = cols - 1; j >= 0; j--) {
        longest[i][j] = same(start + i, start + j) ? longest[i + 1][j + 1] + 1
          : Math.max(longest[i + 1][j], longest[i][j + 1]);
      }
    }
    for (let i = 0, j = 0; i < rows && j < cols;) {
      if (same(start + i, start + j)) {
        keepA[start + i++] = keepB[start + j++] = true;
      } else if (longest[i + 1][j] >= longest[i][j + 1]) {
        i++;
      } else {
        j++;
      }
    }
  }
  return { current: parts(a, keepA), proposed: parts(b, keepB) };
}

/** Each word with the space after it. */
function tokens(text: string): string[] {
  return (text ?? '').trim().match(/\S+\s*/g) ?? [];
}

/** Joins neighbours into runs; the space after a changed run isn't part of the mark. */
function parts(words: string[], keep: boolean[]): DiffPart[] {
  const runs: DiffPart[] = [];
  words.forEach((word, i) => {
    const last = runs[runs.length - 1];
    if (last && last.changed === !keep[i]) {
      last.text += word;
    } else {
      runs.push({ text: word, changed: !keep[i] });
    }
  });
  return runs.flatMap(run => {
    const text = run.text.trimEnd();
    return run.changed && text !== run.text
      ? [{ text, changed: true }, { text: run.text.slice(text.length), changed: false }] : [run];
  });
}
