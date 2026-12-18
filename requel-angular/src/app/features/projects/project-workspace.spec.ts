import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, BehaviorSubject } from 'rxjs';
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

import { importBannerText } from './project-workspace';
import { ImportSessionDto } from '../../models/document-import';

describe('importBannerText (#609)', () => {
  const s = (over: Partial<ImportSessionDto>) => ({ id: 1, sourceTitle: 'Brief', status: 'READY', pending: 17,
    accepted: 0, mode: 'EXTRACT', ...over }) as ImportSessionDto;
  it('names an idea draft, an import and accepted candidates left', () => {
    expect(importBannerText(s({ mode: 'PROPOSE' }))).toBe('A draft from your idea is ready to review: 17 candidates.');
    expect(importBannerText(s({}))).toBe('An import of "Brief" is ready to review: 17 candidates.');
    expect(importBannerText(s({ accepted: 4 }))).toBe('4 accepted candidates from "Brief" aren\'t applied yet.');
    expect(importBannerText(s({ accepted: 1 }))).toBe('1 accepted candidate from "Brief" isn\'t applied yet.');
  });

  it('#614: counts only the candidates that would change something', () => {
    expect(importBannerText(s({ pending: 5, unchangedPending: 3 }))).toBe('An import of "Brief" is ready to review: 2 candidates.');
    expect(importBannerText(s({ pending: 5, accepted: 3, unchangedPending: 5, unchangedAccepted: 1 })))
      .toBe('2 accepted candidates from "Brief" aren\'t applied yet.');
    expect(importBannerText(s({ pending: 5, accepted: 2, unchangedPending: 1, unchangedAccepted: 2 })))
      .toBe('An import of "Brief" is ready to review: 4 candidates.');
  });
});

describe('ProjectWorkspaceComponent (#154)', () => {
  let getProject: ReturnType<typeof vi.fn>;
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
        { provide: ProjectService, useValue: { getProject } },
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

  beforeEach(() => {
    getProject = vi.fn().mockResolvedValue(makeProject({ goalCount: 3, stakeholderCount: 2 }));
    httpGet = vi.fn().mockReturnValue(of([]));
    canDeleteFn = vi.fn().mockReturnValue(false);
    canEditFn = vi.fn().mockReturnValue(false);
    fragment = null;
  });

  it('#614: shows no banner for an import that would change nothing', async () => {
    httpGet = vi.fn().mockImplementation((url: string) => of(String(url).endsWith('/imports')
      ? [{ id: 9, sourceTitle: 'Library brief', status: 'READY', pending: 5, accepted: 0, mode: 'EXTRACT',
          unchangedPending: 5, unchangedAccepted: 0 }]
      : []));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="workspace-import-banner"]')).toBeNull();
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

  it('#609: shows a banner for an import waiting on review, linked to it', async () => {
    httpGet = vi.fn().mockImplementation((url: string) => of(String(url).endsWith('/imports')
      ? [{ id: 7, sourceTitle: 'Acme', status: 'READY', pending: 17, accepted: 0, mode: 'PROPOSE' },
         { id: 8, sourceTitle: 'Old', status: 'EXTRACTING', pending: 0, accepted: 0, mode: 'EXTRACT' }]
      : []));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    await flush();
    fixture.detectChanges();
    const banners = Array.from((fixture.nativeElement as HTMLElement)
      .querySelectorAll('[data-testid="workspace-import-banner"]')) as HTMLElement[];
    expect(banners).toHaveLength(1);
    expect(banners[0].textContent).toContain('A draft from your idea is ready to review: 17 candidates.');
    expect(banners[0].querySelector('a')!.getAttribute('href')).toBe('/projects/Acme/imports/7');
  });

  it('renders a count card per artifact type with the project counts', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const goals = el.querySelector('[data-testid="count-goals"]') as HTMLAnchorElement;
    expect(goals?.textContent).toContain('3');
    expect(goals?.getAttribute('href')).toContain('/goals');
    expect(el.querySelectorAll('.count-card').length).toBe(11); // #584: Model
    const dictionary = el.querySelector('[data-testid="count-dictionary"]') as HTMLAnchorElement;
    expect(dictionary?.getAttribute('href')).toContain('/dictionary');
    // sanity on the model too
    expect(fixture.componentInstance.counts().find(c => c.segment === 'goals')?.count).toBe(3);
  });

  it('links to the traceability page from the header (#497)', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('[data-testid="workspace-traceability"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toMatch(/\/traceability$/);
  });

  it('links to the baselines page from the header (#500)', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('[data-testid="workspace-baselines"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toMatch(/\/baselines$/);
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
    expect(panel.querySelector('[data-testid="workspace-review-totals"]')!.textContent!.replace(/\s+/g, ' '))
      .toContain('3 approved, 1 in review, 3 draft; 1 changed since approval');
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
    expect(el.querySelector('[data-testid="workspace-review-model-elements"] a')!.getAttribute('href')).toBe('/projects/Acme/model');
  });

  it('has no Review status panel without a summary', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="workspace-review"]')).toBeNull();
  });

  it('summarizes open issues with a must-resolve count', async () => {
    httpGet = vi.fn().mockReturnValue(of([
      { mustBeResolved: true }, { mustBeResolved: false }, { mustBeResolved: true },
    ]));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.openIssueCount()).toBe(3);
    expect(fixture.componentInstance.mustResolveCount()).toBe(2);
    const panel = fixture.nativeElement.querySelector('[data-testid="workspace-open-issues"]');
    expect(panel?.textContent).toContain('3 open');
  });

  it('derives next actions: resolve blockers, add first goal/stakeholder', async () => {
    getProject = vi.fn().mockResolvedValue(makeProject({ goalCount: 0, stakeholderCount: 0 }));
    httpGet = vi.fn().mockReturnValue(of([{ mustBeResolved: true }]));
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const labels = fixture.componentInstance.nextActions().map(a => a.label);
    expect(labels).toContain('Resolve 1 blocking issue');
    expect(labels).toContain('Add your first goal');
    expect(labels).toContain('Add a stakeholder');
  });

  it('has an Edit action pointing at the editor route', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const edit = fixture.nativeElement.querySelector('[data-testid="workspace-edit"]') as HTMLAnchorElement;
    expect(edit).not.toBeNull();
    expect(edit.getAttribute('href')).toContain('/edit');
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

  it('shows the Assistants panel and passes it the Project and Annotation edit permissions (#268)', async () => {
    canEditFn = vi.fn((type: string) => type === 'Annotation');
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="workspace-assistants"]')).not.toBeNull();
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
  it('shows the notes and issues on the project itself, reloaded after a domain change (#516)', async () => {
    const fixture = setup();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="workspace-project-annotations"]')).toBeTruthy();
    const { By } = await import('@angular/platform-browser');
    const stub = fixture.debugElement.query(By.directive(StubAnnotationsComponent))
      .componentInstance as StubAnnotationsComponent;
    expect(stub.entityType).toBe('Project');
    expect(stub.entityId).toBe(1);
    expect(stub.projectName).toBe('Acme');

    await fixture.componentInstance.refreshAfterDomain();
    expect(stub.reloads).toBe(1);
  });
});
