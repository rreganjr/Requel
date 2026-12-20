import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrganizationsComponent } from './organizations';
import { UserService } from '../../core/user.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('OrganizationsComponent (#370)', () => {
  async function render(list: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({
      imports: [OrganizationsComponent],
      providers: [provideRouter([]), { provide: UserService, useValue: { listOrganizations: list } }],
    });
    const fixture = TestBed.createComponent(OrganizationsComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('links each organization to its AI definitions', async () => {
    const { el } = await render(vi.fn().mockResolvedValue([{ id: 1, name: 'Acme' }, { id: 2, name: 'Beta' }]));
    expect(el.querySelector('[data-testid="organization-definitions-Acme"]')?.getAttribute('href'))
      .toBe('/organizations/Acme/definitions');
    expect(el.querySelector('[data-testid="organization-Beta"]')).not.toBeNull();
    await expectNoAxeViolations(el);
  });

  it('says when there are none, and when they fail to load', async () => {
    let rendered = await render(vi.fn().mockResolvedValue([]));
    expect(rendered.el.querySelector('[data-testid="organizations-empty"]')).not.toBeNull();
    TestBed.resetTestingModule();
    rendered = await render(vi.fn().mockRejectedValue(new Error('offline')));
    expect(rendered.el.querySelector('[data-testid="organizations-error"]')?.textContent)
      .toContain('Failed to load');
  });
});
