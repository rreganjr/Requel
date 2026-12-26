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
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnnotationService } from '../../core/annotation.service';
import { PermissionService } from '../../core/permission.service';
import { StakeholderService } from '../../core/stakeholder.service';
import { DomainAnswerField, IssueDto } from '../../models/annotation';
import { StakeholderDto } from '../../models/stakeholder';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { IssueAnswerComponent } from './issue-answer';

const question = (fills: DomainAnswerField | null): IssueDto => ({ id: 1, version: 0, text: 'Who approves refunds?', mustBeResolved: true,
  severity: 'MEDIUM', resolved: false, resolvedBy: null, resolvedByPosition: null, createdBy: 'ron', positions: [
    { id: 2, version: 0, text: 'Answer in your own words.', createdBy: 'ron', positionType: 'AnswerDomainQuestionPosition', arguments: [],
      domainAnswer: { fills, item: null } },
    { id: 3, version: 0, text: 'This question doesn\'t apply to this project.', createdBy: 'ron', positionType: 'IgnorePosition', arguments: [] }] });

const stakeholder = (id: number, name: string, type: StakeholderDto['type'] = 'non-user'): StakeholderDto => ({ id, version: 0, name, type,
  createdBy: null, userDetails: null, nonUserDetails: type === 'user' ? null : { text: 'They answer the phones.' }, entityKey: `SH-00000${id}` });

const ok = { success: true, entity: null, entityType: null, violations: null, error: null };
const refusal = (field: string, message: string) => ({ success: false, entity: null, entityType: null, status: 422, error: 'Validation failed',
  violations: [{ field, message: `validation failed: ${message}` }] });

/** #647: the answer to a domain's open-text question, under its row on Open Issues. */
describe('IssueAnswerComponent', () => {
  const answerQuestion = vi.fn();
  const listStakeholders = vi.fn();

  async function show(fills: DomainAnswerField | null, permitted = ['Annotation', 'Stakeholder']) {
    TestBed.configureTestingModule({ imports: [IssueAnswerComponent], providers: [provideRouter([]),
      { provide: AnnotationService, useValue: { answerQuestion } },
      { provide: StakeholderService, useValue: { listStakeholders } },
      { provide: PermissionService, useValue: { loadForProject: () => Promise.resolve(), canEdit: (type: string) => permitted.includes(type) } }] });
    const fixture = TestBed.createComponent(IssueAnswerComponent);
    const text = signal('');
    fixture.componentRef.setInput('projectName', 'P');
    fixture.componentRef.setInput('issue', question(fills));
    fixture.componentRef.setInput('text', '');
    const said = { answered: vi.fn(), overtaken: vi.fn() };
    fixture.componentInstance.text.subscribe(value => text.set(value));
    fixture.componentInstance.answered.subscribe(said.answered);
    fixture.componentInstance.overtaken.subscribe(said.overtaken);
    const settle = async () => {
      for (let i = 0; i < 3; i++) { fixture.detectChanges(); await fixture.whenStable(); await new Promise(r => setTimeout(r)); }
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const at = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const words = (id: string) => at(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const button = (id: string) => at(id)?.querySelector('button') ?? null;
    const write = async (value: string) => {
      const input = at('issue-answer-text') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const click = async (id: string) => { button(id)!.click(); await settle(); };
    return { el, at, words, button, write, click, settle, said, text };
  }

  beforeEach(() => {
    answerQuestion.mockReset().mockResolvedValue(ok);
    listStakeholders.mockReset().mockResolvedValue([stakeholder(4, 'Customer Operations'), stakeholder(5, 'Dana Reed [dana]', 'user')]);
  });

  it('keeps an answer that fills nothing', async () => {
    const { el, at, button, write, click, said, text } = await show(null);
    expect(at('issue-answer-text')!.tagName).toBe('TEXTAREA');
    expect(at('issue-answer-review')).toBeNull();
    expect(at('issue-answer-save-only')).toBeNull();
    expect(button('issue-answer-save')!.disabled).toBe(true);
    expect(listStakeholders).not.toHaveBeenCalled();
    await write('  Made to order.\nNothing in stock. ');
    expect(text(), 'the panel has it as typed').toBe('  Made to order.\nNothing in stock. ');
    await expectNoAxeViolations(el);
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'Made to order.\nNothing in stock.', null);
    expect(said.answered).toHaveBeenCalledExactlyOnceWith('Answer saved.');
  });

  it('shows the stakeholder an answer names before it adds it', async () => {
    const { el, at, words, write, click, said } = await show('STAKEHOLDER_NAME');
    expect(at('issue-answer-text')!.tagName).toBe('INPUT');
    expect(words('issue-answer-review')).toContain('Your answer is the name of a new stakeholder.');
    await write('Finance Team');
    expect(words('issue-answer-new')).toBe('Finance Team');
    expect(words('issue-answer-review')).toContain('Stakeholder without an account');
    expect(words('issue-answer-save')).toBe('Save answer & add stakeholder');
    await expectNoAxeViolations(el);
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'Finance Team', 'ADD');
    expect(said.answered).toHaveBeenCalledExactlyOnceWith('Answer saved, and the stakeholder “Finance Team” added.');
  });

  it('keeps the answer only when that is asked for', async () => {
    const { write, click, said } = await show('STAKEHOLDER_NAME');
    await write('Nobody yet');
    await click('issue-answer-save-only');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'Nobody yet', null);
    expect(said.answered).toHaveBeenCalledExactlyOnceWith('Answer saved.');
  });

  it('offers the stakeholder that is there instead of a second, but not a user of that name', async () => {
    const { el, at, words, write, click, said } = await show('STAKEHOLDER_NAME');
    await write('Dana Reed [dana]');
    expect(words('issue-answer-save')).toBe('Save answer & add stakeholder');
    await write(' customer operátions');
    expect(words('issue-answer-review')).toContain('The project has this stakeholder');
    expect(words('issue-answer-review')).toContain('They answer the phones.');
    expect(at('issue-answer-existing')!.getAttribute('href')).toBe('/projects/P/stakeholders/SH-000004');
    expect(words('issue-answer-save')).toBe('Save answer & link stakeholder');
    await expectNoAxeViolations(el);
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'customer operátions', 'LINK');
    expect(said.answered).toHaveBeenCalledExactlyOnceWith('Answer saved and linked to the stakeholder “Customer Operations”.');
  });

  it('does not offer the stakeholder without the permission, or the form without the other', async () => {
    const { at, words, write, click } = await show('STAKEHOLDER_NAME', ['Annotation']);
    expect(at('issue-answer-review')).toBeNull();
    expect(words('issue-answer-save')).toBe('Save answer');
    await write('Finance Team');
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'Finance Team', null);
    TestBed.resetTestingModule();
    const reader = await show('STAKEHOLDER_NAME', ['Stakeholder']);
    expect(reader.at('issue-answer')).toBeNull();
    expect(reader.words('issue-answer-read-only')).toContain('answers this in writing');
  });

  it('says when an answer is too long for a name, and still keeps it', async () => {
    const { words, button, write } = await show('STAKEHOLDER_NAME');
    await write('x'.repeat(256));
    expect(words('issue-answer-too-long')).toContain('255 characters');
    expect(button('issue-answer-save')!.disabled).toBe(true);
    expect(button('issue-answer-save-only')!.disabled).toBe(false);
  });

  it('keeps the answer in the box when it is refused, and looks again for the stakeholder', async () => {
    const { at, words, button, write, click, said } = await show('STAKEHOLDER_NAME');
    await write('Finance Team');
    answerQuestion.mockResolvedValueOnce(refusal('answerItem', 'The project already has a stakeholder named "Finance Team".'));
    listStakeholders.mockResolvedValue([stakeholder(6, 'Finance Team')]);
    await click('issue-answer-save');
    expect(words('issue-answer-error')).toContain('The project already has a stakeholder named "Finance Team".');
    expect((at('issue-answer-text') as HTMLInputElement).value).toBe('Finance Team');
    expect(words('issue-answer-save')).toBe('Save answer & link stakeholder');
    expect(button('issue-answer-save')!.disabled).toBe(false);
    expect(said.answered).not.toHaveBeenCalled();
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenLastCalledWith('P', 1, 2, 'Finance Team', 'LINK');
    expect(at('issue-answer-error')).toBeNull();
  });

  it('gives way when someone else answered', async () => {
    const { write, click, said } = await show(null);
    await write('Made to order');
    answerQuestion.mockResolvedValueOnce(refusal('issueId', 'This question was answered since: "Fast delivery".'));
    await click('issue-answer-save');
    expect(said.overtaken).toHaveBeenCalledExactlyOnceWith('This question was answered since: "Fast delivery".');
    answerQuestion.mockResolvedValueOnce({ ...ok, success: false, status: 404, error: 'Issue not found: 1' });
    await click('issue-answer-save');
    expect(said.overtaken).toHaveBeenLastCalledWith('That question is no longer in the project.');
  });

  it('sends an answer once, however often it is submitted', async () => {
    const { at, button, write, settle } = await show(null);
    await write('Made to order');
    let finish!: (value: unknown) => void;
    answerQuestion.mockReturnValue(new Promise(resolve => finish = resolve));
    const form = at('issue-answer') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    form.dispatchEvent(new Event('submit'));
    await settle();
    expect(button('issue-answer-save')!.disabled).toBe(true);
    finish(ok);
    await settle();
    form.dispatchEvent(new Event('submit'));
    expect(answerQuestion).toHaveBeenCalledOnce();
  });

  it('can be answered when the stakeholders cannot be read', async () => {
    listStakeholders.mockRejectedValue(new Error('no'));
    const { write, click } = await show('STAKEHOLDER_NAME');
    await write('Customer Operations');
    await click('issue-answer-save');
    expect(answerQuestion).toHaveBeenCalledExactlyOnceWith('P', 1, 2, 'Customer Operations', 'ADD');
  });
});
