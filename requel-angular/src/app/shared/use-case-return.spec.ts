import { convertToParamMap } from '@angular/router';
import { EntityReferenceDto } from '../models/entity-reference';
import {
  SCENARIO_SAVED_STATE, readUseCaseReturn, returnUseCase, scenarioSaved, scenarioView, takeScenarioSaved, useCaseReturnLink,
  useCaseReturnParams,
} from './use-case-return';

const useCase = (id: number, entityKey: string | null = null) =>
  ({ id, name: `Use case ${id}`, entityType: 'UseCase', entityKey }) as EntityReferenceDto;

describe('use-case-return (#625)', () => {
  it('reads back what it wrote', () => {
    const from = { useCase: 'UC-7Q2K9M', view: 'diagram', step: 'SP-ABC123' } as const;
    expect(readUseCaseReturn(convertToParamMap(useCaseReturnParams(from)))).toEqual(from);
  });

  it('leaves the default view and a missing step off the address', () => {
    expect(useCaseReturnParams({ useCase: 30, view: 'steps', step: null })).toEqual({ useCase: '30', view: null, step: null });
    expect(readUseCaseReturn(convertToParamMap({ useCase: '30' }))).toEqual({ useCase: 30, view: 'steps', step: null });
  });

  it('is null without a use case, or with something that is not one', () => {
    expect(readUseCaseReturn(null)).toBeNull();
    expect(readUseCaseReturn(convertToParamMap({ step: 'SP-ABC123' }))).toBeNull();
    expect(readUseCaseReturn(convertToParamMap({ useCase: '../../admin' }))).toBeNull();
  });

  it('ignores a view or a step it does not know', () => {
    expect(scenarioView('table')).toBe('steps');
    expect(readUseCaseReturn(convertToParamMap({ useCase: '30', view: 'table', step: '<b>' })))
      .toEqual({ useCase: 30, view: 'steps', step: null });
  });

  it('goes back only to a use case the scenario is in, as its primary or an additional one', () => {
    const scenario = {
      primaryOf: [useCase(30, 'UC-7Q2K9M')],
      referencedBy: [useCase(31), { ...useCase(32), entityType: 'Story' } as EntityReferenceDto],
    };
    const back = (ref: number | string) => returnUseCase({ useCase: ref, view: 'steps', step: null }, scenario)?.id;
    expect(back('uc-7q2k9m')).toBe(30);
    expect(back(30)).toBe(30);
    expect(back(31)).toBe(31);
    expect(back(32)).toBeUndefined();
    expect(back('UC-OTHER1')).toBeUndefined();
    expect(returnUseCase(null, scenario)).toBeNull();
    expect(returnUseCase({ useCase: 30, view: 'steps', step: null }, null)).toBeNull();
  });

  it('links to the same scenario and view', () => {
    expect(useCaseReturnLink('P', { useCase: 30, view: 'diagram', step: null }, useCase(30, 'UC-7Q2K9M'), 'SC-1'))
      .toEqual({ commands: ['/projects', 'P', 'use-cases', 'UC-7Q2K9M'], queryParams: { scenario: 'SC-1', view: 'diagram' } });
  });

  it('tells a page that a scenario was just saved, and nothing else', () => {
    expect(scenarioSaved({ [SCENARIO_SAVED_STATE]: { step: 'SP-ABC123' } })).toEqual({ step: 'SP-ABC123' });
    expect(scenarioSaved({ [SCENARIO_SAVED_STATE]: { step: 4 } })).toEqual({ step: null });
    expect(scenarioSaved({ [SCENARIO_SAVED_STATE]: 'yes' })).toBeNull();
    expect(scenarioSaved(undefined)).toBeNull();
  });

  it('says it once, and leaves the rest of the history entry alone', () => {
    const before = history.state;
    try {
      history.replaceState({ navigationId: 4, listUrl: '/projects/P/use-cases', [SCENARIO_SAVED_STATE]: { step: null } }, '');
      expect(takeScenarioSaved()).toEqual({ step: null });
      expect(history.state).toEqual({ navigationId: 4, listUrl: '/projects/P/use-cases' });
      expect(takeScenarioSaved()).toBeNull();
    } finally {
      history.replaceState(before, '');
    }
  });
});
