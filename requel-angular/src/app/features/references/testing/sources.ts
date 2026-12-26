import { EntitySourceLinkDto, ExternalSourceDto, ProjectSourceDto, SourceRefDto } from '../../../models/provenance';

/** A source as the server reads it, for the specs. */
export function source(over: Partial<ExternalSourceDto> = {}): ExternalSourceDto {
  return { id: 1, system: 'doc', externalId: 'fare-reader-pilot', locatorType: null, locator: null, title: 'Fare reader pilot specification',
    contentHash: null, lastIngestedAt: null, kind: 'specification', note: 'Reader behavior during the pilot.', ...over };
}

export const refOf = ({ system, externalId, title }: ExternalSourceDto): SourceRefDto => ({ system, externalId, title });

export function listed(s: ExternalSourceDto, over: Partial<ProjectSourceDto> = {}): ProjectSourceDto {
  return { source: s, derivedCount: 0, citedByCount: 0, defersTo: [], outranks: [], derivedItemCount: 0, citingItemCount: 0, ...over };
}

let nextId = 1;
export function link(over: Partial<EntitySourceLinkDto> = {}): EntitySourceLinkDto {
  return { id: nextId++, source: source(), relation: 'DERIVED_FROM', entityType: 'Goal', entityId: 7, entityName: 'Honor the daily fare cap',
    fragment: '§ 2.1 Fare rules', ingestedAt: '2026-12-18T12:00:00Z', notInLatestSource: false, editedSinceIngest: false,
    entityKey: 'GO-7Q2K9M', ...over };
}
