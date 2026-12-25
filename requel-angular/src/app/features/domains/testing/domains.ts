import { AddDomainResultDto, DomainDto, DomainEntitiesDto, DomainSummaryDto, ProjectDomainDto } from '../../../models/domain';

/** #644: domains for the specs of the pages that show one. */
export const noEntities = (): DomainEntitiesDto =>
  ({ goals: [], actors: [], stories: [], useCases: [], scenarios: [], glossaryTerms: [] });

export function webDomain(extra: Partial<DomainDto> = {}): DomainDto {
  return {
    key: 'web', name: 'Web Application', description: 'For websites.', version: 3,
    base: { ...noEntities(),
      goals: [
        { id: 1, type: 'GOAL', name: 'Pages load fast', text: 'Under two seconds.', tags: ['constraint'], steps: [] },
        { id: 2, type: 'GOAL', name: 'Easy to use', text: null, tags: [], steps: [] }],
      scenarios: [{ id: 1, type: 'SCENARIO', name: 'Read a page', text: null, tags: [], steps: ['Open it', 'Read it'] }] },
    questions: [
      { id: 10, text: 'Where will it run?', severity: 'HIGH', options: [
        { id: 11, text: 'Self-hosted', adds: noEntities(), questions: [{ id: 20, text: 'Who patches the server?', severity: 'MEDIUM',
          options: [{ id: 21, text: 'Our team', questions: [], adds: { ...noEntities(),
            actors: [{ id: 5, type: 'ACTOR', name: 'Server Administrator', text: null, tags: [], steps: [] }] } }] }] },
        { id: 12, text: 'A site builder', questions: [], adds: { ...noEntities(),
          goals: [{ id: 3, type: 'GOAL', name: 'Live within the plan', text: null, tags: ['constraint'], steps: [] }],
          useCases: [{ id: 3, type: 'USE_CASE', name: 'Publish a page', text: null, tags: [], steps: [] }] } },
      ] },
      { id: 30, text: 'Does it take payments?', severity: 'LOW', options: [
        { id: 31, text: 'No', adds: noEntities(), questions: [] }] },
    ],
    ...extra,
  };
}

export const summary = (extra: Partial<DomainSummaryDto> = {}): DomainSummaryDto => ({ key: 'web', name: 'Web Application',
  description: 'For websites.', version: 3, entityCount: 9, questionCount: 3, hidden: false, starterItemCount: 3,
  initialQuestionCount: 2, ...extra });

export const applied = (extra: Partial<ProjectDomainDto> = {}): ProjectDomainDto => ({ key: 'web', name: 'Web Application',
  version: 3, loadedVersion: 3, hidden: false, appliedAt: null, appliedBy: 'ron', ...extra });

export const added = (extra: Partial<AddDomainResultDto> = {}): AddDomainResultDto => ({ key: 'web', name: 'Web Application',
  version: 3, previousVersion: null, outcome: 'ADDED', created: 3, linked: 1, questionsRaised: 2, ...extra });

/** What the server answers when the domain has another version than the one reviewed. */
export const versionChanged = { success: false, entity: null, status: 409, code: 'DOMAIN_VERSION_CHANGED', violations: null,
  error: '"Web Application" is now version 4, not the version 3 that was reviewed. Review it again before adding it.' };
export const noAnswer = { success: false, entity: null, status: 0, violations: null, error: 'Network error' };
