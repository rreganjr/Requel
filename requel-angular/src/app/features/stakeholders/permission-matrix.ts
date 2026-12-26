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
import { computed, signal } from '@angular/core';
import { FormControl, FormRecord } from '@angular/forms';
import { StakeholderPermissionDto, StakeholderPermissionRules } from '../../models/stakeholder';

/** Column order of the permission table. #501: Approve exists only on the reviewable types. */
export const PERMISSION_TYPES = ['Edit', 'Delete', 'Grant', 'Approve'] as const;
export type PermissionType = typeof PERMISSION_TYPES[number];

/** The item types a filter choice shows; `all` is the whole catalog. */
export type PermissionGroupKey = 'requirements' | 'model' | 'project' | 'all';

interface PermissionItem {
  /** One of them, as in "Use case Edit". */
  one: string;
  /** The row's label. */
  many: string;
  group: Exclude<PermissionGroupKey, 'all'>;
}

/** The catalog's item types in the order their rows come in. One that isn't here comes last, under Project. */
const ITEMS: Readonly<Record<string, PermissionItem>> = {
  Goal: { one: 'Goal', many: 'Goals', group: 'requirements' },
  Story: { one: 'Story', many: 'Stories', group: 'requirements' },
  UseCase: { one: 'Use case', many: 'Use cases', group: 'requirements' },
  Actor: { one: 'Actor', many: 'Actors', group: 'requirements' },
  Scenario: { one: 'Scenario', many: 'Scenarios', group: 'requirements' },
  GlossaryTerm: { one: 'Glossary term', many: 'Glossary terms', group: 'requirements' },
  SolutionElement: { one: 'Solution element', many: 'Solution elements', group: 'model' },
  ModelRelationship: { one: 'Relationship', many: 'Relationships', group: 'model' },
  Project: { one: 'Project', many: 'Project', group: 'project' },
  Stakeholder: { one: 'Stakeholder', many: 'Stakeholders', group: 'project' },
  Annotation: { one: 'Note or issue', many: 'Notes and issues', group: 'project' },
  ReportGenerator: { one: 'Document', many: 'Documents', group: 'project' },
  // #264
  AssistantDefinition: { one: 'AI definition', many: 'AI definitions', group: 'project' },
};
const ORDER = Object.keys(ITEMS);

/** "Use case Edit includes editing actors and scenarios." */
const DOING: Readonly<Record<string, string>> = {
  Edit: 'editing', Delete: 'deleting', Grant: 'granting on', Approve: 'approving',
};

/** One row: an item type and the key of each permission it has. */
export interface PermissionRow {
  entityType: string;
  label: string;
  group: Exclude<PermissionGroupKey, 'all'>;
  keys: Partial<Record<PermissionType, string>>;
}

const NO_RULES: StakeholderPermissionRules = { implied: [], ownedDeletes: [], grantKeys: {} };

/** A permission key's item type and permission, such as `UseCase` and `Edit`. */
function partsOf(key: string): { entityType: string; type: string } {
  const open = key.indexOf('[');
  return { entityType: key.substring(key.lastIndexOf('.', open) + 1, open), type: key.substring(open + 1, key.length - 1) };
}

function itemOf(entityType: string): PermissionItem {
  return ITEMS[entityType] ?? { one: entityType, many: entityType, group: 'project' };
}

/** "Use case Edit". */
export function permissionLabel(key: string): string {
  const { entityType, type } = partsOf(key);
  return `${itemOf(entityType).one} ${type}`;
}

function sentenceList(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * A project user's permissions as they are being edited (#631): a checkbox for each permission in the
 * catalog, the rules that tie them together (#75), and the permissions they were last saved with.
 *
 * It always holds the whole catalog. The table can show part of it, but {@link selectedKeys}, which is
 * what a save sends, never depends on that.
 */
export class PermissionMatrix {
  /** One boolean control per permission key. */
  readonly form = new FormRecord<FormControl<boolean>>({});
  readonly rows = signal<PermissionRow[]>([]);
  /** #75: what each permission implies and covers, and which Grant governs it. */
  readonly rules = signal<StakeholderPermissionRules>(NO_RULES);

  /** The ticked permissions, kept in step with the controls. */
  private readonly checked = signal<ReadonlySet<string>>(new Set());
  /** What was last saved, with what it implies. */
  private readonly saved = signal<ReadonlySet<string>>(new Set());
  /** Whether anything differs from what was last saved. Ticking a box and unticking it again doesn't. */
  readonly changed = computed(() => !sameKeys(this.checked(), this.saved()));

  /**
   * @param holds whether the user who is editing holds a permission themselves
   * @param canEdit whether they can edit stakeholders at all
   */
  constructor(private readonly holds: (entityType: string, type: string) => boolean,
              private readonly canEdit: () => boolean) {
    this.form.valueChanges.subscribe(() => this.applyRules());
  }

  /** Builds the table for the catalog, with the saved permissions ticked. */
  load(catalog: StakeholderPermissionDto[], rules: StakeholderPermissionRules | null, savedKeys: readonly string[]): void {
    this.rules.set(rules ?? NO_RULES);
    const rows = new Map<string, PermissionRow>();
    for (const p of catalog) {
      const row = rows.get(p.entityType)
        ?? { entityType: p.entityType, label: itemOf(p.entityType).many, group: itemOf(p.entityType).group, keys: {} };
      row.keys[p.permissionType as PermissionType] = p.permissionKey;
      rows.set(p.entityType, row);
    }
    const place = (row: PermissionRow) => (ORDER.indexOf(row.entityType) + ORDER.length + 1) % (ORDER.length + 1);
    this.rows.set([...rows.values()].sort((a, b) => place(a) - place(b) || a.label.localeCompare(b.label)));
    for (const key of Object.keys(this.form.controls)) {
      this.form.removeControl(key, { emitEvent: false });
    }
    for (const p of catalog) {
      this.form.addControl(p.permissionKey, new FormControl(false, { nonNullable: true }), { emitEvent: false });
    }
    this.reset(savedKeys);
  }

  /** Ticks what was saved, and nothing else. */
  reset(savedKeys: readonly string[]): void {
    this.tick(new Set(savedKeys));
    this.saved.set(this.checked());
  }

  /**
   * Takes the permissions as they are saved now, keeping the unsaved changes: a box the user has changed
   * stays as they left it, and every other one follows what was saved. A save sends every permission, so
   * without this it would undo what someone else had granted or removed in the meantime.
   */
  rebase(savedKeys: readonly string[]): void {
    const before = this.saved();
    const mine = this.checked();
    this.reset(savedKeys);
    const after = new Set(this.checked());
    for (const key of Object.keys(this.form.controls)) {
      if (mine.has(key) !== before.has(key)) {
        if (mine.has(key)) after.add(key); else after.delete(key);
      }
    }
    this.tick(after);
  }

  private tick(keys: ReadonlySet<string>): void {
    for (const [key, control] of Object.entries(this.form.controls)) {
      control.setValue(keys.has(key), { emitEvent: false });
    }
    this.applyRules();
  }

  control(key: string): FormControl<boolean> {
    return this.form.controls[key];
  }

  /** Every ticked permission, shown or not. */
  selectedKeys(): string[] {
    return [...this.checked()];
  }

  /**
   * #75: tick what a ticked permission implies, then disable what is implied or isn't the user's to
   * change. An implied permission whose implier is unticked stays ticked and can be changed.
   */
  applyRules(): void {
    const controls = this.form.controls;
    const checked = new Set(Object.entries(controls).filter(([, c]) => c.value).map(([k]) => k));
    let added = true;
    while (added) {
      added = false;
      for (const rule of this.rules().implied) {
        if (checked.has(rule.granted) && controls[rule.implied] && !checked.has(rule.implied)) {
          controls[rule.implied].setValue(true, { emitEvent: false });
          checked.add(rule.implied);
          added = true;
        }
      }
    }
    if (!sameKeys(checked, this.checked())) this.checked.set(checked);
    for (const [key, control] of Object.entries(controls)) {
      const locked = this.impliers(key).length > 0 || !this.canChange(key);
      if (locked && control.enabled) {
        control.disable({ emitEvent: false });
      } else if (!locked && control.disabled) {
        control.enable({ emitEvent: false });
      }
    }
  }

  /** The ticked permissions that include this one. */
  impliers(key: string): string[] {
    const checked = this.checked();
    return this.rules().implied.filter(r => r.implied === key && checked.has(r.granted)).map(r => r.granted);
  }

  isIncluded(key: string): boolean {
    return this.impliers(key).length > 0;
  }

  /**
   * #75: the server lets the user change a permission only when they hold it and the Grant that governs
   * it. Without the rules, leave it to the server.
   */
  private canChange(key: string): boolean {
    if (!this.canEdit()) return false;
    const grantKey = this.rules().grantKeys[key];
    return !grantKey || (this.holdsKey(key) && this.holdsKey(grantKey));
  }

  private holdsKey(key: string): boolean {
    const { entityType, type } = partsOf(key);
    return this.holds(entityType, type);
  }

  /** #75: the permission isn't given, but another one that is deletes what it owns. */
  isOwnedFlagged(key: string): boolean {
    const checked = this.checked();
    return !checked.has(key) && this.rules().ownedDeletes.some(r => r.flagged === key && checked.has(r.granted));
  }

  /** Why a box can't be changed, or is marked; empty when it is neither. */
  note(key: string): string {
    const impliers = this.impliers(key);
    if (impliers.length > 0) {
      return 'included with ' + impliers.map(permissionLabel).join(', ');
    }
    if (!this.canEdit()) {
      return 'you can\'t change this: it needs Stakeholder Edit';
    }
    if (!this.canChange(key)) {
      const grantKey = this.rules().grantKeys[key];
      return `you can't change this: it needs ${permissionLabel(key)}`
        + (grantKey && grantKey !== key ? ` and ${permissionLabel(grantKey)}` : '');
    }
    return this.isOwnedFlagged(key) ? 'deleted as owned items by another permission, see Permission details' : '';
  }

  /** What each ticked permission includes, for the item types shown: "Use case Edit includes editing actors and scenarios." */
  includedSummary(shown: ReadonlySet<string>): string[] {
    const checked = this.checked();
    const included = new Map<string, string[]>();
    for (const rule of this.rules().implied) {
      const { entityType, type } = partsOf(rule.implied);
      if (!checked.has(rule.granted) || !shown.has(entityType)) continue;
      const what = `${DOING[type] ?? type} ${itemOf(entityType).many.toLowerCase()}`;
      included.set(rule.granted, [...(included.get(rule.granted) ?? []), what]);
    }
    return [...included].map(([granted, what]) => {
      const verb = what[0].slice(0, what[0].lastIndexOf(' ') + 1);
      const same = what.every(w => w.startsWith(verb));
      const items = same ? verb + sentenceList(what.map(w => w.slice(verb.length)).sort()) : sentenceList(what);
      return `${permissionLabel(granted)} includes ${items}.`;
    });
  }

  /** "Scenario Edit is included with Use case Edit: <reason>" for each included permission. */
  readonly impliedNotes = computed(() => {
    const checked = this.checked();
    return [...new Set(this.rules().implied.filter(r => checked.has(r.granted))
      .map(r => `${permissionLabel(r.implied)} is included with ${permissionLabel(r.granted)}: ${r.reason}`))];
  });

  /** One line per owned-delete note in effect, naming the deletes it covers. */
  readonly ownedNotes = computed(() => {
    const checked = this.checked();
    const byNote = new Map<string, Set<string>>();
    for (const rule of this.rules().ownedDeletes) {
      if (checked.has(rule.granted) && !checked.has(rule.flagged)) {
        byNote.set(rule.note, (byNote.get(rule.note) ?? new Set()).add(permissionLabel(rule.flagged)));
      }
    }
    return [...byNote].map(([note, labels]) => `${[...labels].join(', ')}: ${note}`);
  });
}

function sameKeys(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every(key => b.has(key));
}
