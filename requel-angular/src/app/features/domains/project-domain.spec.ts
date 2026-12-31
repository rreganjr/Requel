import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DomainService } from '../../core/domain.service';
import { PermissionService } from '../../core/permission.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { added, applied, noAnswer, summary, versionChanged, webDomain } from './testing/domains';
import { ProjectDomainComponent } from './project-domain';

describe('ProjectDomainComponent (#644)', () => {
  const service = { get: vi.fn(), projectDomains: vi.fn(), list: vi.fn(), add: vi.fn() };
  let canEdit: boolean;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    canEdit = true;
    Object.values(service).forEach(f => f.mockReset());
    service.get.mockResolvedValue(webDomain());
    service.projectDomains.mockResolvedValue([]);
    service.list.mockResolvedValue([summary()]);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'projects/:name/domains/:key', component: ProjectDomainComponent }]),
      { provide: DomainService, useValue: service },
      { provide: PermissionService, useValue: { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: () => canEdit } }] });
  });

  async function settle() {
    await harness.fixture.whenStable();
    harness.detectChanges();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
  }
  async function open(project = 'Harbor') {
    harness = await RouterTestingHarness.create(`/projects/${encodeURIComponent(project)}/domains/web`);
    await settle();
  }
  const find = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const add = async () => { find('project-domain-add')!.querySelector('button')!.click(); await settle(); };

  it('adds the version previewed and shows what it did in place', async () => {
    service.add.mockResolvedValue({ success: true, entity: added() });
    await open();
    expect(find('project-domain-back')?.getAttribute('href')).toBe('/projects/Harbor/domains');
    expect(find('project-domain-add')?.textContent).toContain('Add to Harbor');
    await add();
    expect(service.add).toHaveBeenCalledExactlyOnceWith('Harbor', 'web', 3);
    expect(find('domain-outcome')?.textContent).toContain('Added Web Application version 3.');
    expect(find('domain-outcome-counts')?.textContent).toContain('3 new items, 1 item matched to what the project had, and 2 new questions.');
    expect(find('project-domain-add')).toBeNull();
    expect(find('project-domain-applied')?.textContent).toContain('Version 3 applied');
    await expectNoAxeViolations(harness.routeNativeElement!);
  });

  it('shows the new version to review when it changed meanwhile, and adds nothing until then', async () => {
    service.add.mockResolvedValueOnce(versionChanged).mockResolvedValueOnce({ success: true, entity: added({ version: 4 }) });
    await open();
    service.get.mockResolvedValue(webDomain({ version: 4 }));
    await add();
    expect(find('project-domain-add-error')?.textContent).toContain('Version 4 is shown now. Review it before you add it.');
    expect(find('domain-version')?.textContent).toContain('Version 4');
    expect(find('domain-outcome')).toBeNull();
    await add();
    expect(service.add).toHaveBeenLastCalledWith('Harbor', 'web', 4);
  });

  it('still says nothing was added when the new version cannot be read', async () => {
    service.add.mockResolvedValue(versionChanged);
    await open();
    service.get.mockRejectedValue(new Error('offline'));
    await add();
    expect(find('project-domain-add-error')?.textContent).toContain('nothing was added. Reload to review the new version.');
    expect(find('domain-error')).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector('h1')).not.toBeNull();
  });

  it('leaves an update to Project Domains when the project got the domain meanwhile', async () => {
    service.add.mockResolvedValue(versionChanged);
    await open();
    service.get.mockResolvedValue(webDomain({ version: 4 }));
    service.projectDomains.mockResolvedValue([applied({ loadedVersion: 4 })]);
    await add();
    expect(find('project-domain-applied')?.textContent).toContain('Version 3 applied');
    expect(find('project-domain-add')).toBeNull();
  });

  it('keeps a refusal or a lost answer beside the button, to try again', async () => {
    service.add.mockResolvedValueOnce({ success: false, entity: null, status: 403, error: 'You need Edit on goals.', violations: null })
      .mockResolvedValueOnce(noAnswer);
    await open();
    await add();
    expect(find('project-domain-add-error')?.textContent).toContain('You need Edit on goals.');
    await add();
    expect(find('project-domain-add-error')?.textContent).toContain("won't be added twice");
    expect(find('project-domain-add')).not.toBeNull();
  });

  it.each([
    ['the project has it', () => service.projectDomains.mockResolvedValue([applied()])],
    ['the user cannot edit issues', () => { canEdit = false; }],
    ['an administrator has hidden it', () => service.list.mockResolvedValue([summary({ hidden: true })])],
    ['it is not known whether the project has it', () => service.projectDomains.mockRejectedValue(new Error('offline'))],
  ])('is not offered when %s', async (_, arrange) => {
    arrange();
    await open();
    expect(find('domain-preview')).not.toBeNull();
    expect(find('project-domain-add')).toBeNull();
  });

  it('leaves a long project name off the button', async () => {
    await open('The customer portal of the harbor authority');
    expect(find('project-domain-add')?.textContent).toContain('Add to this project');
  });
});
