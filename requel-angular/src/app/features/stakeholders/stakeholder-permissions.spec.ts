import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StakeholderPermissionsComponent } from './stakeholder-permissions';
import { PermissionMatrix } from './permission-matrix';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const key = (entity: string, type: string) => `com.rreganjr.requel.project.${entity}[${type}]`;
const CATALOG = ['Goal', 'UseCase', 'Scenario', 'SolutionElement', 'Stakeholder'].flatMap(entityType =>
  ['Edit', 'Delete', 'Grant'].map(permissionType => ({ entityType, permissionType, permissionKey: key(entityType, permissionType) })))
  .concat([{ entityType: 'Goal', permissionType: 'Approve', permissionKey: key('Goal', 'Approve') },
    { entityType: 'AssistantDefinition', permissionType: 'Edit', permissionKey: key('AssistantDefinition', 'Edit') }]);
const RULES = {
  implied: [{ granted: key('UseCase', 'Edit'), implied: key('Scenario', 'Edit'), reason: 'It edits its primary scenario.' }],
  ownedDeletes: [{ granted: key('UseCase', 'Delete'), flagged: key('Scenario', 'Delete'), note: 'Deletes the scenarios only it uses.' }],
  grantKeys: {},
};

describe('StakeholderPermissionsComponent (#631)', () => {
  let fixture: ComponentFixture<StakeholderPermissionsComponent>;
  let matrix: PermissionMatrix;
  let el: HTMLElement;

  function render(filterable: boolean, ...saved: string[]): void {
    TestBed.configureTestingModule({ imports: [StakeholderPermissionsComponent] });
    matrix = new PermissionMatrix(() => true, () => true);
    matrix.load(CATALOG, RULES, saved);
    fixture = TestBed.createComponent(StakeholderPermissionsComponent);
    fixture.componentRef.setInput('matrix', matrix);
    fixture.componentRef.setInput('filterable', filterable);
    fixture.componentRef.setInput('group', 'requirements');
    fixture.detectChanges();
    el = fixture.nativeElement;
  }

  const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const rowLabels = () => [...el.querySelectorAll('tbody th')].map(th => th.textContent?.trim());

  it('shows the chosen item types, and every one of them without a filter', () => {
    render(true);
    expect(rowLabels()).toEqual(['Goals', 'Use cases', 'Scenarios']);
    fixture.componentInstance.group.set('project');
    fixture.detectChanges();
    expect(rowLabels()).toEqual(['Stakeholders', 'AI definitions']);
    fixture.componentInstance.group.set('all');
    fixture.detectChanges();
    expect(rowLabels()).toHaveLength(6);

    fixture.componentRef.setInput('group', 'requirements');
    fixture.componentRef.setInput('filterable', false);
    fixture.detectChanges();
    expect(rowLabels()).toHaveLength(6);
    expect(byId('stakeholder-permission-filter')).toBeNull();
  });

  it('keeps what is ticked in the rows the filter leaves out', () => {
    render(true, key('Stakeholder', 'Edit'));
    matrix.control(key('Goal', 'Edit')).setValue(true);
    fixture.componentInstance.group.set('model');
    fixture.detectChanges();
    expect(matrix.selectedKeys().sort()).toEqual([key('Goal', 'Edit'), key('Stakeholder', 'Edit')]);
  });

  it('says Included in place of a box, with what includes it', () => {
    render(true, key('UseCase', 'Edit'));
    const included = byId(`stakeholder-included-${key('Scenario', 'Edit')}`)!;
    expect(included.textContent?.replace(/\s+/g, ' ').trim()).toBe('Included with Use case Edit');
    expect(byId(`stakeholder-perm-${key('Scenario', 'Edit')}`)).toBeNull();
    expect(byId('stakeholder-included-summary')?.textContent).toContain('Use case Edit includes editing scenarios.');
  });

  it('has an Approve box only where the item type has that permission', () => {
    render(true);
    expect([...el.querySelectorAll('thead th')].map(th => th.textContent?.trim()))
      .toEqual(['Item type', 'Edit', 'Delete', 'Grant', 'Approve']);
    expect(el.querySelectorAll('[data-testid^="stakeholder-perm-"][data-testid$="[Approve]"]')).toHaveLength(1);
    // The other rows have the cell, so the columns line up.
    expect([...el.querySelectorAll('tbody tr')].every(tr => tr.children.length === 5)).toBe(true);
  });

  it('explains the rules under Permission details, and marks a covered delete', () => {
    render(true, key('UseCase', 'Edit'), key('UseCase', 'Delete'));
    expect(byId(`stakeholder-owned-${key('Scenario', 'Delete')}`)?.textContent).toBe('*');
    expect(byId('stakeholder-permission-details')).toBeNull();
    const toggle = byId('stakeholder-permission-details-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe(byId('stakeholder-permission-details')!.id);
    expect(byId('stakeholder-implied-notes')?.textContent).toContain('It edits its primary scenario.');
    expect(byId('stakeholder-owned-notes')?.textContent).toContain('* Scenario Delete: Deletes the scenarios only it uses.');
    expect(byId('stakeholder-permissions-about')?.textContent).toContain('only ones they hold themselves');
  });

  it('says what AI definitions can do wherever that row shows, without opening anything (#264)', () => {
    render(true);
    expect(byId('stakeholder-definition-risk')).toBeNull();
    fixture.componentInstance.group.set('project');
    fixture.detectChanges();
    expect(byId('stakeholder-definition-risk')?.textContent).toContain('AI definitions: lets this person write the instructions');
  });

  it('names every box, and has no axe-core violations', async () => {
    render(true, key('UseCase', 'Edit'), key('UseCase', 'Delete'));
    byId('stakeholder-permission-details-toggle')!.click();
    fixture.detectChanges();
    expect(el.querySelector(`label[for="perm-${key('Goal', 'Edit')}"]`)?.textContent?.trim()).toBe('Edit Goals');
    expect(el.querySelector(`label[for="perm-${key('Scenario', 'Delete')}"]`)?.textContent).toContain('deleted as owned items');
    await expectNoAxeViolations(el);
  });
});
