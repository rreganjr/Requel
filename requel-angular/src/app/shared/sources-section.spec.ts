import { TestBed } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { ProvenanceService } from '../core/provenance.service';
import { EntitySourceLinkDto } from '../models/provenance';
import { SourcesSectionComponent } from './sources-section';
import { DomainService } from '../core/domain.service';
import { provideRouter } from '@angular/router';

const LINKS: EntitySourceLinkDto[] = [
  { id: 1, relation: 'DERIVED_FROM', entityType: 'Goal', entityId: 3, entityName: 'Rooms end',
    fragment: 'AC-4', ingestedAt: '2026-09-29T12:00:00Z', notInLatestSource: false,
    editedSinceIngest: false,
    source: { id: 10, system: 'jira', externalId: 'PROJ-1234', locatorType: 'URL',
      locator: 'https://tracker.example.com/browse/PROJ-1234', title: null, contentHash: 'v2',
      lastIngestedAt: null, kind: null, note: null } },
  { id: 2, relation: 'DERIVED_FROM', entityType: 'Goal', entityId: 3, entityName: 'Rooms end',
    fragment: 'p.12', ingestedAt: null, notInLatestSource: true, editedSinceIngest: true,
    source: { id: 11, system: 'doc', externalId: 'guide', locatorType: 'PATH',
      locator: 'docs/Operator-Guide.pdf', title: null, contentHash: null,
      lastIngestedAt: null, kind: null, note: null } },
];
const CITATION: EntitySourceLinkDto = {
  id: 3, relation: 'CITES', entityType: 'Goal', entityId: 3, entityName: 'Rooms end',
  fragment: '§4', ingestedAt: '2026-09-29T12:00:00Z', notInLatestSource: true,
  editedSinceIngest: false,
  source: { id: 12, system: 'doc', externalId: 'RUNBOOK.md', locatorType: null, locator: null,
    title: 'Runbook', contentHash: 'v3', lastIngestedAt: null, kind: 'runbook', note: null } };
const flush = () => new Promise(r => setTimeout(r, 0));

describe('SourcesSectionComponent (#272)', () => {
  let getDomain: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getDomain = vi.fn().mockResolvedValue({ key: 'web-application', name: 'Web Application', description: null,
      version: 3, base: null, questions: [{ id: 1, text: 'Payments?', severity: 'HIGH', options: [
        { id: 2, text: 'Yes, through a hosted checkout', ref: 'o-pay-hosted', adds: null, questions: [] }] }] });
  });

  async function render(result: Promise<EntitySourceLinkDto[]>) {
    const getEntitySources = vi.fn().mockReturnValue(result);
    TestBed.configureTestingModule({
      imports: [SourcesSectionComponent],
      providers: [provideRouter([]), { provide: ProvenanceService, useValue: { getEntitySources } },
        { provide: DomainService, useValue: { get: getDomain } }],
    });
    const fixture = TestBed.createComponent(SourcesSectionComponent);
    const comp = fixture.componentInstance;
    comp.projectName = 'Proj A';
    comp.entityType = 'Goal';
    comp.entityId = 3;
    comp.ngOnChanges({ entityId: new SimpleChange(null, 3, true) });
    await flush();
    fixture.detectChanges();
    return { fixture, comp, getEntitySources, el: fixture.nativeElement as HTMLElement };
  }

  it('asks for the entity\'s sources', async () => {
    const { getEntitySources } = await render(Promise.resolve(LINKS));
    expect(getEntitySources).toHaveBeenCalledWith('Proj A', 'Goal', 3);
  });

  it('is hidden when the entity has no sources', async () => {
    const { el } = await render(Promise.resolve([]));
    expect(el.querySelector('[data-testid="sources-section"]')).toBeNull();
  });

  it('renders one row per link with its fragment', async () => {
    const { el } = await render(Promise.resolve(LINKS));
    expect(el.querySelectorAll('[data-testid="source-row"]').length).toBe(2);
    const fragments = Array.from(el.querySelectorAll('[data-testid="source-fragment"]'))
      .map(e => e.textContent?.trim());
    expect(fragments).toEqual(['AC-4', 'p.12']);
  });

  it('opens a URL in a new tab and never links a path', async () => {
    const { el } = await render(Promise.resolve(LINKS));
    const links = el.querySelectorAll('a[data-testid="source-link"]');
    expect(links.length).toBe(1);
    const a = links[0] as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://tracker.example.com/browse/PROJ-1234');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(el.querySelector('[data-testid="source-path"]')?.textContent)
      .toContain('docs/Operator-Guide.pdf');
    expect(el.querySelector('[data-testid="source-id"]')?.textContent?.trim()).toBe('guide');
  });

  it('flags a fragment missing from the latest source', async () => {
    const { el } = await render(Promise.resolve(LINKS));
    expect(el.querySelectorAll('[data-testid="source-stale"]').length).toBe(1);
  });

  it('says so when the sources cannot be loaded', async () => {
    const { el } = await render(Promise.reject(new Error('boom')));
    expect(el.querySelector('[data-testid="sources-section"]')).toBeNull();
    expect(el.querySelector('[data-testid="sources-error"]')?.textContent)
      .toContain('could not be loaded');
  });

  it('labels each row as derived from or citing its source (#273)', async () => {
    const { el } = await render(Promise.resolve([...LINKS, CITATION]));
    const labels = Array.from(el.querySelectorAll('[data-testid="source-relation"]'))
      .map(e => e.textContent?.trim());
    expect(labels).toEqual(['Derived from', 'Derived from', 'Cites']);
    expect(el.querySelector('[data-testid="source-kind"]')?.textContent).toContain('runbook');
  });

  it('gives a citation no ingest date or staleness flag (#273)', async () => {
    const { el } = await render(Promise.resolve([CITATION]));
    expect(el.querySelector('[data-testid="source-stale"]')).toBeNull();
    expect(el.querySelector('.source-date')).toBeNull();
  });

  function domainLink(fragment: string, key = 'web-application'): EntitySourceLinkDto {
    return { id: 9, relation: 'DERIVED_FROM', entityType: 'Goal', entityId: 3, entityName: 'Rooms end',
      fragment, ingestedAt: null, notInLatestSource: false, editedSinceIngest: false,
      source: { id: 19, system: 'requel-domain', externalId: key, locatorType: null, locator: null,
        title: null, contentHash: null, lastIngestedAt: null, kind: null, note: null } };
  }

  it('#609: shows a domain source as the domain, its version and the answer, linked', async () => {
    const { el, fixture } = await render(Promise.resolve([domainLink('2/o-pay-hosted')]));
    await flush();
    fixture.detectChanges();
    const d = el.querySelector('[data-testid="source-domain"]')!;
    expect(d.textContent!.replace(/\s+/g, ' ').trim()).toBe('Web Application, version 2: Yes, through a hosted checkout');
    expect(d.querySelector('a')!.getAttribute('href')).toBe('/domains/web-application');
    expect(d.getAttribute('title')).toContain('2/o-pay-hosted');
    expect(el.querySelector('[data-testid="source-fragment"]')).toBeNull();
  });

  it('#609: shows the base set as such', async () => {
    const { el, fixture } = await render(Promise.resolve([domainLink('2/base')]));
    await flush();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="source-domain"]')!.textContent).toContain('version 2: base set');
  });

  it('#609: falls back to the raw key and fragment when the domain is not loaded', async () => {
    getDomain.mockRejectedValue(new Error('404'));
    const { el, fixture } = await render(Promise.resolve([domainLink('2/o-pay-hosted', 'gone')]));
    await flush();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="source-domain"]')).toBeNull();
    expect(el.querySelector('[data-testid="source-fragment"]')!.textContent).toContain('2/o-pay-hosted');
  });
});
