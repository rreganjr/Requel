import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { DomainViewComponent } from './domain-view';
import { DomainService } from '../../core/domain.service';
import { DomainDto, DomainEntitiesDto } from '../../models/domain';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

const none = (): DomainEntitiesDto =>
  ({ goals: [], actors: [], stories: [], useCases: [], scenarios: [], glossaryTerms: [] });

function domain(): DomainDto {
  return {
    key: 'web-application', name: 'Web Application', description: 'For websites.', version: 2,
    base: { ...none(),
      goals: [{ id: 1, type: 'GOAL', name: 'Pages load fast', text: 'Under two seconds.', tags: [], steps: [] }],
      glossaryTerms: [{ id: 2, type: 'GLOSSARY_TERM', name: 'Visitor', text: null, tags: [], steps: [] }] },
    questions: [{
      id: 10, text: 'Self-hosted, or a site builder?', severity: 'HIGH',
      options: [
        { id: 11, text: 'Self-hosted', adds: none(), questions: [{
          id: 20, text: 'Who patches the server?', severity: 'MEDIUM',
          options: [{ id: 21, text: 'Our team', adds: none(), questions: [] }],
        }] },
        { id: 12, text: 'A site builder', questions: [], adds: { ...none(),
          goals: [{ id: 3, type: 'GOAL', name: 'Live within the plan', text: null,
            tags: ['constraint'], steps: [] }],
          scenarios: [{ id: 4, type: 'SCENARIO', name: 'Publish a page', text: null, tags: [],
            steps: ['Open the page', 'Publish it'] }] } },
      ],
    }],
  };
}

describe('DomainViewComponent (#514)', () => {
  async function render(get: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({
      imports: [DomainViewComponent],
      providers: [provideRouter([]), { provide: DomainService, useValue: { get } },
        { provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ key: 'web-application' }) } } }],
    });
    const fixture = TestBed.createComponent(DomainViewComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the base set and the question tree, with what each option adds', async () => {
    const get = vi.fn().mockResolvedValue(domain());
    const { el } = await render(get);
    expect(get).toHaveBeenCalledWith('web-application');
    expect(el.querySelector('[data-testid="domain-meta"]')?.textContent).toContain('version 2');
    expect(el.querySelector('[data-testid="domain-base-goals"]')?.textContent)
      .toContain('Pages load fast');
    expect(el.querySelector('[data-testid="domain-base-glossaryTerms"]')?.textContent)
      .toContain('Visitor');

    const top = el.querySelector('[data-testid="domain-question-10"]');
    expect(top?.textContent).toContain('Self-hosted, or a site builder?');
    expect(top?.textContent).toContain('HIGH');
    expect(el.querySelector('[data-testid="domain-option-11"] [data-testid="domain-question-20"]')
      ?.textContent).toContain('Who patches the server?');
    expect(el.querySelector('[data-testid="domain-option-21"]')?.textContent).toContain('adds nothing');
    const adds = el.querySelector('[data-testid="domain-option-12-adds-goals"]')?.textContent ?? '';
    expect(adds).toContain('Live within the plan');
    expect(adds).toContain('constraint');
    expect(el.querySelector('[data-testid="domain-option-12-adds-entity-4"]')?.textContent)
      .toContain('Publish it');
    await expectNoAxeViolations(el);
  });

  it('says when the domain has no base set and asks nothing', async () => {
    const { el } = await render(vi.fn().mockResolvedValue({ ...domain(), base: none(), questions: [] }));
    expect(el.querySelector('[data-testid="domain-base-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="domain-questions-empty"]')).not.toBeNull();
  });

  it('says when no domain has the key, without a retry', async () => {
    const { el } = await render(vi.fn().mockRejectedValue(
      new HttpErrorResponse({ status: 404, statusText: 'Not Found' })));
    const error = el.querySelector('[data-testid="domain-error"]');
    expect(error?.textContent).toContain('No domain has the key "web-application"');
    expect(error?.querySelector('button')).toBeNull();
  });

  it('offers a retry when the load fails otherwise', async () => {
    const get = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(domain());
    const { el, fixture } = await render(get);
    const retry = el.querySelector('[data-testid="domain-error"] button') as HTMLButtonElement;
    expect(retry).not.toBeNull();
    retry.click();
    await flush();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="domain-question-10"]')).not.toBeNull();
  });
});
