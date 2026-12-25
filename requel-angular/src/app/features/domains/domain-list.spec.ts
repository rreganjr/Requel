import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DomainListComponent } from './domain-list';
import { DomainService } from '../../core/domain.service';
import { AuthService } from '../../core/auth.service';
import { signal } from '@angular/core';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DomainListComponent (#514)', () => {
  async function render(list: ReturnType<typeof vi.fn>, roles: string[] = [],
                        setHidden = vi.fn().mockResolvedValue({ success: true })) {
    TestBed.configureTestingModule({
      imports: [DomainListComponent],
      providers: [provideRouter([]), { provide: DomainService, useValue: { list, setHidden } },
        { provide: AuthService, useValue: { user: signal({ username: 'u', roles }) } }],
    });
    const fixture = TestBed.createComponent(DomainListComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('links each domain to its preview, with its version and what it brings at first', async () => {
    const { el } = await render(vi.fn().mockResolvedValue([
      { key: 'web-application', name: 'Web Application', description: 'For websites.',
        version: 2, entityCount: 12, questionCount: 4, starterItemCount: 5, initialQuestionCount: 1 },
    ]));
    const link = el.querySelector('[data-testid="domain-link-web-application"]');
    expect(link?.getAttribute('href')).toBe('/domains/web-application');
    expect(link?.getAttribute('aria-label')).toBe('Preview domain: Web Application');
    const item = el.querySelector('[data-testid="domain-web-application"]')?.textContent ?? '';
    expect(item).toContain('Version 2');
    expect(item).toMatch(/5\s*starter items/);
    expect(item).toMatch(/1\s*initial question(?!s)/);
    expect(item).toContain('For websites.');
    await expectNoAxeViolations(el);
  });

  it('says when there are none, and when they fail to load', async () => {
    let rendered = await render(vi.fn().mockResolvedValue([]));
    expect(rendered.el.querySelector('[data-testid="domains-empty"]')).not.toBeNull();
    TestBed.resetTestingModule();
    rendered = await render(vi.fn().mockRejectedValue(new Error('offline')));
    expect(rendered.el.querySelector('[data-testid="domains-error"]')?.textContent)
      .toContain('Failed to load');
  });

  it('#516: a system administrator sees hidden domains marked, and hides or shows one', async () => {
    const setHidden = vi.fn().mockResolvedValue({ success: true });
    const { fixture, el } = await render(vi.fn().mockResolvedValue([
      { key: 'web-app', name: 'Web app', description: null, version: 1, entityCount: 1,
        questionCount: 1, hidden: false },
      { key: 'old', name: 'Old', description: null, version: 1, entityCount: 1, questionCount: 0,
        hidden: true },
    ]), ['SystemAdminUserRole'], setHidden);
    expect(el.querySelector('[data-testid="domain-hidden-old"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="domain-hidden-web-app"]')).toBeNull();
    const hide = el.querySelector('[data-testid="domain-toggle-web-app"] button') as HTMLButtonElement;
    expect(hide.textContent).toContain('Hide');
    hide.click();
    await flush();
    fixture.detectChanges();
    expect(setHidden).toHaveBeenCalledWith('web-app', true);
    expect(el.querySelector('[data-testid="domain-hidden-web-app"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="domain-toggle-web-app"] button')?.textContent).toContain('Show');
  });

  it('#644: filters by name, key and description, keeping the text in the URL', async () => {
    const { fixture, el } = await render(vi.fn().mockResolvedValue([
      { key: 'web', name: 'Web Application', description: 'For websites.', version: 1, hidden: false },
      { key: 'shop', name: 'Store', description: null, version: 1, hidden: false },
    ]));
    const filter = async (text: string) => {
      const box = el.querySelector('input')!;
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await flush();
      await fixture.whenStable();
      fixture.detectChanges();
      return [...el.querySelectorAll('.card')].map(card => card.getAttribute('data-testid'));
    };
    expect(await filter('WEBSITES')).toEqual(['domain-web']);
    expect(TestBed.inject(Router).url).toBe('/?q=WEBSITES');
    expect(await filter('shop')).toEqual(['domain-shop']);
    expect(el.querySelector('[data-testid="domain-link-shop"]')?.getAttribute('href')).toBe('/domains/shop?q=shop');
    expect(await filter('bank')).toEqual([]);
    expect(el.querySelector('[data-testid="domains-no-match"]')?.textContent).toContain('No domains match “bank”');
    await expectNoAxeViolations(el);
    (el.querySelector('[data-testid="domains-clear-filter"] button') as HTMLButtonElement).click();
    await flush();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('.card')).toHaveLength(2);
  });

  it('#516: anyone else gets no hide toggle', async () => {
    const { el } = await render(vi.fn().mockResolvedValue([
      { key: 'web-app', name: 'Web app', description: null, version: 1, entityCount: 1,
        questionCount: 1, hidden: false },
    ]), ['ProjectUserRole']);
    expect(el.querySelector('[data-testid="domain-toggle-web-app"]')).toBeNull();
  });
});
