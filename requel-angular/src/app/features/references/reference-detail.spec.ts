import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DomainService } from '../../core/domain.service';
import { ProvenanceService } from '../../core/provenance.service';
import { SourceComparisonDto } from '../../models/provenance';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ReferenceDetailComponent } from './reference-detail';
import { SourceItemsComponent } from './source-items';
import { link, listed, refOf, source } from './testing/sources';

const SPEC = source();
const POLICY = source({ id: 2, externalId: 'fare-policy', title: 'Fare policy 2026', kind: 'policy' });
const NOTES = source({ id: 3, externalId: 'notes/workshop.md', title: 'Workshop notes', kind: 'meeting notes' });
const PAGE = '/projects/Harbor%20Transit/references/doc/fare-reader-pilot';

describe('ReferenceDetailComponent (#640)', () => {
  const service = { getSourceItems: vi.fn(), getProjectSources: vi.fn(), compareSources: vi.fn() };
  const domains = { get: vi.fn() };
  let harness: RouterTestingHarness;

  beforeEach(() => {
    Object.values(service).forEach(f => f.mockReset());
    domains.get.mockReset().mockRejectedValue(new Error('not here'));
    service.getSourceItems.mockResolvedValue({ source: SPEC, links: [
      link({ fragment: '§ 10 Refunds', entityId: 9, entityName: 'Refund a double tap', entityKey: 'GO-9' }),
      link({ editedSinceIngest: true }), link({ fragment: '§ 2.4 Transfers', ingestedAt: null }),
      link({ entityType: 'UseCase', entityId: 7, entityName: 'Tap a fare card', entityKey: 'UC-1', fragment: null, notInLatestSource: true }),
      link({ relation: 'CITES', fragment: '§ 4.1 Offline reader', ingestedAt: '2026-12-18T12:00:00Z' })] });
    service.getProjectSources.mockResolvedValue({ sources: [SPEC, POLICY, NOTES].map(s => listed(s)), authority: [
      { subordinate: refOf(SPEC), superior: refOf(POLICY), note: 'The policy governs caps.' },
      { subordinate: refOf(NOTES), superior: refOf(SPEC), note: null }] });
    service.compareSources.mockResolvedValue(comparison('B', [refOf(SPEC), refOf(POLICY)]));
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'projects/:name/references/:system/:externalId', component: ReferenceDetailComponent }, { path: '**', children: [] }]),
      { provide: ProvenanceService, useValue: service }, { provide: DomainService, useValue: domains }] });
  });

  function comparison(winner: SourceComparisonDto['winner'], chain: SourceComparisonDto['chain'], b = refOf(POLICY)): SourceComparisonDto {
    return { winner, a: refOf(SPEC), b, chain };
  }
  async function settle() {
    await harness.fixture.whenStable();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
  }
  async function open(url = PAGE) {
    harness = await RouterTestingHarness.create(url);
    await settle();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const find = (testid: string) => el().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const all = (testid: string, within: HTMLElement = el()) => [...within.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim();

  it('shows what the source is and counts items, not links, on the tabs', async () => {
    await open();
    expect(service.getSourceItems).toHaveBeenCalledExactlyOnceWith('Harbor Transit', 'doc', 'fare-reader-pilot');
    expect(text(el().querySelector('h1'))).toBe('Fare reader pilot specification');
    expect(text(find('reference-identity'))).toBe('Document · fare-reader-pilot');
    expect(text(find('reference-kind'))).toBe('Specification');
    expect(text(find('reference-note'))).toBe('Reader behavior during the pilot.');
    expect(find('reference-open')).toBeNull();
    expect(all('reference-tabs')[0].querySelectorAll('a').length).toBe(3);
    expect(text(find('reference-tab-derived'))).toBe('Derived from this source 3');
    expect(text(find('reference-tab-cites'))).toBe('Cites this source 1');
    expect(find('reference-tab-derived')!.getAttribute('aria-current')).toBe('page');
    await expectNoAxeViolations(el());
  });

  it('gives an item one row with every fragment, and each link its own date and status', async () => {
    await open();
    const items = all('source-item');
    expect(items.map(i => text(all('source-item-link', i)[0]))).toEqual(['Tap a fare card', 'Honor the daily fare cap', 'Refund a double tap']);
    expect(all('source-item-fragment', items[0]).map(text)).toEqual(['Whole source']);
    expect(all('source-item-absent', items[0]).length).toBe(1);
    expect(all('source-item-fragment', items[1]).map(text)).toEqual(['§ 2.1 Fare rules', '§ 2.4 Transfers']);
    expect(all('source-item-edited', items[1]).length).toBe(1);
    expect(items[1].querySelector('th')!.getAttribute('rowspan')).toBe('2');
    expect([...items[1].querySelectorAll('.imported')].map(text)).toEqual(['Imported Dec 18, 2026', 'Imported —']);
    expect(all('source-item-link', items[1])[0].getAttribute('href')).toBe('/projects/Harbor%20Transit/goals/GO-7Q2K9M');
    expect(all('source-item-link', items[0])[0].getAttribute('href')).toBe('/projects/Harbor%20Transit/use-cases/UC-1');
    expect(text(find('source-items-count'))).toBe('3 items');
  });

  it('shows the citing items without an import date or status', async () => {
    await open(PAGE + '?tab=cites');
    expect(all('source-item').length).toBe(1);
    expect(text(find('source-item-fragment'))).toBe('§ 4.1 Offline reader');
    expect(el().querySelectorAll('thead th').length).toBe(2);
    expect(text(find('source-items'))).not.toContain('2026');
    await expectNoAxeViolations(el());
  });

  it('filters a tab by item type, from the URL', async () => {
    await open(PAGE + '?type=UseCase');
    expect(all('source-item').length).toBe(1);
    expect(text(find('source-items-count'))).toBe('1 of 3 items');
    // A type this tab has none of leaves it unfiltered.
    await harness.navigateByUrl(PAGE + '?type=Actor');
    await settle();
    expect(all('source-item').length).toBe(3);
  });

  it('pages a source with many items', async () => {
    service.getSourceItems.mockResolvedValue({ source: SPEC,
      links: Array.from({ length: 25 }, (_, i) => link({ entityId: i, entityName: `Goal ${i}`, fragment: `§ ${i}` })) });
    await open(PAGE + '?page=2');
    expect(all('source-item').map(i => text(all('source-item-link', i)[0]))).toEqual(['Goal 20', 'Goal 21', 'Goal 22', 'Goal 23', 'Goal 24']);
    expect(text(find('source-items-count'))).toBe('25 items');
  });

  it('names an item that is gone, without a link to it', async () => {
    service.getSourceItems.mockResolvedValue({ source: SPEC, links: [link({ entityType: 'UseCase', entityName: null, entityKey: null })] });
    await open();
    expect(text(find('source-item-name'))).toBe('Deleted use case');
    expect(find('source-item-link')).toBeNull();
  });

  it('says so when nothing is linked to the source', async () => {
    service.getSourceItems.mockResolvedValue({ source: SPEC, links: [] });
    await open();
    expect(text(find('source-items-empty'))).toContain('No project items were derived');
    await harness.navigateByUrl(PAGE + '?tab=cites');
    await settle();
    expect(text(find('source-items-empty'))).toContain('No project items cite');
  });

  it('opens a source at a URL in a new tab, and shows a path as text', async () => {
    service.getSourceItems.mockResolvedValue({ source: source({ locatorType: 'URL', locator: 'https://example.com/spec' }), links: [] });
    await open();
    const a = find('reference-open') as HTMLAnchorElement;
    expect([a.getAttribute('href'), a.target, a.rel]).toEqual(['https://example.com/spec', '_blank', 'noopener noreferrer']);
    expect(a.getAttribute('aria-label')).toBe('Open source: Fare reader pilot specification (opens in a new tab)');
    service.getSourceItems.mockResolvedValue({ source: source({ externalId: 'spec', locatorType: 'PATH', locator: 'docs/spec.pdf' }), links: [] });
    await harness.navigateByUrl('/projects/Harbor%20Transit/references/doc/spec');
    await settle();
    expect(text(find('reference-path'))).toBe('Recorded at docs/spec.pdf');
    expect(find('reference-open')).toBeNull();
  });

  it('reads an external id with a slash in it from the address', async () => {
    await open('/projects/Harbor%20Transit/references/doc/docs~2Fa%20b~25.pdf');
    expect(service.getSourceItems).toHaveBeenCalledWith('Harbor Transit', 'doc', 'docs/a b%.pdf');
  });

  it("a domain's sections read as its answers, with a link to the domain", async () => {
    domains.get.mockResolvedValue({ key: 'web', name: 'Web Application', questions: [{ options: [{ ref: 'self', text: 'Self-hosted', questions: [] }] }] });
    const domain = source({ system: 'requel-domain', externalId: 'web', title: 'Web Application', kind: null });
    service.getSourceItems.mockResolvedValue({ source: domain, links: [link({ fragment: '3/base' }), link({ fragment: '3/self' }), link({ fragment: '2/gone' })] });
    await open('/projects/Harbor%20Transit/references/requel-domain/web');
    expect(all('source-item-fragment').map(text)).toEqual(['2/gone', 'Version 3: base set', 'Version 3: Self-hosted']);
    expect(find('reference-open-domain')!.getAttribute('href')).toBe('/domains/web');
  });

  it('tells a source that is not there from a failed load, which can be tried again', async () => {
    service.getSourceItems.mockRejectedValueOnce(new HttpErrorResponse({ status: 404 }));
    await open();
    expect(text(el().querySelector('h1'))).toBe('Source not found');
    expect(text(find('reference-missing'))).toContain('Harbor Transit has no Document source “fare-reader-pilot”');
    service.getSourceItems.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));
    await harness.navigateByUrl('/projects/Harbor%20Transit/references/doc/other');
    await settle();
    find('reference-load-error')!.querySelector('button')!.click();
    await settle();
    expect(find('reference-tabs')).not.toBeNull();
  });

  it('goes back to the list as it was, or to the whole list', async () => {
    await open();
    expect(find('reference-back')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/references');
    const listUrl = '/projects/Harbor%20Transit/references?type=policy&sort=-name';
    history.replaceState({ listUrl }, '');
    try {
      await harness.navigateByUrl('/');
      await harness.navigateByUrl(PAGE);
      await settle();
      expect(find('reference-back')!.getAttribute('href')).toBe(listUrl);
      const router = TestBed.inject(Router);
      let state: unknown;
      router.events.subscribe(() => { state ??= router.currentNavigation()?.extras.state; });
      find('reference-tab-cites')!.click();
      await settle();
      expect(state).toEqual({ listUrl });
      // So does a filter or a page, which replace the history entry.
      const items = harness.fixture.debugElement.query(By.directive(SourceItemsComponent)).componentInstance as SourceItemsComponent;
      for (const [change, query] of [[() => items.showType('Goal'), 'type=Goal'], [() => items.showPage(2), 'page=2']] as const) {
        state = undefined;
        change();
        await settle();
        expect(router.url).toContain(query);
        expect(state).toEqual({ listUrl });
      }
    } finally {
      history.replaceState(null, '');
    }
  });

  describe('Precedence', () => {
    it('compares with the source this one defers to, and lists what is recorded', async () => {
      await open(PAGE + '?tab=precedence');
      expect(service.compareSources).toHaveBeenCalledExactlyOnceWith('Harbor Transit',
        expect.objectContaining({ system: 'doc', externalId: 'fare-reader-pilot' }), expect.objectContaining(refOf(POLICY)));
      expect(text(find('precedence-result')!.querySelector('.verdict'))).toBe('Follow Fare policy 2026 where the two disagree.');
      expect(text(find('precedence-note'))).toBe('The policy governs caps.');
      expect([...find('precedence-relations')!.querySelectorAll('li')].map(text)).toEqual([
        // Its note is in the result already.
        'This source defers to Fare policy 2026', 'This source takes precedence over Workshop notes']);
      expect(all('precedence-relation-link')[1].getAttribute('href'))
        .toBe('/projects/Harbor%20Transit/references/doc/notes~2Fworkshop.md?tab=precedence');
      await expectNoAxeViolations(el());
    });

    it('compares with the source in the URL, and shows the chain between them with its notes', async () => {
      const far = source({ id: 4, externalId: 'board/minutes', title: 'Board minutes' });
      service.getProjectSources.mockResolvedValue({ sources: [SPEC, POLICY, far].map(s => listed(s)), authority: [
        { subordinate: refOf(SPEC), superior: refOf(POLICY), note: null },
        { subordinate: refOf(POLICY), superior: refOf(far), note: 'The board approves the policy.' }] });
      service.compareSources.mockResolvedValue(comparison('B', [refOf(SPEC), refOf(POLICY), refOf(far)], refOf(far)));
      await open(PAGE + '?tab=precedence&with=doc/board~2Fminutes');
      expect(service.compareSources.mock.lastCall![2]).toMatchObject(refOf(far));
      expect(text(find('precedence-result')!.querySelector('.verdict'))).toBe('Follow Board minutes where the two disagree.');
      expect([...find('precedence-chain')!.querySelectorAll('li')].map(text)).toEqual([
        'Fare reader pilot specification defers to Fare policy 2026.', 'Fare policy 2026 defers to Board minutes. The board approves the policy.']);
    });

    it('knows the source by its own system, however the address has it', async () => {
      await open('/projects/Harbor%20Transit/references/DOC/fare-reader-pilot?tab=precedence');
      expect(find('precedence-relations')!.querySelectorAll('li').length).toBe(2);
      expect(service.compareSources).toHaveBeenCalledExactlyOnceWith('Harbor Transit', expect.objectContaining(refOf(SPEC)), expect.anything());
    });

    it('says to follow this source when it wins, and when nothing is recorded', async () => {
      service.compareSources.mockResolvedValue(comparison('A', [refOf(NOTES), refOf(SPEC)], refOf(NOTES)));
      await open(PAGE + '?tab=precedence&with=doc/notes~2Fworkshop.md');
      expect(text(find('precedence-result'))).toBe('Follow Fare reader pilot specification where the two disagree.');
      expect(text(find('precedence-relations')!.querySelector('li'))).toBe('This source defers to Fare policy 2026 The policy governs caps.');
      service.compareSources.mockResolvedValue(comparison('NONE', []));
      await harness.navigateByUrl(PAGE + '?tab=precedence&with=doc/fare-policy');
      await settle();
      expect(text(find('precedence-none'))).toBe('No precedence is recorded between these sources.');
    });

    it('asks for a source when this one has no precedence, and says when it is the only one', async () => {
      service.getProjectSources.mockResolvedValue({ sources: [listed(SPEC), listed(POLICY)], authority: [] });
      await open(PAGE + '?tab=precedence');
      expect(service.compareSources).not.toHaveBeenCalled();
      expect(text(find('precedence-with'))).toContain('Choose a source');
      expect(find('precedence-relations-empty')).not.toBeNull();
      service.getProjectSources.mockResolvedValue({ sources: [listed(SPEC)], authority: [] });
      await harness.navigateByUrl('/projects/Other/references/doc/fare-reader-pilot?tab=precedence');
      await settle();
      expect(find('precedence-only-source')).not.toBeNull();
    });

    it('can be tried again after either read fails', async () => {
      service.getProjectSources.mockRejectedValueOnce(new Error('offline'));
      service.compareSources.mockRejectedValueOnce(new Error('offline'));
      await open(PAGE + '?tab=precedence');
      find('precedence-load-error')!.querySelector('button')!.click();
      await settle();
      find('precedence-compare-error')!.querySelector('button')!.click();
      await settle();
      expect(find('precedence-result')).not.toBeNull();
    });
  });
});
