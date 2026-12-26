import { PermissionMatrix, permissionLabel } from './permission-matrix';
import { StakeholderPermissionDto, StakeholderPermissionRules } from '../../models/stakeholder';

const key = (entity: string, type: string) => `com.rreganjr.requel.project.${entity}[${type}]`;
const TYPES = ['Edit', 'Delete', 'Grant'];
const CATALOG: StakeholderPermissionDto[] = [
  ...['Stakeholder', 'Scenario', 'Goal', 'UseCase', 'Actor', 'SolutionElement'].flatMap(entityType =>
    TYPES.map(permissionType => ({ entityType, permissionType, permissionKey: key(entityType, permissionType) }))),
  { entityType: 'Goal', permissionType: 'Approve', permissionKey: key('Goal', 'Approve') },
  { entityType: 'AssistantDefinition', permissionType: 'Edit', permissionKey: key('AssistantDefinition', 'Edit') },
  { entityType: 'Project', permissionType: 'Grant', permissionKey: key('Project', 'Grant') },
];
const RULES: StakeholderPermissionRules = {
  implied: [
    { granted: key('UseCase', 'Edit'), implied: key('Scenario', 'Edit'), reason: 'It edits its primary scenario.' },
    { granted: key('UseCase', 'Edit'), implied: key('Actor', 'Edit'), reason: 'It can create its primary actor.' },
    { granted: key('Actor', 'Edit'), implied: key('SolutionElement', 'Edit'), reason: 'Same people.' },
  ],
  ownedDeletes: [
    { granted: key('UseCase', 'Delete'), flagged: key('Scenario', 'Delete'), note: 'Deletes the scenarios only it uses.' },
  ],
  grantKeys: Object.fromEntries(CATALOG.map(p => [p.permissionKey,
    p.entityType === 'AssistantDefinition' ? key('Project', 'Grant') : key(p.entityType, 'Grant')])),
};

describe('PermissionMatrix (#75, #631)', () => {
  /** What the person who is editing holds; everything unless a test says otherwise. */
  let lacks: string[];
  let canEdit: boolean;
  let matrix: PermissionMatrix;

  beforeEach(() => {
    lacks = [];
    canEdit = true;
    matrix = new PermissionMatrix((entity, type) => !lacks.includes(`${entity} ${type}`), () => canEdit);
  });

  const load = (...saved: string[]) => matrix.load(CATALOG, RULES, saved);
  const tick = (k: string, value = true) => matrix.control(k).setValue(value);
  const selected = () => matrix.selectedKeys().sort();

  it('has a row for each item type, requirements first, with the permissions each one has', () => {
    load();
    expect(matrix.rows().map(r => r.label)).toEqual(
      ['Goals', 'Use cases', 'Actors', 'Scenarios', 'Solution elements', 'Project', 'Stakeholders', 'AI definitions']);
    expect(matrix.rows()[0].keys.Approve).toBe(key('Goal', 'Approve'));
    expect(matrix.rows()[1].keys.Approve).toBeUndefined();
  });

  it('puts an item type it does not know last, under its own name', () => {
    matrix.load([...CATALOG, { entityType: 'Widget', permissionType: 'Edit', permissionKey: key('Widget', 'Edit') }], RULES, []);
    expect(matrix.rows().at(-1)).toMatchObject({ label: 'Widget', group: 'project' });
    expect(permissionLabel(key('Widget', 'Edit'))).toBe('Widget Edit');
  });

  it('ticks what a permission includes, through more than one step, and locks it', () => {
    load();
    tick(key('UseCase', 'Edit'));
    expect(selected()).toEqual([key('Actor', 'Edit'), key('Scenario', 'Edit'), key('SolutionElement', 'Edit'), key('UseCase', 'Edit')]);
    for (const entity of ['Actor', 'Scenario', 'SolutionElement']) {
      expect(matrix.isIncluded(key(entity, 'Edit')), entity).toBe(true);
      expect(matrix.control(key(entity, 'Edit')).disabled, entity).toBe(true);
    }
    expect(matrix.note(key('Scenario', 'Edit'))).toBe('included with Use case Edit');
  });

  it('leaves an included permission ticked, and open to change, once nothing includes it', () => {
    load(key('UseCase', 'Edit'), key('Scenario', 'Edit'), key('Actor', 'Edit'), key('SolutionElement', 'Edit'));
    tick(key('UseCase', 'Edit'), false);
    expect(matrix.control(key('Scenario', 'Edit')).value).toBe(true);
    expect(matrix.control(key('Scenario', 'Edit')).enabled).toBe(true);
    expect(matrix.isIncluded(key('Scenario', 'Edit'))).toBe(false);
  });

  it('counts a change only while something differs from what was saved', () => {
    load(key('Goal', 'Edit'));
    expect(matrix.changed()).toBe(false);
    tick(key('Goal', 'Delete'));
    expect(matrix.changed()).toBe(true);
    tick(key('Goal', 'Delete'), false);
    expect(matrix.changed()).toBe(false);
  });

  it('does not count what loading filled in as a change', () => {
    // Saved before the rule existed: what it includes is missing from the saved keys.
    load(key('UseCase', 'Edit'));
    expect(selected()).toContain(key('Scenario', 'Edit'));
    expect(matrix.changed()).toBe(false);
  });

  it('locks what the user cannot grant, and says what it needs', () => {
    lacks = ['Goal Grant'];
    load(key('Goal', 'Edit'));
    expect(matrix.control(key('Goal', 'Edit')).disabled).toBe(true);
    expect(matrix.note(key('Goal', 'Edit'))).toBe("you can't change this: it needs Goal Edit and Goal Grant");
    expect(matrix.note(key('Goal', 'Grant'))).toBe("you can't change this: it needs Goal Grant");
    // Locked, and still one of the permissions a save sends.
    expect(selected()).toEqual([key('Goal', 'Edit')]);
    expect(matrix.control(key('UseCase', 'Edit')).enabled).toBe(true);
  });

  it('locks everything for someone who cannot edit stakeholders', () => {
    canEdit = false;
    load(key('Goal', 'Edit'));
    expect(Object.values(matrix.form.controls).every(c => c.disabled)).toBe(true);
    expect(matrix.note(key('Goal', 'Edit'))).toBe("you can't change this: it needs Stakeholder Edit");
  });

  it('locks and unlocks again when the user\'s own permissions change, keeping what they ticked', () => {
    load();
    tick(key('Goal', 'Edit'));
    lacks = ['Goal Grant'];
    matrix.applyRules();
    expect(matrix.control(key('Goal', 'Edit')).disabled).toBe(true);
    expect(selected()).toEqual([key('Goal', 'Edit')]);
    lacks = [];
    matrix.applyRules();
    expect(matrix.control(key('Goal', 'Edit')).enabled).toBe(true);
  });

  it('marks a delete that another permission covers, without giving it', () => {
    load(key('UseCase', 'Delete'));
    expect(matrix.isOwnedFlagged(key('Scenario', 'Delete'))).toBe(true);
    expect(matrix.note(key('Scenario', 'Delete'))).toContain('see Permission details');
    expect(matrix.ownedNotes()).toEqual(['Scenario Delete: Deletes the scenarios only it uses.']);
    expect(selected()).toEqual([key('UseCase', 'Delete')]);
    tick(key('Scenario', 'Delete'));
    expect(matrix.isOwnedFlagged(key('Scenario', 'Delete'))).toBe(false);
    expect(matrix.ownedNotes()).toEqual([]);
  });

  it('says what the ticked permissions include, for the item types shown', () => {
    load(key('UseCase', 'Edit'));
    expect(matrix.includedSummary(new Set(['UseCase', 'Actor', 'Scenario']))).toEqual(
      ['Use case Edit includes editing actors and scenarios.']);
    expect(matrix.includedSummary(new Set(['SolutionElement']))).toEqual(['Actor Edit includes editing solution elements.']);
    expect(matrix.impliedNotes()).toContain('Scenario Edit is included with Use case Edit: It edits its primary scenario.');
    tick(key('UseCase', 'Edit'), false);
    tick(key('Actor', 'Edit'), false);
    expect(matrix.includedSummary(new Set(['UseCase', 'Actor', 'Scenario', 'SolutionElement']))).toEqual([]);
  });

  describe('when the saved permissions change under unsaved ones', () => {
    it('keeps each box the user changed and takes the others', () => {
      load(key('Goal', 'Edit'), key('Stakeholder', 'Edit'));
      tick(key('Goal', 'Delete'));
      tick(key('Goal', 'Edit'), false);

      // Someone else gave Actor Delete and took Stakeholder Edit away.
      matrix.rebase([key('Goal', 'Edit'), key('Actor', 'Delete')]);

      expect(selected()).toEqual([key('Actor', 'Delete'), key('Goal', 'Delete')]);
      expect(matrix.changed()).toBe(true);
    });

    it('has nothing left to save when both made the same change', () => {
      load(key('Goal', 'Edit'));
      tick(key('Goal', 'Delete'));
      matrix.rebase([key('Goal', 'Edit'), key('Goal', 'Delete')]);
      expect(selected()).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit')]);
      expect(matrix.changed()).toBe(false);
    });

    it('applies the rules to the result', () => {
      load();
      tick(key('Goal', 'Edit'));
      matrix.rebase([key('UseCase', 'Edit')]);
      expect(selected()).toEqual([key('Actor', 'Edit'), key('Goal', 'Edit'), key('Scenario', 'Edit'),
        key('SolutionElement', 'Edit'), key('UseCase', 'Edit')]);
      expect(matrix.control(key('Scenario', 'Edit')).disabled).toBe(true);
      matrix.reset([key('UseCase', 'Edit')]);
      expect(matrix.changed()).toBe(false);
      expect(selected()).not.toContain(key('Goal', 'Edit'));
    });
  });

  it('leaves every decision to the server when the rules could not be read', () => {
    matrix.load(CATALOG, null, [key('UseCase', 'Edit')]);
    expect(selected()).toEqual([key('UseCase', 'Edit')]);
    expect(matrix.control(key('Scenario', 'Edit')).enabled).toBe(true);
    expect(matrix.impliedNotes()).toEqual([]);
  });
});
