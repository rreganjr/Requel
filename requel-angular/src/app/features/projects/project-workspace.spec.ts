import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError, BehaviorSubject } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { ProjectWorkspaceComponent } from './project-workspace';
import { ProjectService } from '../../core/project.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { CorpusService } from '../../core/corpus.service';
import { ProjectDto } from '../../models/project';
import { Component, Input, output } from '@angular/core';
import { AnnotationsSectionComponent } from '../../shared/annotations-section';

/** #516: stands in for the project's own annotations section, which loads over HTTP. */
@Component({ selector: 'app-annotations-section', template: '' })
class StubAnnotationsComponent {
  @Input() projectName = '';
  @Input() entityType = '';
  @Input() entityId: number | null = null;
  readonly resolved = output<void>();
  reloads = 0;
  reload(): void { this.reloads++; }
}

function makeProject(over: Partial<ProjectDto> = {}): ProjectDto {
  return {
    id: 1, version: 0, name: 'Acme', description: null, organizationName: null,
    createdBy: null, status: null,
    stakeholderCount: 0, goalCount: 0, storyCount: 0, actorCount: 0,
    scenarioCount: 0, stepCount: 0, useCaseCount: 0, glossaryTermCount: 0, reportGeneratorCount: 0, dictionaryWordCount: 0,
    ...over,
  } as ProjectDto;
}

import { importAttention } from './project-workspace';
import { ImportSessionDto } from '../../models/document-import';

/** The text shown, element by element: a template keeps no space between two elements. */
const textOf = (root: Element | null | undefined) => {
  if (!root) return undefined;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walk.nextNode()) parts.push(walk.currentNode.textContent!.trim());
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ');
};

describe('importAttention (#609)', () => {
  const s = (over: Partial<ImportSessionDto>) => ({ id: 1, sourceTitle: 'Brief', status: 'READY', pending: 17,
    accepted: 0, mode: 'EXTRACT', ...over }) as ImportSessionDto;
  const text = (over: Partial<ImportSessionDto>) => {
    const row = importAttention(s(over));
    return `${row.title} | ${row.detail} | ${row.linkLabel}`;
  };

  it('tells an import, an idea draft and a proposed model apart, naming the source', () => {
    expect(text({})).toBe('Import ready to review | Brief · 17 candidates pending | Review import');
    expect(text({ mode: 'PROPOSE' })).toBe('Draft from your idea ready to review | Brief · 17 candidates pending | Review import');
    expect(text({ mode: 'MODEL', pending: 1 })).toBe('Proposed model ready to review | Brief · 1 candidate pending | Review import');
  });

  it('says included candidates still have to be applied', () => {
    expect(text({ accepted: 4 })).toBe('Import not applied yet | Brief · 4 included candidates to apply | Apply import');
    expect(text({ accepted: 1 })).toBe('Import not applied yet | Brief · 1 included candidate to apply | Apply import');
  });

  it('#619: says when all that is left is what an apply could not finish', () => {
    expect(text({ status: 'APPLIED', pending: 0, accepted: 2, unresolved: 2 }))
      .toBe('Import partly applied | Brief · 2 candidates to resolve | Resolve import');
    expect(text({ pending: 3, accepted: 1, unresolved: 1 })).toContain('3 candidates pending');
    expect(text({ pending: 3, accepted: 3, unresolved: 1 })).toContain('2 included candidates to apply');
  });

  it('#614: counts only the candidates that would change something', () => {
    expect(text({ pending: 5, unchangedPending: 3 })).toContain('2 candidates pending');
    expect(text({ pending: 5, accepted: 3, unchangedPending: 5, unchangedAccepted: 1 }))
      .toContain('2 included candidates to apply');
    expect(text({ pending: 5, accepted: 2, unchangedPending: 1, unchangedAccepted: 2 })).toContain('4 candidates pending');
  });
});

describe('ProjectWorkspaceComponent (#154)', () => {
  let getProject: ReturnType<typeof vi.fn>;
  let downloadProjectXml: ReturnType<typeof vi.fn>;
  let httpGet: ReturnType<typeof vi.fn>;
  let canDeleteFn: ReturnType<typeof vi.fn>;
  let canEditFn: ReturnType<typeof vi.fn>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  let fragment: string | null = null;

  function setup() {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'Acme' }));
    TestBed.configureTestingModule({
      imports: [ProjectWorkspaceComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), snapshot: { fragment } } },
        { provide: ProjectService, useValue: { getProject, downloadProjectXml } },
        { provide: HttpClient, useValue: { get: httpGet } },
        { provide: PermissionService, useValue: {
          loadForProject: vi.fn().mockResolvedValue(undefined),
          canDelete: canDeleteFn,
          canEdit: canEditFn,
        } },
        { provide: ProjectAssistantsService, useValue: {
          list: vi.fn().mockResolvedValue([]),
          setEnabled: vi.fn(),
          analyzeProject: vi.fn(),
        } },
        { provide: CorpusService, useValue: {
          latest: vi.fn().mockResolvedValue(null),
          request: vi.fn(),
        } },
      ],
    });
    TestBed.overrideComponent(ProjectWorkspaceComponent, {
      remove: { imports: [AnnotationsSectionComponent] },
      add: { imports: [StubAnnotationsComponent] },
    });
    const fixture = TestBed.createComponent(ProjectWorkspaceComponent);
    return fixture;
  }

  const flush = () => new Promise(r => setTimeout(r, 0));

  async function shown() {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const at = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const text = (id: string) => textOf(at(id));
    return { fixture, el, at, text };
  }

  /** What each read under the project answers, by the end of its URL; [] for the rest. */
  const answer = (answers: Record<string, unknown>) => vi.fn().mockImplementation((url: string) => {
    const key = Object.keys(answers).find(end => String(url).endsWith(end));
    const value = key ? answers[key] : [];
    return value instanceof Error ? throwError(() => value) : of(value);
  });

  beforeEach(() => {
    getProject = vi.fn().mockResolvedValue(makeProject({ goalCount: 3, stakeholderCount: 2 }));
    downloadProjectXml = vi.fn().mockResolvedValue(new Blob(['<project/>']));
    httpGet = vi.fn().mockReturnValue(of([]));
    canDeleteFn = vi.fn().mockReturnValue(false);
    canEditFn = vi.fn().mockReturnValue(false);
    fragment = null;
  });

  it('#614: shows no row for an import that would change nothing', async () => {
    httpGet = vi.fn().mockImplementation((url: string) => of(String(url).endsWith('/imports')
      ? [{ id: 9, sourceTitle: 'Library brief', status: 'READY', pending: 5, accepted: 0, mode: 'EXTRACT',
          unchangedPending: 5, unchangedAccepted: 0 }]
      : []));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="workspace-import-row"]')).toBeNull();
  });

  it('#614: scrolls to the annotations once they have rendered, for a link to #annotations', async () => {
    fragment = 'annotations';
    const scrolled = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { if (this.id === 'annotations') scrolled(); };
    try {
      let release!: (p: unknown) => void;
      getProject.mockReturnValue(new Promise(r => { release = r; }));
      const fixture = setup();
      fixture.detectChanges();
      await flush();
      expect(scrolled).not.toHaveBeenCalled();
      release(makeProject({ goalCount: 3, stakeholderCount: 2 }));
      await flush();
      await new Promise(r => setTimeout(r, 120));
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 120));
      expect(scrolled).toHaveBeenCalledTimes(1);
      // #615: the section is behind its entry, which the link opens.
      const entry = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="workspace-tool-annotations"]')!;
      expect(entry.getAttribute('aria-expanded')).toBe('true');
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('#614: keeps the annotations in view while the panels above them grow, until the user scrolls', async () => {
    fragment = 'annotations';
    const scrolled = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { if (this.id === 'annotations') scrolled(); };
    const observers: { callback: () => void; connected: boolean }[] = [];
    class FakeResizeObserver {
      private readonly entry: { callback: () => void; connected: boolean };
      constructor(callback: () => void) { this.entry = { callback, connected: false }; observers.push(this.entry); }
      observe() { this.entry.connected = true; }
      disconnect() { this.entry.connected = false; }
    }
    const originalObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    const grow = () => observers.filter(o => o.connected).forEach(o => o.callback());
    try {
      const fixture = setup();
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 120));
      expect(scrolled).toHaveBeenCalledTimes(1);
      grow();
      grow();
      expect(scrolled).toHaveBeenCalledTimes(3);
      window.dispatchEvent(new Event('wheel'));
      grow();
      expect(scrolled).toHaveBeenCalledTimes(3);
    } finally {
      Element.prototype.scrollIntoView = original;
      globalThis.ResizeObserver = originalObserver;
    }
  });

  it('#609: lists each import waiting on the user, linked to its session', async () => {
    httpGet = answer({ '/imports': [
      { id: 7, sourceTitle: 'Acme', status: 'READY', pending: 17, accepted: 0, mode: 'PROPOSE' },
      { id: 8, sourceTitle: 'Old', status: 'EXTRACTING', pending: 0, accepted: 0, mode: 'EXTRACT' },
      { id: 9, sourceTitle: 'Spec.pdf', status: 'READY', pending: 0, accepted: 2, mode: 'EXTRACT' },
      { id: 10, sourceTitle: 'Rules', status: 'APPLIED', pending: 0, accepted: 1, unresolved: 1, mode: 'EXTRACT' },
      { id: 11, sourceTitle: 'Done', status: 'APPLIED', pending: 0, accepted: 0, applied: 3, mode: 'EXTRACT' }] });
    const { el } = await shown();
    const rows = Array.from(el.querySelectorAll('[data-testid="workspace-import-row"]'));
    expect(rows.map(r => r.querySelector('.attention-title')!.textContent)).toEqual(
      ['Draft from your idea ready to review', 'Import not applied yet', 'Import partly applied']);
    const links = rows.map(r => r.querySelector('a')!);
    expect(links.map(a => a.getAttribute('href'))).toEqual(['/projects/Acme/imports/7', '/projects/Acme/imports/9',
      '/projects/Acme/imports/10']);
    expect(links.map(a => a.getAttribute('aria-label'))).toEqual(['Review import: Acme', 'Apply import: Spec.pdf',
      'Resolve import: Rules']);
  });

  it('lists all 11 artifact types in order with their counts, zeros included (#615)', async () => {
    const { fixture, el, at } = await shown();
    const links = Array.from(el.querySelectorAll('[data-testid="workspace-artifacts"] a')) as HTMLAnchorElement[];
    expect(links.map(a => a.querySelector('.cell-label')!.textContent)).toEqual(['Goals', 'Stories', 'Use cases',
      'Stakeholders', 'Actors', 'Scenarios', 'Steps', 'Model', 'Glossary', 'Dictionary', 'Reports']);
    expect(links.map(a => a.getAttribute('href'))).toEqual(['goals', 'stories', 'use-cases', 'stakeholders', 'actors',
      'scenarios', 'steps', 'model', 'terms', 'dictionary', 'reports'].map(s => `/projects/Acme/${s}`));
    expect(at('count-goals')!.textContent).toContain('3');
    expect(at('count-reports')!.querySelector('.artifact-count')!.textContent).toBe('0');
    expect(fixture.componentInstance.counts().find(c => c.segment === 'goals')?.count).toBe(3);
  });

  it('links to the traceability page beside the coverage, even when that failed (#497, #615)', async () => {
    const { at } = await shown();
    expect(at('workspace-coverage-failed')).not.toBeNull();
    expect(at('workspace-traceability')!.getAttribute('href')).toBe('/projects/Acme/traceability');
  });

  it('starts Project tools with the three ways to add content, then the other tools in order (#615, #619)', async () => {
    const { el, at } = await shown();
    expect(Array.from(el.querySelectorAll('.tool-name')).map(n => n.textContent)).toEqual(['Import from a document',
      'Expand from an idea', 'Add a domain', 'Export project XML', 'Baseline history', 'Assistants', 'Corpus analysis',
      'References', 'Project notes & issues']);
    expect(at('workspace-import')!.getAttribute('href')).toBe('/projects/Acme/imports');
    expect(at('workspace-import-idea')!.getAttribute('href')).toBe('/projects/Acme/imports?mode=idea');
    expect(at('workspace-tool-domains')!.textContent).toContain('Add a domain');
    expect(at('workspace-baselines')!.getAttribute('href')).toBe('/projects/Acme/baselines');
  });

  it('opens a tool under its entry, and only hides it when closed (#615)', async () => {
    const { fixture, at } = await shown();
    const entry = at('workspace-tool-corpus')!;
    expect(entry.getAttribute('aria-expanded')).toBe('false');
    expect(at('workspace-corpus')).toBeNull();
    entry.click();
    fixture.detectChanges();
    expect(entry.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(entry.getAttribute('aria-controls')!) ?? at('workspace-corpus')!.closest('li')!;
    expect(panel.contains(at('workspace-corpus'))).toBe(true);
    expect(panel.hidden).toBe(false);
    entry.click();
    fixture.detectChanges();
    expect(entry.getAttribute('aria-expanded')).toBe('false');
    expect(at('workspace-corpus')).not.toBeNull();
    expect(panel.hidden).toBe(true);
  });

  it('closes the tools when another project is opened (#615)', async () => {
    const { fixture, at } = await shown();
    at('workspace-tool-corpus')!.click();
    fixture.detectChanges();
    paramMap$.next(convertToParamMap({ name: 'Other' }));
    await flush();
    fixture.detectChanges();
    expect(at('workspace-corpus')).toBeNull();
    expect(at('workspace-tool-corpus')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('ignores a project that arrives after another was opened (#615)', async () => {
    let release!: (p: unknown) => void;
    getProject.mockImplementation((name: string) => name === 'Acme'
      ? new Promise(r => { release = r; }) : Promise.resolve(makeProject({ name: 'Other', goalCount: 8 })));
    const { fixture, at } = await shown();
    paramMap$.next(convertToParamMap({ name: 'Other' }));
    await flush();
    release(makeProject({ goalCount: 3 }));
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.project()?.name).toBe('Other');
    expect(at('count-goals')!.textContent).toContain('8');
  });

  describe('Export project XML (#615)', () => {
    let saved: string[];
    beforeEach(() => {
      saved = [];
      URL.createObjectURL = vi.fn(() => 'blob:mock');
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        saved.push(this.download);
      });
    });
    afterEach(() => vi.restoreAllMocks());

    it('downloads the project under its name', async () => {
      const { fixture, at } = await shown();
      fixture.componentInstance.projectName = 'Acme & Co';
      at('project-export')!.click();
      await flush();
      expect(downloadProjectXml).toHaveBeenCalledWith('Acme & Co');
      expect(saved).toEqual(['Acme___Co.xml']);
      expect(fixture.componentInstance.exporting()).toBe(false);
    });

    it('says why when it fails, and can be tried again', async () => {
      downloadProjectXml.mockRejectedValueOnce(new Error('server down'));
      const { fixture, at, text } = await shown();
      at('project-export')!.click();
      await flush();
      fixture.detectChanges();
      expect(text('project-export-error')).toContain('Export failed: server down');
      expect(saved).toEqual([]);
      await fixture.componentInstance.onExport();
      fixture.detectChanges();
      expect(at('project-export-error')?.textContent ?? '').not.toContain('server down');
      expect(saved).toEqual(['Acme.xml']);
    });

    it('is offered to someone who can only read the project', async () => {
      const { at } = await shown();
      expect(at('project-export')).not.toBeNull();
    });
  });

  it('has a Steps card with the plain-step count linking to the list (#505)', async () => {
    getProject = vi.fn().mockResolvedValue(makeProject({ stepCount: 7 }));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const steps = fixture.nativeElement.querySelector('[data-testid="count-steps"]') as HTMLAnchorElement;
    expect(steps.textContent).toContain('7');
    expect(steps.getAttribute('href')).toMatch(/\/steps$/);
  });

  it('summarizes review status per type, linking changed ones to the filtered list (#501)', async () => {
    getProject = vi.fn().mockResolvedValue(makeProject({ reviewSummary: { types: [
      { entityType: 'Goal', draft: 2, inReview: 1, approved: 3, changedSinceApproval: 1 },
      { entityType: 'Actor', draft: 0, inReview: 0, approved: 0, changedSinceApproval: 0 },
      { entityType: 'Story', draft: 1, inReview: 0, approved: 0, changedSinceApproval: 0 },
    ] } }));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const panel = el.querySelector('[data-testid="workspace-review"]')!;
    expect(panel).not.toBeNull();
    expect(textOf(panel.querySelector('[data-testid="workspace-review-totals"]')))
      .toBe('3 approved 1 in review 3 draft 1 changed since approval');
    // The bar is the three states; changed is counted beside it.
    expect(Array.from(panel.querySelectorAll<HTMLElement>('.review-bar > span')).map(b => b.style.flexGrow))
      .toEqual(['3', '1', '3']);
    const details = panel.querySelector<HTMLButtonElement>('[data-testid="workspace-review-details"]')!;
    const list = panel.querySelector<HTMLElement>('#' + details.getAttribute('aria-controls'))!;
    expect([details.getAttribute('aria-expanded'), list.hidden]).toEqual(['false', true]);
    details.click();
    fixture.detectChanges();
    expect([details.getAttribute('aria-expanded'), list.hidden]).toEqual(['true', false]);
    expect(panel.querySelector('[data-testid="workspace-review-actors"]')).toBeNull();
    const goals = panel.querySelector('[data-testid="workspace-review-goals"]')!;
    expect(goals.textContent!.replace(/\s+/g, ' ')).toContain('3 approved, 1 in review, 2 draft');
    const changed = goals.querySelector('a.ws-review-changed') as HTMLAnchorElement;
    expect(changed.getAttribute('href')).toBe('/projects/Acme/goals?review=Changed');
    const rows = Array.from(panel.querySelectorAll('li')).map(li => li.getAttribute('data-testid'));
    expect(rows).toEqual(['workspace-review-goals', 'workspace-review-stories']);
  });

  it('#584: counts the model and lists its review rows, both linking to the Model page', async () => {
    getProject = vi.fn().mockResolvedValue(makeProject({ solutionElementCount: 3, modelRelationshipCount: 2,
      reviewSummary: { types: [
        { entityType: 'ModelRelationship', draft: 2, inReview: 0, approved: 0, changedSinceApproval: 0 },
        { entityType: 'SolutionElement', draft: 3, inReview: 0, approved: 0, changedSinceApproval: 0 },
        { entityType: 'Goal', draft: 1, inReview: 0, approved: 0, changedSinceApproval: 0 },
      ] } }));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const model = el.querySelector('[data-testid="count-model"]') as HTMLAnchorElement;
    expect(model.textContent).toContain('5');
    expect(model.getAttribute('href')).toBe('/projects/Acme/model');
    const rows = Array.from(el.querySelectorAll('[data-testid="workspace-review"] li')).map(li => li.getAttribute('data-testid'));
    expect(rows).toEqual(['workspace-review-goals', 'workspace-review-model-elements', 'workspace-review-model-relationships']);
    // #621: each to its own tab of the Model page.
    expect(el.querySelector('[data-testid="workspace-review-model-elements"] a')!.getAttribute('href')).toBe('/projects/Acme/model?tab=elements');
    expect(el.querySelector('[data-testid="workspace-review-model-relationships"] a')!.getAttribute('href'))
      .toBe('/projects/Acme/model?tab=relationships');
    expect(el.querySelector('[data-testid="workspace-review-goals"] a')!.getAttribute('href')).toBe('/projects/Acme/goals');
  });

  it('has no Review status panel without a summary', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="workspace-review"]')).toBeNull();
  });

  it('shows the blocking and total open counts together, linked to the issues that block (#615, #622)', async () => {
    httpGet = answer({ '/open-issues': [{ mustBeResolved: true }, { mustBeResolved: false }, { mustBeResolved: true }] });
    const { at, text } = await shown();
    expect(text('workspace-open-issues')).toBe('2 blocking issues 3 open issues across the project View blocking issues');
    expect(at('workspace-open-issues-link')!.getAttribute('href')).toBe('/projects/Acme/open-issues?scope=required');
    expect(at('workspace-attention-empty')).toBeNull();
  });

  it('shows open issues when none is blocking (#615)', async () => {
    httpGet = answer({ '/open-issues': [{ mustBeResolved: false }] });
    const { at, text } = await shown();
    expect(text('workspace-open-issues')).toContain('1 open issue None is blocking.');
    expect(at('workspace-open-issues-link')!.getAttribute('href')).toBe('/projects/Acme/open-issues');
  });

  it('says nothing needs attention only when that is known (#615)', async () => {
    expect((await shown()).text('workspace-attention-empty')).toBe('Nothing needs your attention.');
    TestBed.resetTestingModule();
    httpGet = answer({ '/open-issues': new Error('boom') });
    const failed = await shown();
    expect(failed.at('workspace-attention-empty')).toBeNull();
    expect(failed.text('workspace-open-issues')).toContain("Open issues couldn't be counted");
  });

  it('prompts for the first goal and stakeholder, after the blocking issues', async () => {
    getProject = vi.fn().mockResolvedValue(makeProject({ goalCount: 0, stakeholderCount: 0 }));
    httpGet = answer({ '/open-issues': [{ mustBeResolved: true }] });
    const { fixture, at } = await shown();
    expect(fixture.componentInstance.attention().map(a => a.title)).toEqual(
      ['1 blocking issue', 'Add your first goal', 'Add a stakeholder']);
    expect(at('workspace-first-goal-link')!.getAttribute('href')).toBe('/projects/Acme/goals');
    expect(at('workspace-first-stakeholder-link')!.getAttribute('href')).toBe('/projects/Acme/stakeholders');
  });

  it('shows Edit project to someone who can edit the project, and to nobody else (#615)', async () => {
    expect((await shown()).at('workspace-edit')).toBeNull();
    TestBed.resetTestingModule();
    canEditFn = vi.fn((type: string) => type === 'Project');
    expect((await shown()).at('workspace-edit')!.getAttribute('href')).toBe('/projects/Acme/edit');
  });

  it('shows the description when there is one (#615)', async () => {
    expect((await shown()).at('workspace-description')).toBeNull();
    TestBed.resetTestingModule();
    getProject = vi.fn().mockResolvedValue(makeProject({ description: 'Fares and access.' }));
    expect((await shown()).text('workspace-description')).toBe('Fares and access.');
  });

  it('has the project search box in the header (#504)', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('.ws-header [data-testid="project-search-input"]');
    expect(box).not.toBeNull();
  });

  it('shows an error surface when the project fails to load', async () => {
    getProject = vi.fn().mockRejectedValue(new Error('boom'));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.errorMessage()).toBe('Failed to load the project workspace.');
  });

  it('opens the Assistants panel and passes it the Project and Annotation edit permissions (#268)', async () => {
    canEditFn = vi.fn((type: string) => type === 'Annotation');
    const { fixture, at } = await shown();
    expect(at('workspace-assistants')).toBeNull();
    at('workspace-tool-assistants')!.click();
    fixture.detectChanges();
    expect(at('workspace-assistants')).not.toBeNull();
    expect(fixture.componentInstance.canEditProject()).toBe(false);
    expect(fixture.componentInstance.canAnalyze()).toBe(true);
    expect(canEditFn).toHaveBeenCalledWith('Project');
    expect(canEditFn).toHaveBeenCalledWith('Annotation');
  });

  it('hides the Delete action when the user lacks Project[Delete]', async () => {
    canDeleteFn = vi.fn().mockReturnValue(false);
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.canDelete()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="workspace-delete"]')).toBeNull();
  });

  it('shows the Delete action and opens the dialog when the user holds Project[Delete]', async () => {
    canDeleteFn = vi.fn().mockReturnValue(true);
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(canDeleteFn).toHaveBeenCalledWith('Project');
    const del = fixture.nativeElement.querySelector('[data-testid="workspace-delete"]');
    expect(del).not.toBeNull();

    // Assert the state onDeleteProject sets, without re-rendering (the dialog
    // child pulls CommandService/EventStreamService, out of scope for this spec).
    fixture.componentInstance.onDeleteProject();
    expect(fixture.componentInstance.deleteVisible()).toBe(true);
    expect(fixture.componentInstance.deleteTarget()).toEqual({ name: 'Acme', version: 0 });
  });

  it('opens the notes and issues on the project itself, reloaded with the coverage after a domain change (#516)', async () => {
    const { fixture, at } = await shown();
    expect(at('workspace-project-annotations')).toBeNull();
    at('workspace-tool-annotations')!.click();
    fixture.detectChanges();
    expect(at('workspace-project-annotations')!.id).toBe('annotations');
    const { By } = await import('@angular/platform-browser');
    const stub = fixture.debugElement.query(By.directive(StubAnnotationsComponent))
      .componentInstance as StubAnnotationsComponent;
    expect(stub.entityType).toBe('Project');
    expect(stub.entityId).toBe(1);
    expect(stub.projectName).toBe('Acme');

    const coverageReads = () => httpGet.mock.calls.filter(([url]) => String(url).endsWith('/traceability/summary')).length;
    const before = coverageReads();
    await fixture.componentInstance.refreshAfterDomain();
    expect(stub.reloads).toBe(1);
    expect(coverageReads()).toBe(before + 1);
  });
});
