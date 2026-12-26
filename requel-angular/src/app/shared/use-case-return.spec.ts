import { convertToParamMap } from '@angular/router';
import { EntityReferenceDto } from '../models/entity-reference';
import {
  SCENARIO_SAVED_STATE, readOpenedStep, readScenarioReturn, readUseCaseReturn, returnScenario, returnUseCase, scenarioReturnLink,
  scenarioReturnParams, scenarioSaved, scenarioView, takeScenarioSaved, useCaseReturnLink, useCaseReturnParams,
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

  describe('from a step\'s page to its scenario (#628)', () => {
    const from = { useCase: 'UC-7Q2K9M', view: 'diagram', step: 'SP-ABC123' } as const;
    const usedIn = [{ id: 7, name: 'Pay', entityType: 'Scenario', entityKey: 'SC-PAY001' }, { id: 8, name: 'Ride', entityType: 'Scenario' }];

    it('takes the use case along, and leaves the step to the page', () => {
      expect(scenarioReturnParams('SC-PAY001', null)).toEqual({ scenario: 'SC-PAY001' });
      const params = scenarioReturnParams('SC-PAY001', from);
      expect(params).toEqual({ scenario: 'SC-PAY001', useCase: 'UC-7Q2K9M', view: 'diagram', step: null });
      expect(readScenarioReturn(convertToParamMap(params))).toEqual({ scenario: 'SC-PAY001', from: { ...from, step: null } });
    });

    it('is null without a scenario, or with something that is not one', () => {
      expect(readScenarioReturn(convertToParamMap({ useCase: '30' }))).toBeNull();
      expect(readScenarioReturn(convertToParamMap({ scenario: '../x' }))).toBeNull();
      expect(readScenarioReturn(null)).toBeNull();
    });

    it('goes back only to a scenario that uses the step', () => {
      const back = (scenario: number | string) => returnScenario({ scenario, from: null }, { usedIn })?.id;
      expect(back('sc-pay001')).toBe(7);
      expect(back(8)).toBe(8);
      expect(back('SC-GONE01')).toBeUndefined();
      expect(returnScenario({ scenario: 7, from: null }, null)).toBeNull();
      expect(returnScenario(null, { usedIn })).toBeNull();
    });

    it('links to the scenario on the step, and on to the use case', () => {
      expect(scenarioReturnLink('P', { scenario: 'SC-PAY001', from }, usedIn[0] as EntityReferenceDto, 'SP-ONE001')).toEqual({
        commands: ['/projects', 'P', 'scenarios', 'SC-PAY001'], queryParams: { useCase: 'UC-7Q2K9M', view: 'diagram', step: 'SP-ONE001' } });
      expect(scenarioReturnLink('P', { scenario: 8, from: null }, usedIn[1] as EntityReferenceDto, null))
        .toEqual({ commands: ['/projects', 'P', 'scenarios', 8], queryParams: { step: null } });
    });

    it('reads the step a scenario opens on, by key only', () => {
      expect(readOpenedStep(convertToParamMap({ step: 'SP-ABC123' }))).toBe('SP-ABC123');
      expect(readOpenedStep(convertToParamMap({ step: '12' }))).toBeNull();
      expect(readOpenedStep(null)).toBeNull();
    });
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
