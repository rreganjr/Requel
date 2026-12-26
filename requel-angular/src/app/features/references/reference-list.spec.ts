import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ProvenanceService } from '../../core/provenance.service';
import { LIST_URL_STATE } from '../../shared/list-return';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ReferenceListComponent } from './reference-list';
import { listed, source } from './testing/sources';

const POLICY = source({ id: 2, externalId: 'docs/fare-policy.pdf', title: 'Fare policy 2026', kind: 'policy', note: 'District fare rules.' });
const ISSUE = source({ id: 3, system: 'jira', externalId: 'FARE-12', title: null, kind: null, note: null });

describe('ReferenceListComponent (#640)', () => {
  const getProjectSources = vi.fn();
  let harness: RouterTestingHarness;

  beforeEach(() => {
    getProjectSources.mockReset().mockResolvedValue({ authority: [], sources: [
      listed(source(), { derivedCount: 6, citedByCount: 3, derivedItemCount: 4, citingItemCount: 1 }),
      listed(POLICY, { derivedCount: 1, derivedItemCount: 1 }), listed(ISSUE)] });
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'projects/:name/references', component: ReferenceListComponent }, { path: '**', children: [] }]),
      { provide: ProvenanceService, useValue: { getProjectSources } }] });
  });

  async function settle() {
    await harness.fixture.whenStable();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
  }
  async function open(query = '') {
    harness = await RouterTestingHarness.create('/projects/Harbor%20Transit/references' + query);
    await settle();
  }
  const el = () => harness.routeNativeElement as HTMLElement;
  const find = (testid: string) => el().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const rows = () => [...el().querySelectorAll<HTMLElement>('[data-testid="reference-row"]')];
  const names = () => rows().map(r => r.querySelector('.rq-item-link')!.textContent!.trim());

  it('lists every source with its type and its distinct items, one with none included', async () => {
    await open();
    expect(getProjectSources).toHaveBeenCalledExactlyOnceWith('Harbor Transit');
    expect(names()).toEqual(['Fare policy 2026', 'Fare reader pilot specification', 'FARE-12']);
    expect(rows()[0].textContent).toContain('District fare rules.');
    expect(rows()[0].textContent).toContain('Policy');
    // Without a title or a note it goes by what identifies it.
    expect(rows()[2].textContent).toContain('Jira · FARE-12');
    expect(rows()[2].querySelector('a.count')).toBeNull();
    const counts = [...rows()[1].querySelectorAll<HTMLAnchorElement>('a.count')];
    expect(counts.map(a => a.textContent!.trim())).toEqual(['4', '1']);
    expect(counts.map(a => a.getAttribute('aria-label'))).toEqual(['4 items derived from Fare reader pilot specification',
      '1 item cites Fare reader pilot specification']);
    expect(find('references-count')?.textContent).toContain('3 sources');
    await expectNoAxeViolations(el());
  });

  it('tells sources with the same title apart by what identifies them', async () => {
    getProjectSources.mockResolvedValue({ authority: [], sources: [
      listed(source({ id: 1, title: 'Notes', externalId: 'a.md', note: 'From May.' })), listed(source({ id: 2, title: 'Notes', externalId: 'b.md', note: null })),
      listed(source({ id: 3, title: 'Policy', note: 'Rules.' }))] });
    await open();
    expect(rows().map(r => r.querySelector('.dt-item-text')!.textContent!.replace(/\s+/g, ' ').trim()))
      .toEqual(['NotesDocument · a.md. From May.', 'NotesDocument · b.md', 'PolicyRules.']);
  });

  it('links each source and count to its tab, by the system and external id', async () => {
    await open();
    expect(rows()[0].querySelector('.rq-item-link')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/references/doc/docs~2Ffare-policy.pdf');
    expect(rows()[1].querySelector('[data-testid="reference-derived"]')!.getAttribute('href'))
      .toBe('/projects/Harbor%20Transit/references/doc/fare-reader-pilot');
    expect(rows()[1].querySelector('[data-testid="reference-citing"]')!.getAttribute('href'))
      .toBe('/projects/Harbor%20Transit/references/doc/fare-reader-pilot?tab=cites');
    expect(find('references-back')!.getAttribute('href')).toBe('/projects/Harbor%20Transit');
  });

  it('filters by title, external id or system, and by type', async () => {
    await open();
    for (const [q, expected] of [['pilot', ['Fare reader pilot specification']], ['docs/fare', ['Fare policy 2026']], ['jira', ['FARE-12']]] as const) {
      await harness.navigateByUrl(`/projects/Harbor%20Transit/references?q=${encodeURIComponent(q)}`);
      await settle();
      expect(names(), q).toEqual(expected);
    }
    await harness.navigateByUrl('/projects/Harbor%20Transit/references?type=policy');
    await settle();
    expect(names()).toEqual(['Fare policy 2026']);
    expect(find('references-count')?.textContent).toContain('1 of 3 sources');
  });

  it('a count takes the list along, for the way back', async () => {
    await open('?type=specification');
    const router = TestBed.inject(Router);
    let state: unknown;
    router.events.subscribe(() => { state ??= router.currentNavigation()?.extras.state?.[LIST_URL_STATE]; });
    find('reference-citing')!.click();
    await settle();
    expect(router.url).toBe('/projects/Harbor%20Transit/references/doc/fare-reader-pilot?tab=cites');
    expect(state).toBe('/projects/Harbor%20Transit/references?type=specification');
  });

  it('tells no sources, no match and a failed load apart', async () => {
    await open('?q=nothing');
    expect(find('references-no-match')).not.toBeNull();
    getProjectSources.mockResolvedValue({ sources: [], authority: [] });
    await harness.navigateByUrl('/projects/Other/references');
    await settle();
    expect(find('references-empty')?.textContent).toContain('No references yet');
    getProjectSources.mockRejectedValueOnce(new Error('offline'));
    await harness.navigateByUrl('/projects/Third/references');
    await settle();
    expect(find('references-error')).not.toBeNull();
    find('references-error')!.querySelector('button')!.click();
    await settle();
    expect(find('references-empty')).not.toBeNull();
  });

  it('ignores the answer for a project that was left', async () => {
    let answer!: (sources: unknown) => void;
    getProjectSources.mockReturnValueOnce(new Promise(r => { answer = r; }));
    await open();
    getProjectSources.mockResolvedValue({ sources: [listed(ISSUE)], authority: [] });
    await harness.navigateByUrl('/projects/Other/references');
    await settle();
    answer({ sources: [listed(POLICY)], authority: [] });
    await settle();
    expect(names()).toEqual(['FARE-12']);
  });
});
