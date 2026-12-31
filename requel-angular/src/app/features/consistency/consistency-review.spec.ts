/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { CorpusService } from '../../core/corpus.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectService } from '../../core/project.service';
import { CorpusIssueDto, CorpusRunDto, CorpusScopeDto } from '../../models/corpus';
import { EntityReferenceDto } from '../../models/entity-reference';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { projectRoutes } from '../projects/projects.routes';
import { ConsistencyReviewComponent } from './consistency-review';
import { ReviewResultsComponent, findingLabel } from './review-results';
import { REVIEWED_STATE } from './review-return';

const PAGE = '/projects/Harbor%20Transit/consistency-review';

const goal = (id: number, name: string): EntityReferenceDto => ({ entityType: 'Goal', id, name, entityKey: `GO-00000${id}` });
const STEP: EntityReferenceDto = { entityType: 'Step', id: 1, name: 'Tap the card', entityKey: 'SP-000001' };

function projectScope(): CorpusScopeDto {
  return { set: 'PROJECT', root: { entityType: 'Project', id: 7, name: 'Harbor Transit' }, total: 9,
    groups: [{ entityType: 'Goal', items: [1, 2, 3, 4, 5, 6, 7, 8].map(n => goal(n, `Goal ${n}`)) },
      { entityType: 'Step', items: [STEP] }] };
}
function goalScope(): CorpusScopeDto {
  return { set: 'GOAL', root: goal(1, 'Keep fares accessible'), total: 3,
    groups: [{ entityType: 'Goal', items: [goal(1, 'Keep fares accessible'), goal(2, 'Honor the cap')] },
      { entityType: 'Step', items: [STEP] }] };
}
function run(over: Partial<CorpusRunDto> = {}): CorpusRunDto {
  return { runId: 'r1', set: 'PROJECT', root: { entityType: 'Project', id: 7, name: 'Harbor Transit' }, mode: 'CANDIDATES', status: 'SUCCEEDED',
    createdAt: '2026-12-25T19:00:00Z', completedAt: '2026-12-25T19:00:05Z', summary: '9 items; 1 possible conflict, 0 possible overlaps',
    reason: null, partial: false, tooLarge: false, issuesFound: 0, openIssues: 0, issues: [], ...over };
}
function issue(over: Partial<CorpusIssueDto> = {}): CorpusIssueDto {
  return { id: 40, findingType: 'POSSIBLE_CONFLICT', severity: 'LOW', text: 'Possible conflict: 14 days / 21 days.', mustBeResolved: false,
    resolved: false, stale: false, items: [goal(1, 'Goal 1'), goal(2, 'Goal 2')], ...over };
}

@Component({ template: '' })
class ElsewhereComponent {}

describe('Consistency review (#639)', () => {
  let service: Record<'scope' | 'request' | 'run' | 'latest' | 'aiAvailability', ReturnType<typeof vi.fn>>;
  let getProject: ReturnType<typeof vi.fn>;
  let loadForProject: ReturnType<typeof vi.fn>;
  let may: Set<string>;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    harness = undefined!;
    may = new Set(['Annotation']);
    service = {
      scope: vi.fn().mockImplementation(async set => set.root ? goalScope() : projectScope()),
      request: vi.fn().mockResolvedValue('r9'),
      run: vi.fn().mockImplementation(async (_: number, id: string) => run({ runId: id })),
      latest: vi.fn().mockResolvedValue(null),
      aiAvailability: vi.fn().mockResolvedValue({ available: true, reason: null }),
    };
    loadForProject = vi.fn().mockResolvedValue(undefined);
    getProject = vi.fn().mockResolvedValue({ id: 7, name: 'Harbor Transit' });
    TestBed.configureTestingModule({ providers: [
      provideRouter([...projectRoutes, { path: 'elsewhere', component: ElsewhereComponent }]),
      { provide: CorpusService, useValue: service },
      { provide: ProjectService, useValue: { getProject } },
      { provide: PermissionService, useValue: { loadForProject, canEdit: (t: string) => may.has(t) } },
    ] });
  });
  afterEach(() => vi.useRealTimers());

  async function shown() {
    for (let i = 0; i < 4; i++) {
      await new Promise(resolve => setTimeout(resolve));
      harness.detectChanges();
    }
  }
  async function open(query = '') {
    if (!harness) {
      harness = await RouterTestingHarness.create();
      document.body.appendChild(harness.fixture.nativeElement); // so that something can have the focus
    }
    await harness.navigateByUrl(PAGE + query, ConsistencyReviewComponent);
    await shown();
  }
  const at = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const all = (testid: string) => [...harness.routeNativeElement!.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];
  const textOf = (testid: string) => at(testid)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const button = (testid: string) => at(testid)!.querySelector('button') ?? at(testid)!;
  async function click(testid: string) {
    button(testid).click();
    await shown();
  }
  const url = () => decodeURIComponent(TestBed.inject(Router).url);

  describe('set up', () => {
    it('starts with the whole project, what is in it, and scanning the wording', async () => {
      await open();
      expect(service.scope).toHaveBeenCalledWith({ projectId: 7, set: 'PROJECT', root: null });
      expect(service.aiAvailability).toHaveBeenCalledWith(7, 'PROJECT');
      expect(at('review-setup')!.querySelector('h2')!.textContent).toBe('Whole project');
      expect(textOf('review-item-count')).toBe('9 items');
      expect((at('review-method-scan') as HTMLInputElement).checked).toBe(true);
      expect(textOf('review-start')).toBe('Scan wording');
      expect(textOf('review-note')).toContain('advisory');
      expect(at('review-ai-notice')).toBeNull();
      expect(textOf('review-back')).toBe('Project overview');
      expect(at('review-back')!.getAttribute('href')).toBe('/projects/Harbor%20Transit');
      await expectNoAxeViolations(harness.routeNativeElement!);
    });

    it('says what an AI review sends, and links to data handling, before it runs', async () => {
      await open();
      at('review-method-ai')!.click();
      await shown();
      expect(url()).toContain('method=ai');
      expect(textOf('review-ai-notice')).toContain('to the configured AI provider');
      expect(at('review-data-handling')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/assistants?tab=data-handling');
      expect(textOf('review-note')).toContain('to resolve');
      await click('review-start');
      expect(service.request).toHaveBeenCalledWith(expect.objectContaining({ set: 'PROJECT' }), 'ANALYSIS');
      expect(url()).toMatch(/tab=results/);
      expect(url()).toMatch(/method=ai/);
      expect(url()).toMatch(/run=r9/);
      expect(document.activeElement).toBe(at('review-tab-results'));
    });

    it('says why an AI review cannot run, and scans the wording instead', async () => {
      service.aiAvailability.mockResolvedValue({ available: false, reason: 'AI review is off on this server.' });
      await open('?method=ai');
      const ai = at('review-method-ai') as HTMLInputElement;
      expect(ai.disabled).toBe(true);
      expect(document.getElementById(ai.getAttribute('aria-describedby')!)!.textContent).toBe('AI review is off on this server.');
      expect((at('review-method-scan') as HTMLInputElement).checked).toBe(true);
      expect(textOf('review-start')).toBe('Scan wording');
    });

    it('offers no AI until the server has said, nor when it cannot be asked', async () => {
      service.aiAvailability.mockReturnValue(new Promise(() => undefined));
      await open();
      expect((at('review-method-ai') as HTMLInputElement).disabled).toBe(true);
      service.aiAvailability.mockRejectedValue(new Error('down'));
      await open('?root=GO-000001');
      expect((at('review-method-ai') as HTMLInputElement).disabled).toBe(true);
      expect(harness.routeNativeElement!.textContent).toContain("Couldn't check whether AI is available");
    });

    it('lets someone without the permission look, but not run', async () => {
      may.clear();
      await open();
      expect(at('review-view-scope')).not.toBeNull();
      expect(at('review-start')).toBeNull();
      expect(textOf('review-note')).toContain('takes permission');
      service.latest.mockResolvedValue(run());
      await open('?tab=results');
      expect(at('review-run')).not.toBeNull();
      expect(at('review-again')).toBeNull();
    });

    it('says so when it cannot tell whether someone may run one', async () => {
      loadForProject.mockRejectedValue(new Error('down'));
      await open();
      expect(at('review-start')).toBeNull();
      expect(textOf('review-note')).toContain("Couldn't check whether you can run a review");
    });

    it('does not come back to the page when it was left before the server answered', async () => {
      let queued!: (id: string) => void;
      service.request.mockReturnValue(new Promise(resolve => { queued = resolve; }));
      await open('?root=GO-000001');
      button('review-start').click();
      await harness.navigateByUrl('/elsewhere');
      queued('r9');
      await shown();
      expect(url()).toBe('/elsewhere');
    });

    it('says when the server is too busy to take one', async () => {
      service.request.mockResolvedValue(null);
      service.latest.mockResolvedValue(run());
      await open('?tab=results');
      await click('review-again');
      expect(textOf('review-start-error')).toContain('the server is busy');
      expect(url()).not.toContain('run=');
    });

    it('has nothing to compare in a project with one item', async () => {
      service.scope.mockResolvedValue({ ...projectScope(), total: 1, groups: [] });
      await open();
      expect(textOf('review-item-count')).toBe('1 item');
      expect((button('review-start') as HTMLButtonElement).disabled).toBe(true);
      expect(textOf('review-note')).toBe('There is nothing to compare yet.');
    });

    it('sends one request however often it is asked, and says why one was refused', async () => {
      let refuse!: (e: unknown) => void;
      service.request.mockReturnValue(new Promise((_, reject) => { refuse = reject; }));
      await open();
      const page = harness.routeDebugElement!.componentInstance as ConsistencyReviewComponent;
      void page.start('CANDIDATES');
      void page.start('CANDIDATES');
      expect(service.request).toHaveBeenCalledTimes(1);
      refuse(new HttpErrorResponse({ status: 409, error: { message: 'AI review is off on this server.' } }));
      await shown();
      expect(textOf('review-start-error')).toContain('AI review is off on this server.');
      expect(url()).not.toContain('run=');
      at('review-tab-results')!.click();
      await shown();
      expect(at('review-start-error')).toBeNull();
    });
  });

  describe('of one goal or use case', () => {
    it('shows what hangs from it on the page, and goes back to where it was opened', async () => {
      const from = '/projects/Harbor Transit/goals/GO-000001?tab=related';
      await open(`?root=GO-000001&from=${encodeURIComponent(encodeURI(from))}`);
      expect(service.scope).toHaveBeenCalledWith({ projectId: 7, set: 'GOAL', root: 'GO-000001' });
      expect(at('review-setup')!.querySelector('h2')!.textContent).toBe('Keep fares accessible');
      expect(at('review-view-scope')).toBeNull();
      expect(at('scope-search')).toBeNull();
      expect(at('scope-Goal-toggle')!.getAttribute('aria-expanded')).toBe('true');
      expect(textOf('review-back')).toBe('Keep fares accessible');
      expect(decodeURIComponent(at('review-back')!.getAttribute('href')!)).toBe(from);
    });

    it('can be searched when a lot hangs from it', async () => {
      service.scope.mockResolvedValue({ ...goalScope(), total: 21 });
      await open('?root=GO-000001');
      expect(at('scope-search')).not.toBeNull();
    });

    it('goes back to the item when it is not told where it came from', async () => {
      await open('?root=GO-000001&from=https://evil.example/projects/Harbor%20Transit');
      expect(at('review-back')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/goals/GO-000001');
      await open('?root=UC-000001');
      expect(service.scope).toHaveBeenLastCalledWith({ projectId: 7, set: 'USE_CASE', root: 'UC-000001' });
    });

    it.each([['GO-00000X', 'Goal not found'], ['ST-000001', 'Item not found'], ['12', 'Item not found']])(
      'says when there is none at the address: %s', async (root, title) => {
        service.scope.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
        await open('?root=' + root);
        expect(at('review-root-missing')!.querySelector('h2')!.textContent).toBe(title);
        expect(at('review-setup')).toBeNull();
        expect(at('review-whole-project')!.getAttribute('href')).toBe(PAGE);
      });

    it('says so when it was deleted while the page was open', async () => {
      await open('?root=GO-000001');
      service.request.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
      await click('review-start');
      expect(at('review-root-missing')).not.toBeNull();
    });

    it('drops the answer for the one before when another is opened', async () => {
      let late!: (s: CorpusScopeDto) => void;
      service.scope.mockReturnValueOnce(new Promise(resolve => { late = resolve; }));
      await open('?root=GO-000001');
      expect(at('review-loading')).not.toBeNull();
      await open();
      late(goalScope());
      await shown();
      expect(at('review-setup')!.querySelector('h2')!.textContent).toBe('Whole project');
    });
  });

  it('can be tried again when what it covers cannot be read', async () => {
    getProject.mockRejectedValueOnce(new Error('down'));
    await open();
    expect(at('review-load-error')).not.toBeNull();
    at('review-load-error')!.querySelector('button')!.click();
    await shown();
    expect(at('review-setup')).not.toBeNull();
  });

  describe('results', () => {
    it('are the latest of the method, and tell a review that never ran from a clean one', async () => {
      await open('?tab=results');
      expect(service.latest).toHaveBeenCalledWith(expect.objectContaining({ set: 'PROJECT' }), 'CANDIDATES');
      expect(at('review-none')).not.toBeNull();
      expect(at('review-clean')).toBeNull();

      service.latest.mockResolvedValue(run({ mode: 'ANALYSIS' }));
      await open('?tab=results&method=ai');
      expect(service.latest).toHaveBeenLastCalledWith(expect.anything(), 'ANALYSIS');
      expect(textOf('review-status')).toBe('Completed');
      expect(at('review-clean')).not.toBeNull();
      expect(at('review-none')).toBeNull();
      await expectNoAxeViolations(harness.routeNativeElement!);
    });

    it('list an issue once, as it is now, with every item it involves', async () => {
      service.latest.mockResolvedValue(run({ issuesFound: 4, openIssues: 2, issues: [
        issue({ stale: true }),
        issue({ id: 41, findingType: 'CONTRADICTORY_REQUIREMENTS', items: [goal(1, 'Goal 1'), { ...STEP, name: null, entityKey: null }] }),
        issue({ id: 42, findingType: 'OTHER', resolved: true, stale: true })] }));
      await open('?tab=results');
      expect(textOf('review-open-count')).toBe('2 open issues, 1 resolved');
      expect(all('review-issue')).toHaveLength(3);
      expect(all('review-issue-type').map(e => e.textContent!.trim())).toEqual(['Possible conflict', 'Contradictory requirements', 'Other']);
      expect(all('review-issue-stale')).toHaveLength(1);
      expect(all('review-issue-resolved')).toHaveLength(1);
      expect(all('review-item').map(a => a.getAttribute('href')).slice(0, 2))
        .toEqual(['/projects/Harbor%20Transit/goals/GO-000001', '/projects/Harbor%20Transit/goals/GO-000002']);
      expect(textOf('review-item-gone')).toBe('Deleted step');
      // an open one in Open issues; a resolved one, which isn't there, on an item it is on
      expect(all('review-open-issue').map(a => a.getAttribute('href'))).toEqual([
        '/projects/Harbor%20Transit/open-issues?issue=40', '/projects/Harbor%20Transit/open-issues?issue=41',
        '/projects/Harbor%20Transit/goals/GO-000001?tab=notes']);
      expect(textOf('review-removed')).toBe('1 issue this review found has since been removed.');
      await expectNoAxeViolations(harness.routeNativeElement!);
    });

    it('do not call a review clean when its issues were deleted, or part of it failed', async () => {
      service.latest.mockResolvedValue(run({ issuesFound: 2 }));
      await open('?tab=results');
      expect(at('review-clean')).toBeNull();
      expect(textOf('review-removed')).toBe('2 issues this review found have since been removed.');
      service.latest.mockResolvedValue(run({ partial: true, reason: 'own-review: timed out', mode: 'ANALYSIS' }));
      await open('?tab=results&method=ai');
      expect(at('review-clean')).toBeNull();
      expect(textOf('review-reason')).toContain('own-review: timed out');
    });

    it('do not call a review clean that ran before its issues were kept', async () => {
      service.latest.mockResolvedValue(run({ issuesFound: null }));
      await open('?tab=results');
      expect(at('review-clean')).toBeNull();
      expect(at('review-removed')).toBeNull();
      expect(at('review-not-kept')).not.toBeNull();
    });

    it('say why an AI review cannot run again', async () => {
      service.aiAvailability.mockResolvedValue({ available: false, reason: 'AI review is off on this server.' });
      service.latest.mockResolvedValue(run({ mode: 'ANALYSIS' }));
      await open('?tab=results&method=ai');
      expect(textOf('review-blocked')).toBe('AI review is off on this server.');
      expect(at('review-again')).toBeNull();
    });

    it.each([['FAILED', "didn't finish"], ['SKIPPED', "didn't run"], ['CANCELLED', 'was cancelled']] as const)(
      'say why a review was %s, and offer it again', async (status, words) => {
        service.latest.mockResolvedValue(run({ status, reason: 'Because.' }));
        await open('?tab=results');
        expect(textOf('review-reason')).toContain(words);
        expect(textOf('review-reason')).toContain('Because.');
        expect(at('review-clean')).toBeNull();
        expect(at('review-smaller')).toBeNull();
        await click('review-again');
        expect(service.request).toHaveBeenCalledWith(expect.objectContaining({ set: 'PROJECT' }), 'CANDIDATES');
      });

    it('lead to a goal or a use case when the project is too large for AI', async () => {
      service.latest.mockResolvedValue(run({ status: 'FAILED', mode: 'ANALYSIS', tooLarge: true, reason: 'Too much for one AI review.' }));
      await open('?tab=results&method=ai');
      expect([...at('review-smaller')!.querySelectorAll('a')].map(a => a.getAttribute('href')))
        .toEqual(['/projects/Harbor%20Transit/goals', '/projects/Harbor%20Transit/use-cases']);
      service.latest.mockResolvedValue(run({ status: 'FAILED', mode: 'ANALYSIS', reason: 'Provider down.' }));
      await click('review-tab-setup');
      await click('review-tab-results');
      expect(at('review-smaller')).toBeNull();
      expect(harness.routeNativeElement!.querySelector('a[href$="assistants?tab=data-handling"]')).not.toBeNull();
    });

    it('follow the run that was started, not a later one, and drop it when the method changes', async () => {
      service.latest.mockResolvedValue(run({ runId: 'someone-elses' }));
      await open('?tab=results&run=r9');
      expect(service.run).toHaveBeenCalledWith(7, 'r9');
      expect(service.latest).not.toHaveBeenCalled();
      (harness.routeDebugElement!.componentInstance as ConsistencyReviewComponent).chooseResults('ANALYSIS');
      await shown();
      expect(url()).not.toContain('run=');
      expect(service.latest).toHaveBeenCalledWith(expect.anything(), 'ANALYSIS');
    });

    it('do not show a run of another scope or method for this one', async () => {
      service.run.mockResolvedValue(run({ set: 'GOAL', root: goal(2, 'Another goal') }));
      service.latest.mockResolvedValue(run({ runId: 'own', set: 'GOAL', root: goal(1, 'Keep fares accessible') }));
      await open('?tab=results&root=GO-000001&run=r9');
      expect(service.latest).toHaveBeenCalled();
      service.run.mockResolvedValue(run({ mode: 'ANALYSIS' }));
      await open('?tab=results&run=r8');
      expect(service.latest).toHaveBeenCalledTimes(2);
    });

    it('say when the run in the address is not there, and lead to the latest', async () => {
      service.run.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
      await open('?tab=results&run=nope');
      expect(at('review-run-gone')).not.toBeNull();
      service.latest.mockResolvedValue(run());
      await click('review-show-latest');
      expect(url()).not.toContain('run=');
      expect(document.activeElement).toBe(at('review-tab-results'));
      expect(at('review-clean')).not.toBeNull();
    });

    it('can be tried again when they cannot be read', async () => {
      service.latest.mockRejectedValueOnce(new Error('down'));
      await open('?tab=results');
      at('review-results-error')!.querySelector('button')!.click();
      await shown();
      expect(at('review-none')).not.toBeNull();
    });
  });

  it('names a finding type in words', () => {
    expect(findingLabel('SAME_TERM_DIFFERENT_MEANING')).toBe('Same term different meaning');
  });

  it('leaves word for the item\'s page to take the focus back', async () => {
    await open('?root=GO-000001');
    expect((harness.routeDebugElement!.componentInstance as ConsistencyReviewComponent).back().state).toEqual({ [REVIEWED_STATE]: true });
    await open();
    expect((harness.routeDebugElement!.componentInstance as ConsistencyReviewComponent).back().state).toBeUndefined();
  });
});

describe('ReviewResultsComponent waiting for a run (#639)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function create(latest: ReturnType<typeof vi.fn>, runById = vi.fn()) {
    TestBed.configureTestingModule({ imports: [ReviewResultsComponent], providers: [provideRouter([]),
      { provide: CorpusService, useValue: { latest, run: runById } }] });
    const fixture = TestBed.createComponent(ReviewResultsComponent);
    for (const [name, value] of Object.entries({ projectName: 'P', set: { projectId: 7, set: 'PROJECT', root: null }, rootId: 7,
      name: 'Whole project', mode: 'CANDIDATES', canRun: true, pollMs: 1000 })) {
      fixture.componentRef.setInput(name, value);
    }
    const step = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    };
    const at = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
    fixture.detectChanges();
    return { fixture, step, at };
  }

  it('reads it again until it ends, and says so', async () => {
    const latest = vi.fn().mockResolvedValueOnce(run({ status: 'QUEUED', completedAt: null })).mockResolvedValueOnce(run({ status: 'RUNNING', completedAt: null }))
      .mockResolvedValue(run({ issuesFound: 1, openIssues: 1, issues: [issue()] }));
    const { step, at } = create(latest);
    await step(0);
    expect(at('review-status')!.textContent).toContain('Waiting to start');
    expect(at('review-going')).not.toBeNull();
    expect(at('review-again')).toBeNull();
    expect(at('review-clean')).toBeNull();
    await step(1000);
    expect(at('review-announcement')!.textContent).toBe('Scan wording: Running');
    await step(1000);
    expect(at('review-issue')).not.toBeNull();
    expect(at('review-announcement')!.textContent).toBe('Scan wording: Completed. 1 open issue.');
    await step(60_000);
    expect(latest).toHaveBeenCalledTimes(3);
  });

  it('stops asking after a long while, and when it is gone', async () => {
    const latest = vi.fn().mockImplementation(async () => run({ status: 'RUNNING', completedAt: null }));
    const { fixture, step, at } = create(latest);
    await step(400_000);
    expect(at('review-check')).not.toBeNull();
    const asked = latest.mock.calls.length;
    await step(100_000);
    expect(latest).toHaveBeenCalledTimes(asked);
    document.body.appendChild(fixture.nativeElement);
    at('review-check')!.querySelector('button')!.click();
    expect(document.activeElement).toBe(at('review-run'));
    await step(1000);
    expect(at('review-check')).toBeNull();
    expect(latest.mock.calls.length).toBeGreaterThan(asked);
    fixture.destroy();
    const last = latest.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(latest).toHaveBeenCalledTimes(last);
  });

  it('does not ask again when it was left while an answer was on its way', async () => {
    let answer!: (r: CorpusRunDto) => void;
    const latest = vi.fn().mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const { fixture } = create(latest);
    await vi.advanceTimersByTimeAsync(0);
    fixture.destroy();
    answer(run({ status: 'RUNNING', completedAt: null }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it('drops an answer for the method before', async () => {
    let late!: (r: CorpusRunDto) => void;
    const latest = vi.fn().mockReturnValueOnce(new Promise(resolve => { late = resolve; })).mockResolvedValue(null);
    const { fixture, step, at } = create(latest);
    fixture.componentRef.setInput('mode', 'ANALYSIS');
    fixture.detectChanges();
    await step(0);
    expect(at('review-none')).not.toBeNull();
    late(run());
    await step(0);
    expect(at('review-none')).not.toBeNull();
    expect(at('review-run')).toBeNull();
  });
});
