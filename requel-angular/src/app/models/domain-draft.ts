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
import { ActorRole } from '../shared/actor-role';
import { DomainAnswerField, IssueSeverity } from './annotation';

/** #646: an item's type in a domain's draft, as DomainEntityDto names it. */
export type DraftItemType = 'GOAL' | 'ACTOR' | 'STORY' | 'USE_CASE' | 'SCENARIO' | 'GLOSSARY_TERM' | 'STAKEHOLDER'
  | 'SOLUTION_ELEMENT' | 'MODEL_RELATIONSHIP';

/** A scenario's step, or another scenario it runs as one. */
export interface DraftStep {
  id: string;
  name: string | null;
  text: string | null;
  role: ActorRole | null;
  /** The id of the actor a NAMED step names. */
  actor: string | null;
  /** It is another scenario, which has its own page. */
  scenario: boolean;
}

/** An item. The ids it holds are other items' in the draft. */
export interface DraftItem {
  id: string;
  type: DraftItemType;
  /** Null for a relationship, which is called by its ends. */
  name: string | null;
  text: string | null;
  tags: string[];
  kind: string | null;
  technology: string | null;
  external: boolean;
  parent: string | null;
  storyType: string | null;
  canonicalTerm: string | null;
  primaryActor: string | null;
  actors: string[];
  goals: string[];
  stories: string[];
  /** A story's, or a use case's with its main one first. */
  scenarios: string[];
  steps: DraftStep[];
  from: string | null;
  to: string | null;
  useCases: string[];
  relations: { type: string; goal: string }[];
}

export interface DraftOption {
  /** Null for one a file gave no id: it is known by its place there. */
  id: string | null;
  ref: string | null;
  text: string | null;
  adds: string[];
  questions: DraftQuestion[];
}

export interface DraftQuestion {
  id: string;
  text: string | null;
  severity: IssueSeverity;
  options: DraftOption[];
  /** #647: how its written answer is used; null for a question answered with an option. */
  openText?: { fills: DomainAnswerField | null } | null;
}

export interface DomainContent {
  name: string | null;
  description: string | null;
  items: DraftItem[];
  questions: DraftQuestion[];
}

export interface DraftProblem {
  message: string;
  itemId: string | null;
  questionId: string | null;
}

/** A domain's draft or, with no revision, what one would start from. */
export interface DomainDraftDto {
  key: string;
  /** The published version's name. */
  name: string;
  /** Names this save of this draft; sent with the next one. */
  revision: string | null;
  baseVersion: number;
  /** Later than baseVersion when another version was loaded since the draft started. */
  loadedVersion: number;
  nextVersion: number;
  updatedAt: string | null;
  updatedBy: string | null;
  content: DomainContent;
  problems: DraftProblem[];
}

export type ChangeAction = 'ADDED' | 'CHANGED' | 'REMOVED';

export interface ItemChange {
  action: ChangeAction;
  id: string;
  type: DraftItemType;
  name: string;
  previousName: string | null;
  fields: string[];
  /** Where a new or moved item goes. */
  place: 'STARTER' | 'ANSWER' | null;
}

export interface AnswerChange {
  action: ChangeAction;
  text: string;
  previousText: string | null;
  adds: string[];
  drops: string[];
}

export interface QuestionChange {
  action: ChangeAction;
  id: string;
  text: string;
  previousText: string | null;
  fields: string[];
  answers: AnswerChange[];
}

/** An answer the draft takes away or words differently that projects have open questions about. */
export interface AffectedAnswer {
  ref: string;
  question: string;
  answer: string;
  newQuestion: string | null;
  newAnswer: string | null;
  issues: number;
  projects: number;
  canKeep: boolean;
}

/** KEEP: the same answer in other words. RETIRE: open questions can't choose it any more. */
export type AnswerDecision = 'KEEP' | 'RETIRE';

export interface DomainDraftReviewDto {
  draft: DomainDraftDto;
  changes: { details: string[]; items: ItemChange[]; questions: QuestionChange[] };
  affected: AffectedAnswer[];
}

/** The server's code when another version was loaded since the draft started. */
export const DOMAIN_DRAFT_OUTDATED = 'DOMAIN_DRAFT_OUTDATED';
/** The server's code when an affected answer has no decision. */
export const DOMAIN_DRAFT_UNDECIDED = 'DOMAIN_DRAFT_UNDECIDED';

export interface DraftItemTypeInfo {
  type: DraftItemType;
  /** One of them, such as "Use case". */
  label: string;
  icon: string;
}

/** The types in the order they are offered and listed. */
export const DRAFT_ITEM_TYPES: DraftItemTypeInfo[] = [
  { type: 'GOAL', label: 'Goal', icon: 'pi pi-flag' },
  { type: 'ACTOR', label: 'Actor', icon: 'pi pi-user' },
  { type: 'STORY', label: 'Story', icon: 'pi pi-book' },
  { type: 'USE_CASE', label: 'Use case', icon: 'pi pi-sitemap' },
  { type: 'SCENARIO', label: 'Scenario', icon: 'pi pi-list-check' },
  { type: 'GLOSSARY_TERM', label: 'Glossary term', icon: 'pi pi-list' },
  { type: 'STAKEHOLDER', label: 'Stakeholder without an account', icon: 'pi pi-users' },
  { type: 'SOLUTION_ELEMENT', label: 'Solution element', icon: 'pi pi-box' },
  { type: 'MODEL_RELATIONSHIP', label: 'Relationship', icon: 'pi pi-arrow-right-arrow-left' },
];

export function draftItemType(type: DraftItemType): DraftItemTypeInfo {
  return DRAFT_ITEM_TYPES.find(t => t.type === type)!;
}

/** A new id, which stays the thing's own from one version to the next. */
export function newDraftId(what: 'item' | 'step' | 'question' | 'answer'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `${what}-${[...bytes].map(b => (b % 36).toString(36)).join('')}`;
}

export function newDraftItem(type: DraftItemType): DraftItem {
  return {
    id: newDraftId('item'), type, name: null, text: null, tags: [], kind: type === 'SOLUTION_ELEMENT' ? 'SYSTEM' : null,
    technology: null, external: false, parent: null, storyType: type === 'STORY' ? 'Success' : null, canonicalTerm: null,
    primaryActor: null, actors: [], goals: [], stories: [], scenarios: [], steps: [], from: null, to: null, useCases: [],
    relations: [],
  };
}

export function newDraftOption(text: string | null = null): DraftOption {
  return { id: newDraftId('answer'), ref: null, text, adds: [], questions: [] };
}

export type AnswerType = 'YES_NO' | 'CHOICE' | 'TEXT';

export const ANSWER_TYPE_LABELS: Record<AnswerType, string> = { YES_NO: 'Yes / No', CHOICE: 'Multiple choice', TEXT: 'Open text' };

/** What a new question of the type is answered with. A written answer is only kept until the author says more. */
export function newAnswers(type: AnswerType): Pick<DraftQuestion, 'options' | 'openText'> {
  return type === 'TEXT' ? { options: [], openText: { fills: null } }
    : { options: type === 'YES_NO' ? [newDraftOption('Yes'), newDraftOption('No')] : [newDraftOption(), newDraftOption()], openText: null };
}

export function newDraftQuestion(type: AnswerType): DraftQuestion {
  return { id: newDraftId('question'), text: null, severity: 'MEDIUM', ...newAnswers(type) };
}

/** A question whose only answers are Yes and No is a Yes / No question. The file has no other mark for one. */
export function answerTypeOf(question: DraftQuestion): AnswerType {
  if (question.openText) return 'TEXT';
  const texts = question.options.map(o => (o.text ?? '').trim().toLowerCase()).sort();
  return texts.length === 2 && texts[0] === 'no' && texts[1] === 'yes' ? 'YES_NO' : 'CHOICE';
}

/** What an option is known by while it is edited. */
export function optionKey(option: DraftOption): string {
  return option.id ?? option.ref ?? '';
}

/** What an item is called: a relationship by its ends. */
export function draftItemName(content: DomainContent, item: DraftItem): string {
  if (item.type !== 'MODEL_RELATIONSHIP') return item.name?.trim() || `Unnamed ${draftItemType(item.type).label.toLowerCase()}`;
  const end = (id: string | null) => {
    const found = content.items.find(i => i.id === id);
    return found ? draftItemName(content, found) : '?';
  };
  return `${end(item.from)} → ${end(item.to)}`;
}

/** A question with where it is asked. */
export interface PlacedQuestion {
  question: DraftQuestion;
  depth: number;
  /** The answer that raises it, or null for one asked at first. */
  raisedBy: DraftOption | null;
}

/** Every question, each before the ones its answers raise. */
export function placedQuestions(questions: DraftQuestion[], depth = 0, raisedBy: DraftOption | null = null): PlacedQuestion[] {
  return questions.flatMap(question => [{ question, depth, raisedBy },
    ...question.options.flatMap(option => placedQuestions(option.questions, depth + 1, option))]);
}

/** The answers that add the item, each with its question. */
export function answersAdding(content: DomainContent, itemId: string): { question: DraftQuestion; option: DraftOption }[] {
  return placedQuestions(content.questions).flatMap(({ question }) =>
    question.options.filter(option => option.adds.includes(itemId)).map(option => ({ question, option })));
}

/** The items no answer adds, which every project gets. */
export function starterItems(content: DomainContent): DraftItem[] {
  const added = new Set(placedQuestions(content.questions).flatMap(({ question }) => question.options.flatMap(o => o.adds)));
  return content.items.filter(item => !added.has(item.id));
}

/** The content with the question changed, or taken out when `change` gives null. */
export function withQuestion(content: DomainContent, id: string,
                             change: (question: DraftQuestion) => DraftQuestion | null): DomainContent {
  const visit = (questions: DraftQuestion[]): DraftQuestion[] => questions.flatMap(question => {
    if (question.id === id) {
      const changed = change(question);
      return changed ? [changed] : [];
    }
    return [{ ...question, options: question.options.map(option => ({ ...option, questions: visit(option.questions) })) }];
  });
  return { ...content, questions: visit(content.questions) };
}

/** The content with the option changed, or taken out when `change` gives null. */
export function withOption(content: DomainContent, questionId: string, key: string,
                           change: (option: DraftOption) => DraftOption | null): DomainContent {
  return withQuestion(content, questionId, question => ({
    ...question,
    options: question.options.flatMap(option => {
      if (optionKey(option) !== key) return [option];
      const changed = change(option);
      return changed ? [changed] : [];
    }),
  }));
}

/** Adds the item, or replaces the one with its id. */
export function withItem(content: DomainContent, item: DraftItem): DomainContent {
  const known = content.items.some(i => i.id === item.id);
  return { ...content, items: known ? content.items.map(i => i.id === item.id ? item : i) : [...content.items, item] };
}

/** What goes when the item does: itself, the elements inside it, and the relationships that join any of them. */
export function removedWith(content: DomainContent, itemId: string): DraftItem[] {
  const gone = new Set([itemId]);
  for (let before = 0; before !== gone.size;) {
    before = gone.size;
    content.items.filter(i => i.parent !== null && gone.has(i.parent)).forEach(i => gone.add(i.id));
  }
  content.items.filter(i => (i.from !== null && gone.has(i.from)) || (i.to !== null && gone.has(i.to))).forEach(i => gone.add(i.id));
  return content.items.filter(i => gone.has(i.id));
}

/** The content without the item and what goes with it, and with nothing left naming them. */
export function withoutItem(content: DomainContent, itemId: string): DomainContent {
  const gone = new Set(removedWith(content, itemId).map(i => i.id));
  const kept = (ids: string[]) => ids.filter(id => !gone.has(id));
  const one = (id: string | null) => id !== null && gone.has(id) ? null : id;
  const questions = (all: DraftQuestion[]): DraftQuestion[] => all.map(question => ({
    ...question,
    options: question.options.map(option => ({ ...option, adds: kept(option.adds), questions: questions(option.questions) })),
  }));
  return {
    ...content,
    questions: questions(content.questions),
    items: content.items.filter(i => !gone.has(i.id)).map(i => ({
      ...i, canonicalTerm: one(i.canonicalTerm), primaryActor: one(i.primaryActor), actors: kept(i.actors), goals: kept(i.goals),
      stories: kept(i.stories), scenarios: kept(i.scenarios), useCases: kept(i.useCases),
      relations: i.relations.filter(r => !gone.has(r.goal)),
      steps: i.steps.filter(s => !(s.scenario && gone.has(s.id))).map(s => ({ ...s, actor: one(s.actor) })),
    })),
  };
}
