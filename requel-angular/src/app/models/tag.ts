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

/** A tag/category definition. Mirrors the backend TagDto. */
export interface TagDto {
  id: number;
  version: number;
  category: string | null;
  value: string | null;
  projectId: number | null;
  color: string | null;
  createdBy: string | null;
}

/** A reference to an entity a tag is assigned to. */
export interface TagEntityRef {
  entityType: string;
  entityId: number;
}

/** A typed category's rules (Phase 6). Empty allowedEntityTypes/values mean no restriction. */
export interface TagCategoryDto {
  id: number;
  version: number;
  projectId: number | null;
  name: string;
  exclusive: boolean;
  color: string | null;
  allowedEntityTypes: string[];
  values: string[];
}

/** Human display label for a tag: "category=value" when namespaced, else just "value". */
export function tagLabel(tag: Pick<TagDto, 'category' | 'value'>): string {
  return tag.category ? `${tag.category}=${tag.value}` : (tag.value ?? '');
}

/**
 * #641: what the server stores for a category or value: trimmed, lower-cased, and each run of anything but
 * letters and digits as one hyphen. Blank when nothing is left, which the server refuses. The same rules as
 * its `TagNormalizer.slug`.
 */
export function tagSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** #641: the types of item a tag can be on, as the server names them, and what the pages call several. */
export const TAGGABLE_TYPES: readonly { value: string; label: string }[] = [
  { value: 'Goal', label: 'Goals' },
  { value: 'Story', label: 'Stories' },
  { value: 'Actor', label: 'Actors' },
  { value: 'UseCase', label: 'Use cases' },
  { value: 'Scenario', label: 'Scenarios' },
  { value: 'UserStakeholder', label: 'Stakeholders with an account' },
  { value: 'NonUserStakeholder', label: 'Stakeholders without an account' },
  { value: 'SolutionElement', label: 'Model elements' },
  { value: 'ModelRelationship', label: 'Model relationships' },
  { value: 'Project', label: 'Projects' },
];

export function taggableTypeLabel(type: string): string {
  return TAGGABLE_TYPES.find(t => t.value === type)?.label ?? type;
}

/** #641: the colors a category can have. The value is a CSS color, which is what the server keeps and a tag shows. */
export const TAG_COLORS: readonly { value: string; label: string }[] = [
  { value: 'cornflowerblue', label: 'Blue' },
  { value: 'lightseagreen', label: 'Teal' },
  { value: 'mediumseagreen', label: 'Green' },
  { value: 'goldenrod', label: 'Yellow' },
  { value: 'darkorange', label: 'Orange' },
  { value: 'indianred', label: 'Red' },
  { value: 'palevioletred', label: 'Pink' },
  { value: 'mediumpurple', label: 'Purple' },
  { value: 'slategray', label: 'Gray' },
];

/** Who made a tag, from the "Maya Chen [maya.chen]" the server gives: the name, or the username without one. */
export function tagCreator(tag: Pick<TagDto, 'createdBy'>): string {
  const [, name, username] = /^(.*?)\s*\[([^\]]*)\]$/.exec(tag.createdBy ?? '') ?? [null, tag.createdBy ?? '', ''];
  return name || username;
}
