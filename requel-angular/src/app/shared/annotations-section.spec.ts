import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { AnnotationsSectionComponent } from './annotations-section';
import { Subject } from 'rxjs';
import { AiReviewService, AiReviewTarget } from '../core/ai-review.service';
import { AnnotationService } from '../core/annotation.service';
import { PermissionService } from '../core/permission.service';

const MOCK_ANNOTATIONS = {
  notes: [
    { id: 1, version: 0, text: 'A note about this goal', createdBy: 'admin' }
  ],
  issues: [
    {
      id: 10, version: 0, text: 'An open issue', mustBeResolved: false, severity: 'HIGH' as const,
      resolved: false, createdBy: 'admin', resolvedBy: null, resolvedByPosition: null, positions: []
    }
  ]
};

describe('AnnotationsSectionComponent', () => {
  let annotationServiceMock: {
    getAnnotations: ReturnType<typeof vi.fn>;
    addNote: ReturnType<typeof vi.fn>;
    addIssue: ReturnType<typeof vi.fn>;
    resolveIssue: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: { add: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { canEdit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    annotationServiceMock = {
      getAnnotations: vi.fn().mockResolvedValue({ notes: [], issues: [] }),
      addNote: vi.fn().mockResolvedValue({ success: true }),
      addIssue: vi.fn().mockResolvedValue({ success: true }),
      resolveIssue: vi.fn().mockResolvedValue({ success: true }),
    };
    messageServiceMock = { add: vi.fn() };
    permissionServiceMock = { canEdit: vi.fn().mockReturnValue(false) };
  });

  // Annotation actions gate on Annotation[Edit], not on the host entity's permission
  // (issue #305), so these tests drive the permission service rather than an input.
  function providers(canEditAnnotations = false) {
    permissionServiceMock.canEdit.mockReturnValue(canEditAnnotations);
    return [
      { provide: AnnotationService, useValue: annotationServiceMock },
      { provide: MessageService, useValue: messageServiceMock },
      { provide: PermissionService, useValue: permissionServiceMock },
    ];
  }

  // #387: a review finished from the editor's button reloads this entity's annotations only.
  it('reloads when an AI review of its entity completes, and not for another entity', async () => {
    const completed = new Subject<AiReviewTarget>();
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: [...providers(), { provide: AiReviewService, useValue: { completed$: completed } }],
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(1);

    completed.next({ entityType: 'Goal', entityId: 2 });
    completed.next({ entityType: 'Story', entityId: 1 });
    await fixture.whenStable();
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(1);

    completed.next({ entityType: 'Goal', entityId: 1 });
    await fixture.whenStable();
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(2);
  });

  it('shows "No annotations." when service returns empty data', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('No annotations.')).toBeInTheDocument();
  });

  it('calls getAnnotations when entityId is provided', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 42 }
    });
    await fixture.whenStable();
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledWith('proj1', 'Goal', 42);
  });

  it('does not call getAnnotations when entityId is null', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: null }
    });
    await fixture.whenStable();
    expect(annotationServiceMock.getAnnotations).not.toHaveBeenCalled();
  });

  it('hides Add Note and Add Issue buttons without Annotation[Edit]', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.queryByText('Add Note')).not.toBeInTheDocument();
    expect(screen.queryByText('Add Issue')).not.toBeInTheDocument();
  });

  it('shows Add Note and Add Issue buttons with Annotation[Edit]', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(true),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('Add Note')).toBeInTheDocument();
    expect(screen.getByText('Add Issue')).toBeInTheDocument();
  });

  it('renders note and issue text from loaded annotations', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue(MOCK_ANNOTATIONS);
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('A note about this goal')).toBeInTheDocument();
    expect(screen.getByText('An open issue')).toBeInTheDocument();
  });

  // #265: a policy's findings say which policy raised them; a review's don't get the tag.
  it('tags an issue or note a policy raised with the policy name', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue({
      notes: [
        { id: 1, version: 0, text: 'Policy note', createdBy: 'assistant',
          source: 'ASSISTANT:ai-policy-terminology', sourceKind: 'POLICY', sourceName: 'AI terminology policy' }
      ],
      issues: [
        { id: 2, version: 0, text: 'Policy issue', mustBeResolved: true, severity: 'MEDIUM', resolved: false,
          resolvedBy: null, resolvedByPosition: null, createdBy: 'assistant', positions: [],
          source: 'ASSISTANT:ai-policy-terminology', sourceKind: 'POLICY', sourceName: 'AI terminology policy' },
        { id: 3, version: 0, text: 'Review issue', mustBeResolved: true, severity: 'MEDIUM', resolved: false,
          resolvedBy: null, resolvedByPosition: null, createdBy: 'assistant', positions: [],
          source: 'ASSISTANT:ai-review-goal', sourceKind: 'REVIEW', sourceName: 'AI goal review' }
      ]
    });
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const tags = [...fixture.nativeElement.querySelectorAll('[data-testid="annotation-policy-badge"]')]
      .map((t: Element) => t.textContent!.trim());
    expect(tags).toEqual(['Policy: AI terminology policy', 'Policy: AI terminology policy']);
  });

  // #266: a corpus finding is one issue on several entities; each entity's section names the others.
  it('tags a corpus issue and links the other entities it is on', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue({
      notes: [],
      issues: [
        { id: 4, version: 0, text: 'Possible conflict', mustBeResolved: false, severity: 'LOW', resolved: false,
          resolvedBy: null, resolvedByPosition: null, createdBy: 'assistant', positions: [],
          source: 'ASSISTANT:corpus-finder', sourceKind: 'CORPUS', sourceName: 'Wording scan',
          subjects: [
            { type: 'Goal', id: 1, name: 'Two-week loans' },
            { type: 'Step', id: 5, name: 'The system adds 7 days' },
            { type: 'UseCase', id: 9, name: 'Renew a loan' },
          ] },
      ]
    });
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: [...providers(), provideRouter([])],
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="annotation-corpus-badge"]')!.textContent!.trim()).toBe('Wording scan');
    const alsoOn = el.querySelector('[data-testid="annotation-also-on"]')!.textContent!;
    expect(alsoOn).toContain('Step "The system adds 7 days"');
    expect(alsoOn).not.toContain('Two-week loans');
    const links = [...el.querySelectorAll('[data-testid="annotation-also-on-link"]')] as HTMLAnchorElement[];
    expect(links.map(a => a.textContent!.trim())).toEqual(['Use case "Renew a loan"']);
    expect(links[0].getAttribute('href')).toBe('/projects/proj1/use-cases/9?tab=notes');
  });

  // #647: a domain's open-text question is answered on Open Issues, and links what its answer named.
  it('links an open-text question to where it is answered, and its answer to the stakeholder', async () => {
    const question = (id: number, resolved: boolean) => ({ id, version: 0, text: 'Who approves refunds?', mustBeResolved: true, severity: 'LOW',
      resolved, resolvedBy: resolved ? 'ron' : null, resolvedByPosition: resolved ? 'Customer Operations' : null, createdBy: 'ron', positions: [
        { id: id + 1, version: 0, text: resolved ? 'Customer Operations' : 'Answer in your own words.', createdBy: 'ron', arguments: [],
          positionType: 'AnswerDomainQuestionPosition', domainAnswer: { fills: 'STAKEHOLDER_NAME', item: resolved
            ? { entityType: 'NonUserStakeholder', id: 7, name: 'Customer Operations', entityKey: 'SH-7Q2K9M' } : null } },
        { id: id + 2, version: 0, text: 'This question doesn\'t apply.', createdBy: 'ron', positionType: 'IgnorePosition', arguments: [] }] });
    annotationServiceMock.getAnnotations.mockResolvedValue({ notes: [], issues: [question(10, false), question(20, true)] });
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: [...providers(true), provideRouter([])],
      inputs: { projectName: 'proj1', entityType: 'Project', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const answers = [...el.querySelectorAll('[data-testid="annotation-answer"]')];
    expect(answers.map(a => a.getAttribute('href'))).toEqual(['/projects/proj1/open-issues?issue=10']);
    expect([...el.querySelectorAll('[data-testid="annotation-resolve-issue"]')].map(b => b.textContent!.trim())).toEqual(['Ignore']);
    const items = [...el.querySelectorAll('[data-testid="annotation-answered-item"]')];
    expect(items.map(i => i.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Stakeholder: Customer Operations']);
    expect(items[0].querySelector('a')!.getAttribute('href')).toBe('/projects/proj1/stakeholders/SH-7Q2K9M');
  });

  // #271: every issue shows its severity as a text label, not color alone.
  it('renders a severity badge on each issue', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue(MOCK_ANNOTATIONS);
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const badge = fixture.nativeElement.querySelector('[data-testid="annotation-issue-severity-badge"]');
    expect(badge).not.toBeNull();
    expect(badge.getAttribute('data-severity')).toBe('HIGH');
    expect(badge.textContent.trim()).toBe('High');
  });

  // #270: annotations that may no longer apply.
  describe('stale annotations', () => {
    const issue = (id: number, severity: 'HIGH' | 'MEDIUM' | 'LOW', stale: boolean) => ({
      id, version: 0, text: `Issue ${id}`, mustBeResolved: false, severity, resolved: false,
      createdBy: 'assistant', resolvedBy: null, resolvedByPosition: null, positions: [],
      source: 'ASSISTANT:requirements-review', stale
    });
    const STALE_ANNOTATIONS = {
      notes: [
        { id: 2, version: 0, text: 'Stale note', createdBy: 'assistant', source: 'ASSISTANT:x', stale: true },
        { id: 3, version: 0, text: 'Fresh note', createdBy: 'admin', source: null, stale: false }
      ],
      // Deliberately out of order: the component sorts severity, then fresh before stale.
      issues: [issue(10, 'MEDIUM', false), issue(11, 'HIGH', true), issue(12, 'LOW', false),
        issue(13, 'HIGH', false), issue(14, 'MEDIUM', true)]
    };

    async function renderStale(annotations: unknown = STALE_ANNOTATIONS) {
      annotationServiceMock.getAnnotations.mockResolvedValue(annotations);
      const { fixture } = await render(AnnotationsSectionComponent, {
        providers: providers(),
        inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
      });
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    const issueIds = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('[data-testid="annotation-issue"] .annotation-text'))
        .filter(t => t.textContent!.startsWith('Issue '))
        .map(t => Number(t.textContent!.replace('Issue ', '')));

    it('badges and mutes a stale issue and note, and not a fresh one', async () => {
      const el = (await renderStale()).nativeElement as HTMLElement;
      const staleIssue = el.querySelectorAll('[data-testid="annotation-issue"][data-stale="true"]');
      expect(staleIssue.length).toBe(2);
      expect(staleIssue[0].classList).toContain('stale');
      const staleNote = el.querySelectorAll('[data-testid="annotation-note"][data-stale="true"]');
      expect(staleNote.length).toBe(1);
      const badges = el.querySelectorAll('[data-testid="annotation-stale-badge"]');
      expect(badges.length).toBe(3);
      expect(badges[0].textContent!.trim()).toBe('May no longer apply');
      expect(badges[0].parentElement!.getAttribute('title')).toContain('text that has since changed');
    });

    it('sorts issues by severity, then fresh before stale; a stale HIGH before a fresh LOW', async () => {
      const el = (await renderStale()).nativeElement as HTMLElement;
      expect(issueIds(el)).toEqual([13, 11, 10, 14, 12]);
    });

    it('lists fresh notes before stale ones', async () => {
      const el = (await renderStale()).nativeElement as HTMLElement;
      const notes = Array.from(el.querySelectorAll('[data-testid="annotation-note"] .annotation-text'))
        .map(t => t.textContent!.trim());
      expect(notes).toEqual(['Fresh note', 'Stale note']);
    });

    it('Hide stale hides the stale ones and Show stale brings them back', async () => {
      const fixture = await renderStale();
      const el = fixture.nativeElement as HTMLElement;
      const toggle = el.querySelector('[data-testid="annotation-hide-stale"] button') as HTMLButtonElement;
      expect(toggle.textContent).toContain('Hide stale');
      toggle.click();
      fixture.detectChanges();
      expect(issueIds(el)).toEqual([13, 10, 12]);
      expect(el.querySelectorAll('[data-testid="annotation-note"]').length).toBe(1);
      expect(el.querySelector('[data-testid="annotation-stale-badge"]')).toBeNull();
      expect(toggle.textContent).toContain('Show stale');
      toggle.click();
      fixture.detectChanges();
      expect(issueIds(el)).toEqual([13, 11, 10, 14, 12]);
    });

    it('says so when hiding stale leaves nothing', async () => {
      const fixture = await renderStale({ notes: [], issues: [issue(11, 'HIGH', true)] });
      const el = fixture.nativeElement as HTMLElement;
      (el.querySelector('[data-testid="annotation-hide-stale"] button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="annotation-all-stale-hidden"]')).not.toBeNull();
      expect(screen.queryByText('No annotations.')).not.toBeInTheDocument();
    });

    it('has no Hide stale toggle when nothing is stale', async () => {
      const el = (await renderStale(MOCK_ANNOTATIONS)).nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="annotation-hide-stale"]')).toBeNull();
      expect(el.querySelector('[data-testid="annotation-stale-badge"]')).toBeNull();
    });
  });

  it('shows a severity picker defaulting to Medium in the add-issue form', async () => {
    const { fixture } = await render(AnnotationsSectionComponent, {
      providers: providers(true),
      inputs: { projectName: 'proj1', entityType: 'Goal', entityId: 1 }
    });
    await fixture.whenStable();
    fixture.componentInstance.showIssueForm.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="annotation-issue-severity"]')).not.toBeNull();
    expect(fixture.componentInstance.issueForm.controls.severity.value).toBe('MEDIUM');
  });
});

describe('AnnotationsSectionComponent (method coverage)', () => {
  const flush = () => new Promise(r => setTimeout(r, 0));

  const MOCK_NOTE = { id: 1, version: 0, text: 'A note', createdBy: 'admin' };
  const MOCK_ISSUE = {
    id: 10, version: 0, text: 'An issue', mustBeResolved: false, severity: 'MEDIUM' as const,
    resolved: false, createdBy: 'admin', resolvedBy: null, resolvedByPosition: null, positions: []
  };
  const MOCK_POSITION = {
    id: 20, version: 0, text: 'A position', positionType: 'AddActorPosition',
    createdBy: 'admin', arguments: []
  };

  let annotationServiceMock: {
    getAnnotations: ReturnType<typeof vi.fn>;
    addNote: ReturnType<typeof vi.fn>;
    addIssue: ReturnType<typeof vi.fn>;
    resolveIssue: ReturnType<typeof vi.fn>;
    deleteNote: ReturnType<typeof vi.fn>;
    deleteIssue: ReturnType<typeof vi.fn>;
    addPosition: ReturnType<typeof vi.fn>;
    deletePosition: ReturnType<typeof vi.fn>;
    addArgument: ReturnType<typeof vi.fn>;
    deleteArgument: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: { add: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { canEdit: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: AnnotationsSectionComponent;

  beforeEach(() => {
    annotationServiceMock = {
      getAnnotations: vi.fn().mockResolvedValue({ notes: [], issues: [] }),
      addNote: vi.fn().mockResolvedValue({ success: true }),
      addIssue: vi.fn().mockResolvedValue({ success: true }),
      resolveIssue: vi.fn().mockResolvedValue({ success: true }),
      deleteNote: vi.fn().mockResolvedValue({ success: true }),
      deleteIssue: vi.fn().mockResolvedValue({ success: true }),
      addPosition: vi.fn().mockResolvedValue({ success: true }),
      deletePosition: vi.fn().mockResolvedValue({ success: true }),
      addArgument: vi.fn().mockResolvedValue({ success: true }),
      deleteArgument: vi.fn().mockResolvedValue({ success: true }),
    };
    messageServiceMock = { add: vi.fn() };
    permissionServiceMock = { canEdit: vi.fn().mockReturnValue(true) };

    TestBed.configureTestingModule({
      imports: [AnnotationsSectionComponent],
      providers: [
        { provide: AnnotationService, useValue: annotationServiceMock },
        { provide: MessageService, useValue: messageServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock }
      ]
    });
    fixture = TestBed.createComponent(AnnotationsSectionComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'proj1');
    fixture.componentRef.setInput('entityType', 'Goal');
    fixture.componentRef.setInput('entityId', 42);
    fixture.detectChanges();
  });

  it('saveNote() calls addNote and reloads', async () => {
    comp.noteForm.controls.text.setValue('My note');
    await comp.saveNote();
    expect(annotationServiceMock.addNote).toHaveBeenCalledWith('proj1', 'Goal', 42, 'My note');
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(2); // initial load + reload
    expect(comp.showNoteForm()).toBe(false);
  });

  it('saveNote() shows the required message and calls nothing when text is blank', async () => {
    comp.showNoteForm.set(true);
    fixture.detectChanges();
    comp.noteForm.controls.text.setValue('   ');
    await comp.saveNote();
    fixture.detectChanges();
    expect(annotationServiceMock.addNote).not.toHaveBeenCalled();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('[data-testid="annotation-note-text"]') as HTMLElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('annotation-note-error');
    const err = el.querySelector('[data-testid="annotation-note-error"]') as HTMLElement;
    expect(err.textContent).toContain('Note text is required.');
    expect(err.getAttribute('role')).toBe('alert');
  });

  it('cancelNote() clears showNoteForm and resets text', () => {
    comp.showNoteForm.set(true);
    comp.noteForm.controls.text.setValue('draft');
    comp.cancelNote();
    expect(comp.showNoteForm()).toBe(false);
    expect(comp.noteForm.controls.text.value).toBe('');
  });

  it('saveIssue() calls addIssue with mustResolve flag and reloads', async () => {
    comp.issueForm.controls.text.setValue('My issue');
    comp.issueForm.controls.mustResolve.setValue(true);
    await comp.saveIssue();
    expect(annotationServiceMock.addIssue).toHaveBeenCalledWith('proj1', 'Goal', 42, 'My issue', true, 'MEDIUM');
    expect(comp.showIssueForm()).toBe(false);
    expect(comp.issueForm.controls.mustResolve.value).toBe(false);
  });

  it('saveIssue() sends the chosen severity and resets it to Medium (#271)', async () => {
    comp.issueForm.controls.text.setValue('My issue');
    comp.issueForm.controls.severity.setValue('HIGH');
    await comp.saveIssue();
    expect(annotationServiceMock.addIssue).toHaveBeenCalledWith('proj1', 'Goal', 42, 'My issue', false, 'HIGH');
    expect(comp.issueForm.controls.severity.value).toBe('MEDIUM');
  });

  it('severityTone() maps severities to app-tag tones', () => {
    expect(comp.severityTone('HIGH')).toBe('danger');
    expect(comp.severityTone('MEDIUM')).toBe('warning');
    expect(comp.severityTone('LOW')).toBe('info');
  });

  it('cancelIssue() clears showIssueForm and resets state', () => {
    comp.showIssueForm.set(true);
    comp.issueForm.controls.text.setValue('draft');
    comp.issueForm.controls.mustResolve.setValue(true);
    comp.cancelIssue();
    expect(comp.showIssueForm()).toBe(false);
    expect(comp.issueForm.controls.text.value).toBe('');
    expect(comp.issueForm.controls.mustResolve.value).toBe(false);
  });

  it('deleteNote() calls annotationService.deleteNote and reloads', async () => {
    await comp.deleteNote(MOCK_NOTE);
    expect(annotationServiceMock.deleteNote).toHaveBeenCalledWith('proj1', 1);
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(2);
  });

  it('deleteIssue() calls annotationService.deleteIssue and reloads', async () => {
    await comp.deleteIssue(MOCK_ISSUE);
    expect(annotationServiceMock.deleteIssue).toHaveBeenCalledWith('proj1', 10);
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(2);
  });

  it('startAddPosition() sets addPosIssueId and clears the position text', () => {
    comp.positionForm.controls.text.setValue('stale text');
    comp.startAddPosition(MOCK_ISSUE);
    expect(comp.addPosIssueId()).toBe(10);
    expect(comp.positionForm.controls.text.value).toBe('');
  });

  it('savePosition() calls addPosition and clears state', async () => {
    comp.positionForm.controls.text.setValue('My position');
    await comp.savePosition(MOCK_ISSUE);
    expect(annotationServiceMock.addPosition).toHaveBeenCalledWith('proj1', 10, 'My position');
    expect(comp.addPosIssueId()).toBeNull();
    expect(comp.positionForm.controls.text.value).toBe('');
  });

  it('deletePosition() calls annotationService.deletePosition', async () => {
    await comp.deletePosition(MOCK_POSITION);
    expect(annotationServiceMock.deletePosition).toHaveBeenCalledWith('proj1', 20);
  });

  it('startAddArgument() sets addArgPositionId and resets fields', () => {
    comp.argumentForm.controls.text.setValue('stale');
    comp.argumentForm.controls.supportLevel.setValue('Against');
    comp.startAddArgument(MOCK_POSITION);
    expect(comp.addArgPositionId()).toBe(20);
    expect(comp.argumentForm.controls.text.value).toBe('');
    expect(comp.argumentForm.controls.supportLevel.value).toBe('For');
  });

  it('saveArgument() calls addArgument and clears state', async () => {
    comp.argumentForm.controls.text.setValue('My argument');
    comp.argumentForm.controls.supportLevel.setValue('Against');
    await comp.saveArgument(MOCK_POSITION);
    expect(annotationServiceMock.addArgument).toHaveBeenCalledWith('proj1', 20, 'My argument', 'Against');
    expect(comp.addArgPositionId()).toBeNull();
    expect(comp.argumentForm.controls.text.value).toBe('');
  });

  it('deleteArgument() calls annotationService.deleteArgument', async () => {
    await comp.deleteArgument(MOCK_POSITION, { id: 30 });
    expect(annotationServiceMock.deleteArgument).toHaveBeenCalledWith('proj1', 30);
  });

  it('resolveIssue() calls annotationService.resolveIssue and reloads', async () => {
    await comp.resolveIssue(MOCK_ISSUE, MOCK_POSITION);
    expect(annotationServiceMock.resolveIssue).toHaveBeenCalledWith('proj1', 10, 20);
    expect(annotationServiceMock.getAnnotations).toHaveBeenCalledTimes(2);
  });

  it('resolveIssue() tells the host editor, and only when it worked (#486)', async () => {
    const resolved = vi.fn();
    comp.resolved.subscribe(resolved);
    await comp.resolveIssue(MOCK_ISSUE, MOCK_POSITION);
    expect(resolved).toHaveBeenCalledTimes(1);

    annotationServiceMock.resolveIssue.mockResolvedValue({ success: false, error: 'Stale.' });
    await comp.resolveIssue(MOCK_ISSUE, MOCK_POSITION);
    expect(resolved).toHaveBeenCalledTimes(1);
  });

  it('supportTone() maps support levels to app-tag tones', () => {
    expect(comp.supportTone('For')).toBe('success');
    expect(comp.supportTone('StronglyFor')).toBe('success');
    expect(comp.supportTone('Against')).toBe('danger');
    expect(comp.supportTone('StronglyAgainst')).toBe('danger');
    expect(comp.supportTone('Neutral')).toBe('neutral');
  });

  it('supportIcon() maps support levels to leading icons', () => {
    expect(comp.supportIcon('For')).toBe('pi pi-thumbs-up');
    expect(comp.supportIcon('StronglyAgainst')).toBe('pi pi-thumbs-down');
    expect(comp.supportIcon('Neutral')).toBe('pi pi-minus-circle');
  });

  it('formatSupportLevel() returns label from SUPPORT_LEVEL_OPTIONS', () => {
    expect(comp.formatSupportLevel('StronglyFor')).toBe('Strongly For');
    expect(comp.formatSupportLevel('For')).toBe('For');
    expect(comp.formatSupportLevel('UnknownLevel')).toBe('UnknownLevel');
  });

  it('resolveLabel() returns correct label for known position types', () => {
    expect(comp.resolveLabel('AddWordToDictionaryPosition')).toBe('Add to Dictionary');
    expect(comp.resolveLabel('ChangeSpellingPosition')).toBe('Fix Spelling');
    expect(comp.resolveLabel('RewriteNamePosition')).toBe('Rewrite');
    expect(comp.resolveLabel('MergeStepsPosition')).toBe('Merge');
    expect(comp.resolveLabel('MergeAllStepsPosition')).toBe('Merge all'); // #613
    expect(comp.resolveLabel('SetStepActorPosition')).toBe('Set Actor');
    expect(comp.resolveLabel('AddActorToUseCasePosition')).toBe('Add to Use Case');
    expect(comp.resolveLabel('ApplyDomainOptionPosition')).toBe('Choose');
    expect(comp.resolveLabel('UseDomainStepsPosition')).toBe('Use'); // #581
    expect(comp.resolveLabel('AddActorPosition')).toBe('Add as Actor');
    expect(comp.resolveLabel('AddGlossaryTermPosition')).toBe('Add to Glossary');
    expect(comp.resolveLabel('IgnorePosition')).toBe('Ignore');
    expect(comp.resolveLabel('Position')).toBe('Resolve');
    expect(comp.resolveLabel('UnknownPosition')).toBe('Resolve');
  });

  it('savePosition() shows the required error and calls nothing when text is blank', async () => {
    comp.positionForm.controls.text.setValue('   ');
    await comp.savePosition(MOCK_ISSUE);
    expect(annotationServiceMock.addPosition).not.toHaveBeenCalled();
    expect(comp.positionForm.controls.text.invalid).toBe(true);
    expect(comp.positionForm.controls.text.touched).toBe(true);
  });

  it('saveArgument() shows the required error and calls nothing when text is blank', async () => {
    comp.argumentForm.controls.text.setValue('   ');
    await comp.saveArgument(MOCK_POSITION);
    expect(annotationServiceMock.addArgument).not.toHaveBeenCalled();
    expect(comp.argumentForm.controls.text.invalid).toBe(true);
    expect(comp.argumentForm.controls.text.touched).toBe(true);
  });

  it('resolveIssue() does nothing when entityId is null', async () => {
    fixture.componentRef.setInput('entityId', null);
    fixture.detectChanges();
    await flush();
    await comp.resolveIssue(MOCK_ISSUE, MOCK_POSITION);
    expect(annotationServiceMock.resolveIssue).not.toHaveBeenCalled();
  });

  it('toggleIssue() collapses and expands a single issue body (#226)', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue({
      notes: [],
      issues: [{ ...MOCK_ISSUE, positions: [MOCK_POSITION] }]
    });
    comp.reload();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(comp.isCollapsed(10)).toBe(false);
    expect(el.querySelector('[data-testid="annotation-position"]')).not.toBeNull();

    comp.toggleIssue(10);
    fixture.detectChanges();
    expect(comp.isCollapsed(10)).toBe(true);
    // body hidden, but the issue row itself still shows
    expect(el.querySelector('[data-testid="annotation-position"]')).toBeNull();
    expect(el.textContent).toContain('An issue');

    comp.toggleIssue(10);
    fixture.detectChanges();
    expect(comp.isCollapsed(10)).toBe(false);
    expect(el.querySelector('[data-testid="annotation-position"]')).not.toBeNull();
  });

  it('toggleAll() collapses every issue then expands them (#226)', async () => {
    annotationServiceMock.getAnnotations.mockResolvedValue({
      notes: [],
      issues: [
        { ...MOCK_ISSUE, id: 10, positions: [MOCK_POSITION] },
        { ...MOCK_ISSUE, id: 11, text: 'Second issue', positions: [{ ...MOCK_POSITION, id: 21 }] }
      ]
    });
    comp.reload();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(comp.allIssuesCollapsed()).toBe(false);
    expect(el.querySelectorAll('[data-testid="annotation-position"]').length).toBe(2);

    comp.toggleAll();
    fixture.detectChanges();
    expect(comp.allIssuesCollapsed()).toBe(true);
    expect(comp.isCollapsed(10)).toBe(true);
    expect(comp.isCollapsed(11)).toBe(true);
    expect(el.querySelectorAll('[data-testid="annotation-position"]').length).toBe(0);

    comp.toggleAll();
    fixture.detectChanges();
    expect(comp.allIssuesCollapsed()).toBe(false);
    expect(el.querySelectorAll('[data-testid="annotation-position"]').length).toBe(2);
  });

  it('collapse-all button is absent and allIssuesCollapsed() false with no issues (#226)', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(comp.allIssuesCollapsed()).toBe(false);
    expect(el.querySelector('[data-testid="annotation-collapse-all"]')).toBeNull();
  });
});
