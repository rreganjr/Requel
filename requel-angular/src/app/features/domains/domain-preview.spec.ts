import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DomainDto, DomainEntitiesDto } from '../../models/domain';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { DomainPreviewComponent } from './domain-preview';
import { noEntities, webDomain } from './testing/domains';

@Component({ standalone: true, imports: [DomainPreviewComponent],
  template: `<app-domain-preview [domain]="domain()" note="Answer them in" />` })
class HostComponent { readonly domain = signal<DomainDto>(webDomain()); }

describe('DomainPreviewComponent (#644)', () => {
  async function open(domain: DomainDto = webDomain(), url = '/preview') {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preview', component: HostComponent }])] });
    const harness = await RouterTestingHarness.create();
    const host = await harness.navigateByUrl(url, HostComponent);
    host.domain.set(domain);
    harness.detectChanges();
    const el = harness.routeNativeElement!;
    const find = (testid: string) => el.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    const click = async (target: HTMLElement | null) => { target!.click(); await harness.fixture.whenStable(); harness.detectChanges(); };
    return { el, find, click, host, harness };
  }

  it('shows the starter items by type, with their text, tags and steps', async () => {
    const { el, find, click } = await open();
    expect(el.querySelector('h1')?.textContent).toContain('Web Application');
    expect(find('domain-version')?.textContent).toContain('Version 3');
    expect(find('domain-tab-items')?.textContent).toMatch(/Included at setup\s*3/);
    expect(find('domain-tab-questions')?.textContent).toMatch(/Questions after setup\s*2/);
    expect(find('domain-type-goals')?.getAttribute('aria-pressed')).toBe('true');
    expect(find('domain-type-goals')?.textContent).toMatch(/Goals\s*2/);
    expect(find('domain-type-actors')).toBeNull(); // it has none
    const goals = find('domain-base-goals')!.textContent;
    for (const text of ['Pages load fast', 'Under two seconds.', 'constraint', 'Easy to use']) expect(goals).toContain(text);
    await expectNoAxeViolations(el);

    await click(find('domain-type-scenarios'));
    expect(find('domain-base-goals')).toBeNull();
    expect([...find('domain-base-scenarios')!.querySelectorAll('ol li')].map(li => li.textContent)).toEqual(['Open it', 'Read it']);
  });

  it('shows a question at a time, and what an answer adds and asks when it is opened', async () => {
    const { el, find, click } = await open(webDomain(), '/preview?tab=questions');
    expect(find('domain-pick-10')?.getAttribute('aria-current')).toBe('true');
    expect(find('domain-question-10')?.textContent).toContain('High severity');
    expect(find('domain-option-12-adds')).toBeNull();

    const answer = (id: number) => find(`domain-option-${id}`)!.querySelector('button');
    await click(answer(12));
    expect(answer(12)?.getAttribute('aria-expanded')).toBe('true');
    expect(find('domain-option-12-adds')?.textContent).toMatch(/Live within the plan\s*Goal/);
    expect(find('domain-option-12-adds')?.textContent).toMatch(/Publish a page\s*Use case/);
    expect(find('domain-option-12-adds')?.textContent).toContain('constraint');

    await click(answer(11));
    expect(answer(12)?.getAttribute('aria-expanded')).toBe('false');
    expect(find('domain-question-20')?.textContent).toContain('Follow-up question');
    await click(answer(21)); // the follow-up's own answer, inside the one that raised it
    expect(find('domain-option-21-adds')?.textContent).toMatch(/Server Administrator\s*Actor/);
    await expectNoAxeViolations(el);

    await click(find('domain-pick-30'));
    expect(find('domain-question-10')).toBeNull();
    await click(answer(31));
    expect(find('domain-option-31')?.textContent).toContain('Adds nothing.');
  });

  it('says that a question is answered in writing, and what for (#647)', async () => {
    const written = (id: number, fills: 'STAKEHOLDER_NAME' | null) => ({ id, text: 'Who approves refunds?', severity: 'LOW' as const, options: [], openText: true, fills });
    const { el, find, click } = await open(webDomain({ questions: [written(40, null), written(41, 'STAKEHOLDER_NAME')] }), '/preview?tab=questions');
    expect(find('domain-question-40-open-text')?.textContent?.trim()).toBe('Answered in your own words.');
    await click(find('domain-pick-41'));
    expect(find('domain-question-41-open-text')?.textContent).toContain('can name a stakeholder to add');
    await expectNoAxeViolations(el);
  });

  it('keeps the tab in the URL, and moves between the two with the arrow keys', async () => {
    const { find, harness } = await open();
    find('domain-tab-items')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(find('domain-tab-questions')?.getAttribute('aria-selected')).toBe('true');
    expect(find('domain-questions')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/preview?tab=questions');
  });

  it('says when it has no starter items, and when it asks nothing', async () => {
    const { find, click } = await open(webDomain({ base: noEntities(), questions: [] }));
    expect(find('domain-base-empty')).not.toBeNull();
    await click(find('domain-tab-questions'));
    expect(find('domain-questions-empty')).not.toBeNull();
  });

  it('lists a type a newer server sends under its own name', async () => {
    const base = { ...noEntities(), modelElements: [{ id: 9, type: 'MODEL_ELEMENT', name: 'Shop API', text: null, tags: [], steps: [] }] };
    const { find } = await open(webDomain({ base: base as unknown as DomainEntitiesDto }));
    expect(find('domain-tab-items')?.textContent).toMatch(/1/);
    expect(find('domain-type-modelElements')?.textContent).toContain('Model elements');
    expect(find('domain-base-modelElements')?.textContent).toContain('Shop API');
  });
});
