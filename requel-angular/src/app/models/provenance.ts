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

/**
 * Where an entity came from (issue #272), from
 * `GET /api/projects/{name}/entities/{type}/{id}/sources`. Read-only: sources are recorded by an
 * ingest through the gateway, never from the UI.
 */
export interface ExternalSourceDto {
  id: number;
  /** Lower-cased source family, e.g. `jira`. */
  system: string;
  /** The source's own identifier, exactly as recorded, e.g. `PROJ-1234`. */
  externalId: string;
  /** `URL` or `PATH`, or null when the source has no locator. */
  locatorType: 'URL' | 'PATH' | null;
  locator: string | null;
  title: string | null;
  contentHash: string | null;
  lastIngestedAt: string | null;
  /** Issue #273: what sort of document, lower-cased, e.g. `runbook`; null when not recorded. */
  kind: string | null;
  /** Issue #273: why the source matters to the project; null when not recorded. */
  note: string | null;
}

export interface EntitySourceLinkDto {
  id: number;
  source: ExternalSourceDto;
  /** `DERIVED_FROM` (the entity was built from it) or `CITES` (it refers to it, #273). */
  relation: 'DERIVED_FROM' | 'CITES' | string;
  entityType: string;
  entityId: number;
  entityName: string | null;
  /** The part of the source, e.g. `AC-4` or `p.12`; null for the whole source. */
  fragment: string | null;
  ingestedAt: string | null;
  /** The source has a newer version than the one this fragment was last seen in. */
  notInLatestSource: boolean;
  /** The entity changed in Requel since it was ingested. */
  editedSinceIngest: boolean;
  /** #640: the entity's key; null when it can't be read. */
  entityKey?: string | null;
}

/** Issue #273: a source named by its identity, for the ends of a precedence edge. */
export interface SourceRefDto {
  system: string;
  externalId: string;
  title: string | null;
}

/** Issue #273: `subordinate` defers to `superior` — where the two disagree, the superior wins. */
export interface SourceAuthorityDto {
  subordinate: SourceRefDto;
  superior: SourceRefDto;
  note: string | null;
}

/** Issue #273: one of a project's sources, with what is linked to it and its direct precedence. */
export interface ProjectSourceDto {
  source: ExternalSourceDto;
  /** Links, of which an item has one for each fragment. */
  derivedCount: number;
  citedByCount: number;
  defersTo: SourceRefDto[];
  outranks: SourceRefDto[];
  /** #640: items, each counted once. */
  derivedItemCount: number;
  citingItemCount: number;
}

/** Issue #273: the project's sources and references, and every precedence edge between them. */
export interface ProjectSourcesDto {
  sources: ProjectSourceDto[];
  authority: SourceAuthorityDto[];
}

/** Issue #640: a source with every link to it. */
export interface SourceEntitiesDto {
  source: ExternalSourceDto;
  links: EntitySourceLinkDto[];
}

/** Issue #273: which of two sources to follow where they disagree. */
export interface SourceComparisonDto {
  /** `NONE` when no chain of deference joins them. */
  winner: 'A' | 'B' | 'NONE';
  a: SourceRefDto;
  b: SourceRefDto;
  /** From the source that gives way up to the winner, both included; empty for `NONE`. */
  chain: SourceRefDto[];
}

/** #609: the source system of the entities a domain added; the external id is the domain's key. */
export const DOMAIN_SOURCE_SYSTEM = 'requel-domain';

const SYSTEM_LABELS: Readonly<Record<string, string>> = {
  doc: 'Document',
  document: 'Document',
  jira: 'Jira',
  github: 'GitHub',
  gitlab: 'GitLab',
  confluence: 'Confluence',
  [DOMAIN_SOURCE_SYSTEM]: 'Requel domain',
};

/** #640: where a source is kept, in words. One not known here shows as it was recorded. */
export function systemLabel(system: string): string {
  return SYSTEM_LABELS[system] ?? system;
}

/** #640: what a source is called: its title, or its external id without one. */
export function sourceTitle(source: SourceRefDto): string {
  return source.title || source.externalId;
}

/** #640: whether another of these sources has this one's title, so that the title alone doesn't tell them apart. */
export function sharesTitle(source: SourceRefDto, sources: readonly SourceRefDto[]): boolean {
  return sources.some(s => !sameSource(s, source) && sourceTitle(s) === sourceTitle(source));
}

/** #640: a source in a choice of these: its title, with what identifies it when another has the same one. */
export function sourceLabel(source: SourceRefDto, sources: readonly SourceRefDto[]): string {
  return sharesTitle(source, sources) ? `${sourceTitle(source)} (${sourceIdentity(source)})` : sourceTitle(source);
}

/** #640: the system a source is in and what it is called there, such as "Jira · FARE-12". */
export function sourceIdentity(source: SourceRefDto): string {
  return `${systemLabel(source.system)} · ${source.externalId}`;
}

/** #640: a source's kind as a label, such as "Meeting notes"; blank when none is recorded. */
export function kindLabel(kind: string | null): string {
  return kind ? kind[0].toUpperCase() + kind.slice(1) : '';
}

/** #640: the icon for a source, by what it is and where it is kept. */
export function sourceIcon(source: ExternalSourceDto): string {
  const kind = source.kind ?? '';
  if (source.system === DOMAIN_SOURCE_SYSTEM) return 'pi pi-box';
  if (/issue|ticket|epic|bug/.test(kind)) return 'pi pi-ticket';
  if (/note|guide|runbook|manual/.test(kind)) return 'pi pi-book';
  return !kind && ['jira', 'github', 'gitlab'].includes(source.system) ? 'pi pi-ticket' : 'pi pi-file';
}

/** #640: whether two references name the same source. */
export function sameSource(a: SourceRefDto, b: SourceRefDto): boolean {
  return a.system === b.system && a.externalId === b.externalId;
}

/**
 * #640: a system or an external id as one segment of a page's address. The server refuses an address
 * whose path has an encoded slash, backslash, percent sign, semicolon or control character, so a reload
 * would fail, and a segment of only dots means another folder. Those are written as `~` and their code,
 * and so is `~` itself: `docs/guide.pdf` is `docs~2Fguide.pdf`.
 */
export function toSegment(text: string): string {
  const special = /^\.+$/.test(text) ? /[.]/g : /[~/\\%;\p{Cc}\u2028\u2029]/gu;
  return text.replace(special, c => c === '~' ? '~7E' : c === '.' ? '~2E' : encodeURIComponent(c).replaceAll('%', '~'));
}

/** What {@link toSegment} was given; text it couldn't have written comes back as it is. */
export function fromSegment(segment: string): string {
  try {
    return segment.replace(/(?:~[0-9A-F]{2})+/gi, code => decodeURIComponent(code.replaceAll('~', '%')));
  } catch {
    return segment;
  }
}

/** #640: the router link to a source's page. */
export function sourceRoute(projectName: string, source: SourceRefDto): string[] {
  return ['/projects', projectName, 'references', toSegment(source.system), toSegment(source.externalId)];
}
