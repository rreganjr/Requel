import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DomainListComponent } from './domain-list';
import { DomainService } from '../../core/domain.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('DomainListComponent (#514)', () => {
  async function render(list: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({
      imports: [DomainListComponent],
      providers: [provideRouter([]), { provide: DomainService, useValue: { list } }],
    });
    const fixture = TestBed.createComponent(DomainListComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('links each domain to its page, with its key, version and counts', async () => {
    const { el } = await render(vi.fn().mockResolvedValue([
      { key: 'web-application', name: 'Web Application', description: 'For websites.',
        version: 2, entityCount: 12, questionCount: 1 },
    ]));
    const link = el.querySelector('[data-testid="domain-link-web-application"]');
    expect(link?.getAttribute('href')).toBe('/domains/web-application');
    expect(link?.textContent).toContain('Web Application');
    const item = el.querySelector('[data-testid="domain-web-application"]')?.textContent ?? '';
    expect(item).toContain('version 2');
    expect(item).toContain('12');
    expect(item).toContain('1');
    expect(item).toContain('question');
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
});
