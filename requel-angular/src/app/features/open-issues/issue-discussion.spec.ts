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
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnnotationService } from '../../core/annotation.service';
import { PermissionService } from '../../core/permission.service';
import { StakeholderService } from '../../core/stakeholder.service';
import { IssueDto } from '../../models/annotation';
import { OpenIssueDto } from '../../models/open-issue';
import { IssueDiscussionComponent } from './issue-discussion';

const ROW: OpenIssueDto = { issueId: 1, issueText: 'Who qualifies?', mustBeResolved: true, severity: 'HIGH',
  entityType: 'Goal', entityId: 10, entityName: 'Keep fares accessible', entityKey: 'GO-7Q2K9M' };

const ISSUE: IssueDto = { id: 1, version: 0, text: 'Who qualifies?', mustBeResolved: true, severity: 'HIGH', resolved: false,
  resolvedBy: null, resolvedByPosition: null, createdBy: 'Maya Chen', positions: [
    { id: 2, version: 0, text: 'Check before issuing a card', createdBy: 'Maya Chen', positionType: 'Position', arguments: [
      { id: 3, version: 0, text: 'No wait at the gate.', supportLevel: 'For', createdBy: 'Nina Patel' },
      { id: 4, version: 0, text: 'Cards take a week.', supportLevel: 'StronglyAgainst', createdBy: null }] },
    { id: 5, version: 0, text: 'Check on the first tap', createdBy: null, positionType: 'Position', arguments: [] }] };

const flush = () => new Promise(r => setTimeout(r, 0));

describe('IssueDiscussionComponent (#622)', () => {
  const getAnnotations = vi.fn();

  async function show(issue: Partial<IssueDto> = {}, row: Partial<OpenIssueDto> = {}) {
    getAnnotations.mockResolvedValue({ notes: [], issues: [{ ...ISSUE, id: 8, text: 'Another' }, { ...ISSUE, ...issue }] });
    return create(row);
  }

  async function create(row: Partial<OpenIssueDto> = {}) {
    TestBed.configureTestingModule({ imports: [IssueDiscussionComponent],
      providers: [provideRouter([]), { provide: AnnotationService, useValue: { getAnnotations } },
        { provide: PermissionService, useValue: { loadForProject: () => Promise.resolve(), canEdit: () => true } },
        { provide: StakeholderService, useValue: { listStakeholders: () => Promise.resolve([]) } }] });
    const fixture = TestBed.createComponent(IssueDiscussionComponent);
    fixture.componentRef.setInput('projectName', 'P');
    fixture.componentRef.setInput('issue', { ...ROW, ...row });
    fixture.componentRef.setInput('panelId', 'panel');
    const gone = vi.fn();
    fixture.componentInstance.gone.subscribe(gone);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const texts = (id: string) => Array.from(el.querySelectorAll(`[data-testid="${id}"]`)).map(e => e.textContent!.replace(/\s+/g, ' ').trim());
    return { fixture, el, text, texts, gone };
  }

  afterEach(() => getAnnotations.mockReset());

  it('shows the issue with its id: the positions, the arguments with their stance, and who said it when known', async () => {
    const { el, texts, text } = await show();
    expect(getAnnotations).toHaveBeenCalledExactlyOnceWith('P', 'Goal', 10);
    expect(text('issue-discussion-context')).toBe('Raised by Maya Chen');
    expect(texts('issue-discussion-position')).toHaveLength(2);
    const parts = (id: string) => Array.from(el.querySelectorAll(`[data-testid="${id}"]`)).map(e =>
      Array.from(e.querySelectorAll('.kind, .rq-tag-label, .text, .author')).map(part => part.textContent!.trim()));
    expect(parts('issue-discussion-position')[1]).toEqual(['Position', 'Check on the first tap']);
    expect(parts('issue-discussion-argument'))
      .toEqual([['For', 'No wait at the gate.', 'Nina Patel'], ['Strongly Against', 'Cards take a week.']]);
  });

  it('only shows the discussion: the way to change it is the item\'s page', async () => {
    const { el } = await show();
    expect(el.querySelectorAll('button, input, textarea')).toHaveLength(0);
    const link = el.querySelector('[data-testid="issue-discussion-item-link"]')!;
    expect(link.textContent!.trim()).toBe('Open goal');
    expect(link.getAttribute('href')).toBe('/projects/P/goals/GO-7Q2K9M?tab=notes');
  });

  it('opens a project\'s issue at its annotations, and a use case\'s on its tab', async () => {
    const project = await show({}, { entityType: 'Project', entityKey: null });
    expect(project.el.querySelector('a')!.getAttribute('href')).toBe('/projects/P#annotations');
    TestBed.resetTestingModule();
    const useCase = await show({}, { entityType: 'UseCase', entityKey: null });
    expect(useCase.el.querySelector('a')!.getAttribute('href')).toBe('/projects/P/use-cases/10?tab=notes');
  });

  it('is readable without positions, and names the assistant that raised it', async () => {
    const { text } = await show({ positions: [], source: 'ASSISTANT:x', sourceName: 'Spelling', createdBy: 'assistant', stale: true });
    expect(text('issue-discussion-context')).toBe('Raised by the Spelling assistant');
    expect(text('issue-discussion-stale')).toContain('text that has since changed');
    expect(text('issue-discussion-empty')).toBe('No positions yet. Open the goal to add one or to resolve the issue.');
  });

  it('lists the other items the issue is on', async () => {
    const { el, text } = await show({ subjects: [{ type: 'Goal', id: 10, name: 'Keep fares accessible' },
      { type: 'UseCase', id: 4, name: 'Tap in' }, { type: 'Unknown', id: 6, name: null }] });
    expect(text('issue-discussion-also-on')).toBe('Also on: Tap in, Unknown #6');
    expect(el.querySelector('[data-testid="issue-discussion-also-on"] a')!.getAttribute('href')).toBe('/projects/P/use-cases/4?tab=notes');
  });

  it('says when it could not load, and loads on Retry', async () => {
    getAnnotations.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));
    const { fixture, el, text, gone } = await create();
    expect(text('issue-discussion-error')).toContain('could not be loaded');
    getAnnotations.mockResolvedValue({ notes: [], issues: [ISSUE] });
    document.body.appendChild(el);
    el.querySelector('button')!.click();
    await flush();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('[data-testid="issue-discussion"]'));
    el.remove();
    expect(text('issue-discussion-context')).toBe('Raised by Maya Chen');
    expect(gone).not.toHaveBeenCalled();
  });

  it('asks for the answer to an open-text question, with what people said about it under it (#647)', async () => {
    const answer = { id: 20, version: 0, text: 'Answer in your own words.', createdBy: null, positionType: 'AnswerDomainQuestionPosition',
      arguments: [], domainAnswer: { fills: null, item: null } };
    const aside = { ...answer, id: 21, text: 'This question doesn\'t apply to this project.', positionType: 'IgnorePosition', domainAnswer: null };
    const { fixture, el, texts, gone } = await show({ positions: [answer, aside] });
    expect(el.querySelector('app-issue-answer')).not.toBeNull();
    expect(texts('issue-discussion-position')).toEqual([]);
    const answered = vi.fn();
    fixture.componentInstance.answered.subscribe(answered);
    const form = fixture.debugElement.query(d => d.name === 'app-issue-answer').componentInstance;
    form.answered.emit('Answer saved.');
    expect(answered).toHaveBeenCalledExactlyOnceWith('Answer saved.');
    form.overtaken.emit('Too late.');
    expect(gone).toHaveBeenCalledExactlyOnceWith('Too late.');

    // what is written outlives a reload of the discussion, which another issue's doesn't
    form.text.set('Customer Oper');
    getAnnotations.mockResolvedValue({ notes: [], issues: [{ ...ISSUE, positions: [answer, { ...aside, arguments: ISSUE.positions[0].arguments }, ISSUE.positions[1]] }] });
    fixture.componentRef.setInput('issue', { ...ROW });
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    expect(fixture.componentInstance.answer()).toBe('Customer Oper');
    expect(texts('issue-discussion-position')).toHaveLength(2);
    fixture.componentRef.setInput('issue', { ...ROW, issueId: 8 });
    fixture.detectChanges();
    expect(fixture.componentInstance.answer()).toBe('');
  });

  it('reports an issue that is resolved, or not there any more', async () => {
    expect((await show({ resolved: true })).gone).toHaveBeenCalledOnce();
    TestBed.resetTestingModule();
    getAnnotations.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    expect((await create()).gone).toHaveBeenCalledOnce();
  });

  it('drops an answer that comes after another issue, or the end of the panel', async () => {
    const answers: ((value: unknown) => void)[] = [];
    getAnnotations.mockImplementation(() => new Promise(resolve => answers.push(resolve)));
    const { fixture, text, gone } = await create();
    fixture.componentRef.setInput('issue', { ...ROW, issueId: 8 });
    fixture.detectChanges();
    answers[1]({ notes: [], issues: [{ ...ISSUE, id: 8, createdBy: 'Nina Patel' }] });
    await flush();
    answers[0]({ notes: [], issues: [] });
    await flush();
    fixture.detectChanges();
    expect(text('issue-discussion-context')).toBe('Raised by Nina Patel');
    fixture.componentRef.setInput('issue', { ...ROW });
    fixture.detectChanges();
    fixture.destroy();
    answers[2]({ notes: [], issues: [] });
    await flush();
    expect(gone).not.toHaveBeenCalled();
  });
});
