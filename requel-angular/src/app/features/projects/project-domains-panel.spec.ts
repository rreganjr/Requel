import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { ProjectDomainsPanelComponent } from './project-domains-panel';
import { DomainService } from '../../core/domain.service';
import { ProjectDomainDto, DomainSummaryDto } from '../../models/domain';

const flush = () => new Promise(r => setTimeout(r, 0));

function applied(over: Partial<ProjectDomainDto> = {}): ProjectDomainDto {
  return { key: 'web-app', name: 'Web application', version: 1, loadedVersion: 1, hidden: false,
    appliedAt: null, appliedBy: 'admin', ...over };
}

function loaded(over: Partial<DomainSummaryDto> = {}): DomainSummaryDto {
  return { key: 'web-app', name: 'Web application', description: null, version: 1, entityCount: 9,
    questionCount: 3, hidden: false, ...over };
}

describe('ProjectDomainsPanelComponent (#516)', () => {
  let service: { projectDomains: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn>;
    add: ReturnType<typeof vi.fn> };

  async function render(canEdit: boolean) {
    TestBed.configureTestingModule({
      imports: [ProjectDomainsPanelComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: DomainService, useValue: service }],
    });
    const fixture = TestBed.createComponent(ProjectDomainsPanelComponent);
    fixture.componentRef.setInput('projectName', 'Shop');
    fixture.componentRef.setInput('canEdit', canEdit);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    service = {
      projectDomains: vi.fn().mockResolvedValue([]),
      list: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue({ success: true, entity: { key: 'mobile', name: 'Mobile app',
        version: 2, previousVersion: null, outcome: 'ADDED', created: 4, linked: 1, questionsRaised: 2 } }),
    };
  });

  it('lists the project\'s domains: up to date, update available, and not loaded here', async () => {
    service.projectDomains.mockResolvedValue([
      applied(),
      applied({ key: 'mobile', name: 'Mobile app', version: 1, loadedVersion: 3 }),
      applied({ key: 'elsewhere', name: 'From elsewhere', version: 4, loadedVersion: null }),
    ]);
    const { el } = await render(true);
    expect(service.projectDomains).toHaveBeenCalledWith('Shop');
    expect(el.querySelector('[data-testid="workspace-domain-web-app"]')?.textContent).toContain('version 1');
    expect(el.querySelector('[data-testid="workspace-domain-update-web-app"]')).toBeNull();
    expect(el.querySelector('[data-testid="workspace-domain-update-mobile"]')?.textContent).toContain('version 3');
    expect(el.querySelector('[data-testid="workspace-domain-apply-update-mobile"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="workspace-domain-missing-elsewhere"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="workspace-domain-elsewhere"] a')).toBeNull();
  });

  it('says when the project has none', async () => {
    const { el } = await render(false);
    expect(el.querySelector('[data-testid="workspace-domains-empty"]')).not.toBeNull();
  });

  it('offers only loaded, shown domains the project hasn\'t, and only to an editor', async () => {
    service.projectDomains.mockResolvedValue([applied()]);
    service.list.mockResolvedValue([loaded(), loaded({ key: 'mobile', name: 'Mobile app' }),
      loaded({ key: 'old', name: 'Old', hidden: true })]);
    let rendered = await render(true);
    expect(rendered.fixture.componentInstance.addable().map(d => d.key)).toEqual(['mobile']);
    expect(rendered.el.querySelector('[data-testid="workspace-domain-add"]')).not.toBeNull();
    TestBed.resetTestingModule();
    rendered = await render(false);
    expect(rendered.el.querySelector('[data-testid="workspace-domain-add"]')).toBeNull();
  });

  it('adds the chosen domain, says what it did, reloads and tells the overview', async () => {
    service.list.mockResolvedValue([loaded({ key: 'mobile', name: 'Mobile app' })]);
    const { fixture, el } = await render(true);
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    await fixture.componentInstance.add('mobile');
    fixture.detectChanges();
    expect(service.add).toHaveBeenCalledWith('Shop', 'mobile');
    expect(el.querySelector('[data-testid="workspace-domain-message"]')?.textContent)
      .toContain('2 questions to answer');
    expect(service.projectDomains).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenCalled();
  });

  it('shows why a domain could not be added', async () => {
    service.add.mockResolvedValue({ success: false, entity: null, error: 'Requires stakeholder permission: Goal[Edit]' });
    const { fixture, el } = await render(true);
    await fixture.componentInstance.add('mobile');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="workspace-domain-error"]')?.textContent).toContain('Goal[Edit]');
  });
});
