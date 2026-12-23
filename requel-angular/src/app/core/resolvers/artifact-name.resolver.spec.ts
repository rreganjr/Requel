import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RedirectCommand, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { artifactNameResolver } from './artifact-name.resolver';
import { GoalService } from '../goal.service';
import { ScenarioService } from '../scenario.service';
import { SolutionElementService } from '../solution-element.service';
import { ModelRelationshipService } from '../model-relationship.service';
import { StakeholderService } from '../stakeholder.service';

function routeSnapshot(
  data: Record<string, unknown>,
  params: Record<string, string>,
): ActivatedRouteSnapshot {
  return { data, paramMap: convertToParamMap(params) } as unknown as ActivatedRouteSnapshot;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function run(route: ActivatedRouteSnapshot, providers: any[]) {
  TestBed.configureTestingModule({ providers });
  return TestBed.runInInjectionContext(() =>
    artifactNameResolver(route, {} as RouterStateSnapshot),
  );
}

describe('artifactNameResolver (#154)', () => {
  it('resolves a goal to its name and calls the service with (projectName, numeric id)', async () => {
    const getGoal = vi.fn().mockResolvedValue({ id: 12, name: 'Login flow' });
    const result = await run(
      routeSnapshot({ artifactType: 'goal' }, { name: 'Acme', goalId: '12' }),
      [{ provide: GoalService, useValue: { getGoal } }],
    );
    expect(result).toBe('Login flow');
    expect(getGoal).toHaveBeenCalledWith('Acme', 12);
  });

  it('dispatches on artifactType (stakeholder → StakeholderService)', async () => {
    const getStakeholder = vi.fn().mockResolvedValue({ id: 3, name: 'Program Office' });
    const result = await run(
      routeSnapshot({ artifactType: 'stakeholder' }, { name: 'Acme', stakeholderId: '3' }),
      [{ provide: StakeholderService, useValue: { getStakeholder } }],
    );
    expect(result).toBe('Program Office');
    expect(getStakeholder).toHaveBeenCalledWith('Acme', 3);
  });

  it('resolves a step (#476) through ScenarioService.getStep', async () => {
    const getStep = vi.fn().mockResolvedValue({ id: 9, name: 'Member signs in' });
    const result = await run(
      routeSnapshot({ artifactType: 'step' }, { name: 'Acme', stepId: '9' }),
      [{ provide: ScenarioService, useValue: { getStep } }],
    );
    expect(result).toBe('Member signs in');
    expect(getStep).toHaveBeenCalledWith('Acme', 9);
  });

  it('#584: resolves a solution element', async () => {
    const getElement = vi.fn().mockResolvedValue({ id: 4, name: 'Web App' });
    expect(await run(
      routeSnapshot({ artifactType: 'solution-element' }, { name: 'Acme', elementId: '4' }),
      [{ provide: SolutionElementService, useValue: { getElement } }],
    )).toBe('Web App');
    expect(getElement).toHaveBeenCalledWith('Acme', 4);
  });

  it('#584: resolves a relationship to its ends label', async () => {
    const getRelationship = vi.fn().mockResolvedValue({ id: 9, name: 'Customer → Web App' });
    expect(await run(
      routeSnapshot({ artifactType: 'model-relationship' }, { name: 'Acme', relationshipId: '9' }),
      [{ provide: ModelRelationshipService, useValue: { getRelationship } }],
    )).toBe('Customer → Web App');
  });

  it('fails soft to null when the fetch rejects (never blocks navigation)', async () => {
    const getGoal = vi.fn().mockRejectedValue(new Error('boom'));
    const result = await run(
      routeSnapshot({ artifactType: 'goal' }, { name: 'Acme', goalId: '12' }),
      [{ provide: GoalService, useValue: { getGoal } }],
    );
    expect(result).toBeNull();
  });

  it('returns null for text that is neither an id nor a key without calling any service', async () => {
    const getGoal = vi.fn();
    const result = await run(
      routeSnapshot({ artifactType: 'goal' }, { name: 'Acme', goalId: 'not-a-number' }),
      [{ provide: GoalService, useValue: { getGoal } }],
    );
    expect(result).toBeNull();
    expect(getGoal).not.toHaveBeenCalled();
  });

  it('returns null when artifactType is missing', async () => {
    const result = await run(
      routeSnapshot({}, { name: 'Acme', goalId: '12' }),
      [{ provide: GoalService, useValue: { getGoal: vi.fn() } }],
    );
    expect(result).toBeNull();
  });

  it('returns null when the project name param is absent', async () => {
    const result = await run(
      routeSnapshot({ artifactType: 'goal' }, { goalId: '12' }),
      [{ provide: GoalService, useValue: { getGoal: vi.fn() } }],
    );
    expect(result).toBeNull();
  });

  describe('#648: the address becomes the item\'s permanent one', () => {
    const goalAt = (goalId: string, getGoal: ReturnType<typeof vi.fn>) => TestBed.resetTestingModule() && run(
      { ...routeSnapshot({ artifactType: 'goal' }, { name: 'Acme Co', goalId }),
        queryParams: { from: 'search' }, fragment: 'annotations' } as unknown as ActivatedRouteSnapshot,
      [{ provide: GoalService, useValue: { getGoal } }]);
    const urlOf = (result: unknown): string => {
      expect(result).toBeInstanceOf(RedirectCommand);
      return (result as RedirectCommand).redirectTo.toString();
    };

    it('an id goes to the key, keeping the query and fragment', async () => {
      const getGoal = vi.fn().mockResolvedValue({ id: 12, name: 'Login flow', entityKey: 'GO-7Q2K9M' });
      expect(urlOf(await goalAt('12', getGoal)))
        .toBe('/projects/Acme%20Co/goals/GO-7Q2K9M?from=search#annotations');
    });

    it('a key opens the item, and one in another case goes to its canonical form', async () => {
      const getGoal = vi.fn().mockResolvedValue({ id: 12, name: 'Login flow', entityKey: 'GO-7Q2K9M' });
      expect(await goalAt('GO-7Q2K9M', getGoal)).toBe('Login flow');
      expect(getGoal).toHaveBeenCalledWith('Acme Co', 'GO-7Q2K9M');
      expect(urlOf(await goalAt('go-7q2k9m', getGoal))).toContain('/goals/GO-7Q2K9M');
    });

    it('an item without a key stays at its id', async () => {
      expect(await goalAt('12', vi.fn().mockResolvedValue({ id: 12, name: 'Login flow' }))).toBe('Login flow');
    });

    it('a key of another type goes to that type\'s page, without asking the server', async () => {
      const getGoal = vi.fn();
      expect(urlOf(await goalAt('st-7q2k9m', getGoal))).toContain('/projects/Acme%20Co/stories/ST-7Q2K9M');
      expect(urlOf(await goalAt('SE-7Q2K9M', getGoal))).toContain('/projects/Acme%20Co/model/elements/SE-7Q2K9M');
      expect(getGoal).not.toHaveBeenCalled();
    });
  });
});
