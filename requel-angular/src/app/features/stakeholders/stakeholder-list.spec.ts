import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { StakeholderListComponent } from './stakeholder-list';
import { StakeholderService } from '../../core/stakeholder.service';
import { PermissionService } from '../../core/permission.service';
import { StakeholderDto } from '../../models/stakeholder';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';

const user = (id: number, name: string, username: string, teamName: string | null, goalCount: number): StakeholderDto => ({
  id, version: 0, name: `${name} [${username}]`, type: 'user', createdBy: null, entityKey: `SH-00000${id}`, goalCount,
  userDetails: { username, teamName, emailAddress: `${username}@example.com`, phoneNumber: '', permissionKeys: [] }, nonUserDetails: null,
});
const TRANSIT: StakeholderDto = {
  id: 3, version: 0, name: 'Transit operations', type: 'non-user', createdBy: null, entityKey: 'SH-000003', goalCount: 2,
  userDetails: null, nonUserDetails: { text: 'Station attendants and drivers' },
};
const STAKEHOLDERS = [user(1, 'Nina Patel', 'nina.patel', 'Customer experience', 0), TRANSIT, user(2, 'Maya Chen', 'maya.chen', null, 10)];

@Component({ standalone: true, template: 'item' })
class ItemPage {}

describe('StakeholderListComponent (#631)', () => {
  let list: ReturnType<typeof vi.fn>;
  let canEdit: boolean;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    list = vi.fn().mockResolvedValue(STAKEHOLDERS);
    canEdit = true;
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'projects/:name/stakeholders', component: StakeholderListComponent },
          { path: 'projects/:name/stakeholders/:id', component: ItemPage },
        ]),
        { provide: StakeholderService, useValue: { listStakeholders: list } },
        { provide: PermissionService, useValue: { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: () => canEdit } },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  async function open(query = ''): Promise<HTMLElement> {
    await harness.navigateByUrl('/projects/Harbor Transit/stakeholders' + query);
    await settle();
    return harness.routeNativeElement!;
  }
  async function settle(): Promise<void> {
    await new Promise(r => setTimeout(r, 0));
    await harness.fixture.whenStable();
  }
  const el = () => harness.routeNativeElement!;
  const cells = () => [...el().querySelectorAll('tbody tr.dt-row')].map(tr =>
    [...tr.querySelectorAll('td')].map(td => td.textContent?.replace(/\s+/g, ' ').trim()));
  const names = () => [...el().querySelectorAll('tbody .rq-item-link')].map(a => a.textContent?.trim());
  const click = async (selector: string) => { (document.querySelector(selector) as HTMLElement).click(); await settle(); };

  it('shows each one\'s name, key, type, team and goals, by the name people use', async () => {
    await open();
    expect(list).toHaveBeenCalledWith('Harbor Transit');
    expect(cells()).toEqual([
      ['Maya Chenmaya.chen', 'SH-000002', 'Project user', '—', '10', 'Open stakeholder'],
      ['Nina Patelnina.patel', 'SH-000001', 'Project user', 'Customer experience', '0', 'Open stakeholder'],
      ['Transit operations', 'SH-000003', 'No linked account', '—', '2', 'Open stakeholder'],
    ]);
    expect([...el().querySelectorAll('tbody .rq-icon-tile i')].map(i => i.className)).toEqual(['pi pi-user', 'pi pi-user', 'pi pi-users']);
    // Their contact details are on their own page.
    expect(el().textContent).not.toContain('@example.com');
  });

  it('filters by type, in the address, and says so when nothing matches', async () => {
    await open('?type=user');
    expect(names()).toEqual(['Maya Chen', 'Nina Patel']);
    const filters = [...el().querySelectorAll<HTMLElement>('[data-testid="stakeholder-type-filter"] p-togglebutton')];
    expect(filters.map(b => b.textContent?.trim())).toEqual(['All', 'Project users', 'No linked account']);
    filters[2].click();
    await settle();
    expect(names()).toEqual(['Transit operations']);
    expect(router.url).toContain('type=no-account');
    filters[0].click();
    await settle();
    expect(router.url).not.toContain('type=');

    await open('?type=no-account&q=maya');
    expect(el().querySelector('[data-testid="stakeholder-list-no-match"]')).not.toBeNull();
    await open('?type=nonsense');
    expect(names()).toHaveLength(3);
  });

  it('finds them by name, team and email, and sorts goals as numbers', async () => {
    for (const [text, name] of [['transit op', 'Transit operations'], ['customer', 'Nina Patel'], ['maya.chen@', 'Maya Chen']]) {
      await open('?q=' + encodeURIComponent(text));
      expect(names(), text).toEqual([name]);
    }
    await open('?sort=-goalCount');
    expect(names()).toEqual(['Maya Chen', 'Transit operations', 'Nina Patel']);
  });

  it('opens one from its name, its Open link and its row, each coming back to the list as it is', async () => {
    const root = await open('?type=user');
    const row = root.querySelector('tbody tr.dt-row')!;
    const links = [...row.querySelectorAll('a')];
    expect(links.map(a => a.getAttribute('href'))).toEqual(Array(2).fill('/projects/Harbor%20Transit/stakeholders/SH-000002'));
    expect(links[1].getAttribute('aria-label')).toBe('Open stakeholder: Maya Chen');
    (row as HTMLElement).click();
    await settle();
    expect(router.url).toBe('/projects/Harbor%20Transit/stakeholders/SH-000002');
    expect(router.lastSuccessfulNavigation()!.extras.state).toEqual({ listUrl: '/projects/Harbor%20Transit/stakeholders?type=user' });
  });

  it('asks what to add, and opens the wizard for it', async () => {
    for (const [choice, route] of [['stakeholder-add-user', 'new-user'], ['stakeholder-add-no-account', 'new-nonuser']]) {
      await open();
      await click('[data-testid="stakeholder-add"] button');
      const dialog = getOpenDialog()!;
      expect(dialog.textContent).toContain('Add a project user');
      expect(dialog.textContent).toContain('Add without a linked account');
      await expectNoAxeViolations(dialog);
      await click(`[data-testid="${choice}"]`);
      expect(router.url).toBe('/projects/Harbor%20Transit/stakeholders/' + route);
    }
  });

  it('offers to add the first one, and only to someone who can', async () => {
    list.mockResolvedValue([]);
    await open();
    expect(el().textContent).toContain('No stakeholders yet');
    expect(el().querySelectorAll('button').length).toBeGreaterThan(0);
    const empty = el().querySelector('[data-testid="stakeholder-list-empty"]')!;
    (empty.querySelector('button') as HTMLElement).click();
    await settle();
    expect(getOpenDialog()?.textContent).toContain('Add a project user');

    canEdit = false;
    await harness.navigateByUrl('/projects/Other/stakeholders/1');
    await open();
    expect(el().querySelector('[data-testid="stakeholder-add"]')).toBeNull();
    expect(el().querySelector('[data-testid="stakeholder-list-empty"] button')).toBeNull();
  });

  it('offers to try again when the list could not be read', async () => {
    list.mockRejectedValueOnce(new Error('down'));
    await open();
    expect(el().textContent).toContain('Failed to load stakeholders.');
    (el().querySelector('[data-testid="stakeholder-list-error"] button') as HTMLElement).click();
    await settle();
    expect(names()).toHaveLength(3);
  });

  it('has no axe-core violations', async () => {
    await expectNoAxeViolations(await open());
  });
});
