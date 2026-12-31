import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DomainService } from '../../core/domain.service';
import { PermissionService } from '../../core/permission.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { added, applied, noAnswer, summary, versionChanged } from './testing/domains';
import { ProjectDomainsComponent } from './project-domains';

describe('ProjectDomainsComponent (#644)', () => {
  const service = { projectDomains: vi.fn(), list: vi.fn(), add: vi.fn() };
  let canEdit: boolean;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    canEdit = true;
    Object.values(service).forEach(f => f.mockReset());
    service.projectDomains.mockResolvedValue([applied({ version: 2 })]);
    service.list.mockResolvedValue([summary(), summary({ key: 'shop', name: 'Web Shop', version: 1, description: 'A small shop.' }),
      summary({ key: 'old', name: 'Retired', hidden: true })]);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'projects/:name/domains', component: ProjectDomainsComponent }]),
      { provide: DomainService, useValue: service },
      { provide: PermissionService, useValue: { loadForProject: vi.fn().mockResolvedValue(undefined),
        canEdit: (type: string) => canEdit && type === 'Annotation' } }] });
  });

  async function settle() {
    await harness.fixture.whenStable();
    harness.detectChanges();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
  }
  async function open() {
    harness = await RouterTestingHarness.create('/projects/Permit%20Portal/domains');
    await settle();
  }
  const find = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const click = async (testid: string) => { find(testid)!.querySelector('button')!.click(); await settle(); };

  it('lists what the project has with its versions, and what it could add', async () => {
    await open();
    const row = find('project-domain-web')!;
    for (const text of ['Web Application', 'Version 2 applied', 'Version 3 available', 'For websites.']) expect(row.textContent).toContain(text);
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/projects/Permit%20Portal/domains/web');
    expect(find('project-domain-shop')?.textContent).toContain('Version 1');
    expect(find('project-domain-shop')?.textContent).toMatch(/3\s*starter items/);
    expect(find('project-domain-preview-shop')?.getAttribute('href')).toBe('/projects/Permit%20Portal/domains/shop');
    expect(find('project-domain-old')).toBeNull();
    expect(find('project-domains-back')?.getAttribute('href')).toBe('/projects/Permit%20Portal');
    await expectNoAxeViolations(harness.routeNativeElement!);
  });

  it('says why a domain has no update: the server lacks it, has an older one, or hides it', async () => {
    service.projectDomains.mockResolvedValue([applied({ key: 'gone', name: 'Gone', loadedVersion: null }),
      applied({ key: 'back', name: 'Back', version: 5, loadedVersion: 4 }),
      applied({ key: 'old', name: 'Retired', version: 1, loadedVersion: 2, hidden: true }), applied()]);
    await open();
    expect(find('project-domain-problem-gone')?.textContent).toContain("doesn't have this domain");
    expect(find('project-domain-gone')?.querySelector('a')).toBeNull();
    expect(find('project-domain-problem-back')?.textContent).toContain('only version 4');
    expect(find('project-domain-problem-old')?.textContent).toContain('hidden');
    expect(find('project-domain-problem-web')).toBeNull();
    for (const key of ['gone', 'back', 'old', 'web']) expect(find(`project-domain-review-${key}`), key).toBeNull();
  });

  it('without permission to edit issues, there is no update to review', async () => {
    canEdit = false;
    await open();
    expect(find('project-domain-available-web')).not.toBeNull();
    expect(find('project-domain-review-web')).toBeNull();
  });

  it("offers nothing on the last project's permissions, when this one's can't be read", async () => {
    vi.spyOn(TestBed.inject(PermissionService), 'loadForProject').mockRejectedValue(new Error('offline'));
    await open();
    expect(find('project-domain-available-web')).not.toBeNull();
    expect(find('project-domain-review-web')).toBeNull();
  });

  it('reviews an update, applies that version, and shows what it did', async () => {
    service.add.mockResolvedValue({ success: true, entity: added({ outcome: 'UPDATED', previousVersion: 2, created: 1, linked: 14, questionsRaised: 1 }) });
    await open();
    await click('project-domain-review-web');
    expect(find('domain-update-versions')?.textContent).toMatch(/Version 2\s*to\s*Version 3/);
    expect(service.add).not.toHaveBeenCalled();
    service.projectDomains.mockResolvedValue([applied()]);
    await click('domain-update-confirm');
    expect(service.add).toHaveBeenCalledExactlyOnceWith('Permit Portal', 'web', 3);
    expect(find('domain-update-dialog')).toBeNull();
    const outcome = find('domain-outcome')!;
    expect(outcome.textContent).toContain('Updated Web Application from version 2 to version 3.');
    expect(find('domain-outcome-counts')?.textContent).toContain('1 new item, 14 items matched to what the project had, and 1 new question.');
    expect(find('domain-outcome-issues')?.getAttribute('href')).toBe('/projects/Permit%20Portal/open-issues');
    expect(document.activeElement).toBe(outcome);
    expect(find('project-domain-available-web')).toBeNull();
    await expectNoAxeViolations(harness.routeNativeElement!);
  });

  it('a version that changed meanwhile is shown to review, and only then applied', async () => {
    service.add.mockResolvedValueOnce(versionChanged).mockResolvedValueOnce({ success: true, entity: added({ outcome: 'UPDATED', version: 4, previousVersion: 2 }) });
    await open();
    await click('project-domain-review-web');
    service.projectDomains.mockResolvedValue([applied({ version: 2, loadedVersion: 4 })]);
    await click('domain-update-confirm');
    expect(find('domain-update-error')?.textContent).toContain('nothing was updated');
    expect(find('domain-update-versions')?.textContent).toMatch(/Version 4/);
    await click('domain-update-confirm');
    expect(service.add).toHaveBeenLastCalledWith('Permit Portal', 'web', 4);
    expect(find('domain-outcome')).not.toBeNull();
  });

  it('a failed update stays open to try again, and Cancel applies nothing', async () => {
    service.add.mockResolvedValue(noAnswer);
    await open();
    await click('project-domain-review-web');
    await click('domain-update-confirm');
    expect(find('domain-update-error')?.textContent).toContain("didn't get an answer");
    await click('domain-update-cancel');
    expect(find('domain-update-dialog')).toBeNull();
    expect(document.activeElement).toBe(find('project-domain-review-web')!.querySelector('button'));
    expect(find('domain-outcome')).toBeNull();
  });

  it('says when there is nothing, and retries a failed load', async () => {
    service.projectDomains.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
    service.list.mockResolvedValue([]);
    await open();
    await click('project-domains-error');
    expect(find('project-domains-none')).not.toBeNull();
    expect(find('project-domains-none-available')?.textContent).toContain('no domains to add');
  });
});
