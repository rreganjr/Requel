import { SCENARIO_TYPE_OPTIONS, scenarioTypeTone } from './scenario-type';

describe('scenario-type (#628)', () => {
  it('gives each type its tag colour, and an unknown one the neutral colour', () => {
    expect(SCENARIO_TYPE_OPTIONS.map(o => scenarioTypeTone(o.value))).toEqual(['primary', 'neutral', 'info', 'success', 'warning']);
    expect(scenarioTypeTone('Other')).toBe('neutral');
    expect(scenarioTypeTone(null)).toBe('neutral');
  });
});
