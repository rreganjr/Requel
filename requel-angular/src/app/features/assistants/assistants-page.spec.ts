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
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AssistantDefinitionsService } from '../../core/assistant-definitions.service';
import { PermissionService } from '../../core/permission.service';
import { ProjectAssistantsService } from '../../core/project-assistants.service';
import { MessageService } from '@openng/optimus-ui/api';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';
import { projectRoutes } from '../projects/projects.routes';
import { AssistantsPageComponent } from './assistants-page';
import { assistants, definition, override, settle } from './testing/fixtures';

describe('AssistantsPageComponent (#638)', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let definitions: Record<string, ReturnType<typeof vi.fn>>;
  let permissions: { loadForProject: ReturnType<typeof vi.fn>; canEdit: (type: string) => boolean };
  let may: Set<string>;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    harness = undefined!;
    may = new Set(['Project', 'Annotation', 'AssistantDefinition']);
    service = {
      list: vi.fn().mockImplementation(async () => assistants()),
      setEnabled: vi.fn().mockResolvedValue({ success: true }),
      analyzeProject: vi.fn().mockResolvedValue({ success: true }),
      dataHandling: vi.fn().mockImplementation(async () => ({ externalProviderAllowed: false,
        redaction: { credentials: true, email: true, phone: false, ssn: true, card: true, badge: true } })),
      setDataHandling: vi.fn().mockResolvedValue({ success: true }),
    };
    definitions = { list: vi.fn().mockImplementation(async () => [definition(), override()]) };
    permissions = { loadForProject: vi.fn().mockResolvedValue(undefined), canEdit: type => may.has(type) };
    TestBed.configureTestingModule({ providers: [
      provideRouter(projectRoutes),
      { provide: ProjectAssistantsService, useValue: service },
      { provide: AssistantDefinitionsService, useValue: definitions },
      { provide: PermissionService, useValue: permissions },
      { provide: MessageService, useValue: { add: vi.fn() } },
    ] });
  });

  async function open(url = '/projects/Harbor%20Transit/assistants') {
    harness ??= await RouterTestingHarness.create();
    await harness.navigateByUrl(url, AssistantsPageComponent);
    await shown();
  }
  async function shown() {
    for (let i = 0; i < 3; i++) {
      await settle();
      harness.detectChanges();
    }
  }
  const at = (testid: string) => harness.routeNativeElement!.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const texts = (selector: string) => [...harness.routeNativeElement!.querySelectorAll(selector)].map(e => e.textContent!.trim());
  const switchOf = (testid: string) => at(testid)!.querySelector('input') as HTMLInputElement;

  describe('tabs', () => {
    it('open on the checks, each with a link of its own', async () => {
      await open();
      expect(texts('.rq-tabs a')).toEqual(['Project checks', 'AI definitions', 'Data handling']);
      expect(at('assistants-tab-checks')!.getAttribute('aria-current')).toBe('page');
      expect(at('assistants-tab-checks')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/assistants');
      expect(at('assistants-tab-definitions')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/assistants?tab=definitions');
      expect(at('assistants-tab-data-handling')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/assistants?tab=data-handling');
      await expectNoAxeViolations(harness.routeNativeElement!);
    });

    it('drop what the definitions list was filtered by when another is opened', async () => {
      await open('/projects/P/assistants?tab=definitions&q=goal&kind=REVIEW');
      expect(at('assistants-tab-checks')!.getAttribute('href')).toBe('/projects/P/assistants');
    });

    it('leave AI definitions out for someone who may not read them, and its link says so', async () => {
      may.delete('AssistantDefinition');
      await open();
      expect(at('assistants-tab-definitions')).toBeNull();
      await open('/projects/P/assistants?tab=definitions');
      expect(at('definitions-forbidden')).not.toBeNull();
      expect(at('definitions-new')).toBeNull();
      expect(definitions['list']).not.toHaveBeenCalled();
    });

    it('keep the old address of the definitions list working, filters and all', async () => {
      await open('/projects/Harbor%20Transit/definitions?q=goal');
      expect(TestBed.inject(Router).url).toBe('/projects/Harbor%20Transit/assistants?q=goal&tab=definitions');
      expect(texts('[data-testid="definition-row"] .rq-item-link')).toEqual(['AI goal review']);
    });

    it('leave each definition\'s own address, and the one for a new definition, alone', async () => {
      const router = TestBed.inject(Router);
      definitions['get'] = vi.fn().mockResolvedValue({ definition: definition(), bundled: null, revertsTo: null });
      harness = await RouterTestingHarness.create();
      for (const url of ['/projects/P/definitions/ai-review-goal?view=compare', '/projects/P/definitions/new']) {
        await harness.navigateByUrl(url);
        expect(router.url).toBe(url);
      }
    });
  });

  describe('Project checks', () => {
    it('says what each automatic check does and whether it is on, apart from what runs on demand', async () => {
      await open();
      expect(texts('[data-testid="automatic-checks"] label')).toEqual(['Spelling', 'Vague words', 'Complex sentences']);
      expect(texts('[data-testid="automatic-checks"] .description')[0]).toBe('About Spelling.');
      expect(texts('[data-testid="automatic-checks"] .value')).toEqual(['On', 'On', 'Off']);
      expect(texts('[data-testid="on-demand-reviews"] label')).toEqual(['AI goal review', 'Terminology']);
      expect(texts('[data-testid="on-demand-corpus"] label')).toEqual(['AI consistency review']);
      expect(at('assistants-open-issues')!.getAttribute('href')).toBe('/projects/Harbor%20Transit/open-issues');
    });

    it('opens and closes an on-demand group from its heading', async () => {
      await open();
      const button = at('on-demand-reviews-open')!;
      const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
      expect(panel.hidden).toBe(true);
      button.click();
      await shown();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(panel.hidden).toBe(false);
      button.click();
      await shown();
      expect(panel.hidden).toBe(true);
    });

    it('switches a check at once and says that it was saved', async () => {
      let answer!: (result: unknown) => void;
      service['setEnabled'].mockReturnValue(new Promise(resolve => answer = resolve));
      await open();
      switchOf('assistant-toggle-legacy-lexical').click();
      await shown();
      expect(service['setEnabled']).toHaveBeenCalledWith('Harbor Transit', 'legacy-lexical', false);
      expect(at('assistant-toggle-legacy-lexical-state')!.textContent).toBe('Saving…');
      // Another one can be switched meanwhile.
      service['setEnabled'].mockResolvedValue({ success: true });
      switchOf('assistant-toggle-legacy-lexical-vague-word').click();
      await shown();
      expect(at('assistant-toggle-legacy-lexical-vague-word-state')!.textContent).toBe('Saved');
      expect(at('assistant-toggle-legacy-lexical-state')!.textContent).toBe('Saving…');
      answer({ success: true });
      await shown();
      expect(at('assistant-toggle-legacy-lexical-state')!.textContent).toBe('Saved');
      expect(texts('[data-testid="automatic-checks"] .value')).toEqual(['Off', 'Off', 'Off']);
    });

    it('puts a check back when the change is refused or fails, and it can be tried again', async () => {
      service['setEnabled'].mockResolvedValueOnce({ success: false, error: 'Not allowed' }).mockRejectedValueOnce(new Error('down'));
      await open();
      switchOf('assistant-toggle-legacy-lexical').click();
      await shown();
      expect(at('assistant-toggle-legacy-lexical-error')!.textContent).toBe('Not allowed');
      expect(switchOf('assistant-toggle-legacy-lexical').checked).toBe(true);
      switchOf('assistant-toggle-legacy-lexical').click();
      await shown();
      expect(at('assistant-toggle-legacy-lexical-error')!.textContent).toBe("Couldn't switch Spelling off. Try again.");
      switchOf('assistant-toggle-legacy-lexical').click();
      await shown();
      expect(at('assistant-toggle-legacy-lexical-error')).toBeNull();
      expect(switchOf('assistant-toggle-legacy-lexical').checked).toBe(false);
    });

    it('is read-only without Project[Edit], and offers no re-run without Annotation[Edit]', async () => {
      may.clear();
      await open();
      const inputs = [...harness.routeNativeElement!.querySelectorAll<HTMLInputElement>('p-toggleswitch input')];
      expect(inputs).toHaveLength(6);
      expect(inputs.every(input => input.disabled)).toBe(true);
      expect(at('assistants-rerun')).toBeNull();
      harness.fixture.debugElement.query(d => d.name === 'app-project-checks').componentInstance.toggle(assistants()[0], false);
      expect(service['setEnabled']).not.toHaveBeenCalled();
    });

    it('says when the checks could not be loaded, and tries again', async () => {
      service['list'].mockRejectedValueOnce(new Error('down'));
      await open();
      expect(at('assistants-rerun')).toBeNull();
      at('assistants-load-error')!.querySelector('button')!.click();
      await shown();
      expect(at('automatic-checks')).not.toBeNull();
      expect(at('assistants-rerun')).not.toBeNull();
    });

    it('says when the server has none', async () => {
      service['list'].mockResolvedValue([]);
      await open();
      expect(at('automatic-none')).not.toBeNull();
      expect(at('assistants-rerun')).toBeNull();
      expect(texts('.none')).toHaveLength(3);
    });
  });

  describe('Re-run checks', () => {
    const inDialog = (testid: string) => getOpenDialog()!.querySelector<HTMLElement>(`[data-testid="${testid}"]`)!;
    const box = (id: string) => inDialog(`rerun-${id}`).querySelector('input') as HTMLInputElement;
    const chosen = () => [...getOpenDialog()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(i => i.checked);
    const submit = () => inDialog('rerun-submit').querySelector('button')!;

    async function openDialog() {
      await open();
      at('assistants-rerun')!.querySelector('button')!.focus();
      at('assistants-rerun')!.querySelector('button')!.click();
      await shown();
    }

    it('starts with what the project has on, beside each default', async () => {
      await openDialog();
      expect(chosen()).toEqual([true, true, false]);
      expect(['legacy-lexical', 'legacy-lexical-vague-word', 'legacy-lexical-complexity']
        .map(id => inDialog(`rerun-default-${id}`).textContent!.trim())).toEqual(['On', 'On', 'Off']);
      expect(submit().textContent).toContain('Run 2 checks');
      await expectNoAxeViolations(getOpenDialog()!);
    });

    it('runs just the chosen ones, one that is off included, and leaves the settings alone', async () => {
      await openDialog();
      box('legacy-lexical-vague-word').click();
      box('legacy-lexical').click();
      box('legacy-lexical-complexity').click();
      await shown();
      expect(submit().textContent).toContain('Run 1 check');
      submit().click();
      await shown();
      expect(service['analyzeProject']).toHaveBeenCalledWith('Harbor Transit', ['legacy-lexical-complexity']);
      expect(getOpenDialog()).toBeNull();
      expect(at('assistants-status')!.textContent).toBe('1 check is running. Findings appear in Open Issues as items finish.');
      expect(texts('[data-testid="automatic-checks"] .value')).toEqual(['On', 'On', 'Off']);
      expect(service['setEnabled']).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(at('assistants-rerun')!.querySelector('button'));
    });

    it('needs one, and goes back to the defaults', async () => {
      await openDialog();
      box('legacy-lexical').click();
      box('legacy-lexical-vague-word').click();
      await shown();
      expect(submit().disabled).toBe(true);
      inDialog('rerun-reset').click();
      await shown();
      expect(chosen()).toEqual([true, true, false]);
      expect(submit().disabled).toBe(false);
    });

    it('can run a check when the project has them all off', async () => {
      service['list'].mockResolvedValue(assistants().map(a => ({ ...a, enabled: false })));
      await openDialog();
      expect(chosen()).toEqual([false, false, false]);
      expect(submit().disabled).toBe(true);
      box('legacy-lexical').click();
      await shown();
      submit().click();
      await shown();
      expect(service['analyzeProject']).toHaveBeenCalledWith('Harbor Transit', ['legacy-lexical']);
    });

    it('takes one request at a time, and keeps the choice when it is refused', async () => {
      let answer!: (result: unknown) => void;
      service['analyzeProject'].mockReturnValueOnce(new Promise(resolve => answer = resolve));
      await openDialog();
      box('legacy-lexical-vague-word').click();
      await shown();
      const form = inDialog('rerun-dialog');
      form.dispatchEvent(new Event('submit'));
      form.dispatchEvent(new Event('submit'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await shown();
      expect(service['analyzeProject']).toHaveBeenCalledTimes(1);
      answer({ success: false, error: 'Validation failed', violations: [{ field: 'assistantIds', message: 'No such check.' }] });
      await shown();
      expect(inDialog('rerun-error').textContent).toContain('No such check.');
      expect(chosen()).toEqual([true, false, false]);
      service['analyzeProject'].mockRejectedValueOnce(new Error('down'));
      submit().click();
      await shown();
      expect(inDialog('rerun-error').textContent).toContain("Couldn't start the checks. Try again.");
      submit().click();
      await shown();
      expect(getOpenDialog()).toBeNull();
    });

    it('closes with Escape or Cancel without running anything', async () => {
      await openDialog();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await shown();
      expect(getOpenDialog()).toBeNull();
      at('assistants-rerun')!.querySelector('button')!.click();
      await shown();
      inDialog('rerun-cancel').querySelector('button')!.click();
      await shown();
      expect(getOpenDialog()).toBeNull();
      expect(service['analyzeProject']).not.toHaveBeenCalled();
    });
  });

  describe('Data handling', () => {
    const url = '/projects/Harbor%20Transit/assistants?tab=data-handling';

    it('shows where text can go apart from what is masked', async () => {
      await open(url);
      expect(texts('[data-testid="data-handling"] label')).toEqual(['Allow external AI providers']);
      expect(at('data-handling-rule')!.textContent).toContain('Remote AI requests are blocked for Harbor Transit.');
      expect(texts('section:last-of-type label')).toEqual(['Credentials', 'Email addresses', 'Phone numbers',
        'US Social Security numbers', 'Payment card numbers', 'badge']);
      expect(texts('section:last-of-type .value')).toEqual(['On', 'On', 'Off', 'On', 'On', 'On']);
      await expectNoAxeViolations(harness.routeNativeElement!);
    });

    it('changes one setting and leaves the others', async () => {
      await open(url);
      switchOf('data-handling-toggle-egress.external').click();
      switchOf('data-handling-toggle-redaction.phone').click();
      await shown();
      expect(service['setDataHandling'].mock.calls).toEqual([['Harbor Transit', 'egress.external', true],
        ['Harbor Transit', 'redaction.phone', true]]);
      expect(at('data-handling-rule')!.textContent).toContain('Remote AI requests are allowed for Harbor Transit');
      expect(texts('.value')).toEqual(['On', 'On', 'On', 'On', 'On', 'On', 'On']);
    });

    it('shows what is saved after a change is refused', async () => {
      service['setDataHandling'].mockResolvedValue({ success: false, error: null });
      await open(url);
      switchOf('data-handling-toggle-egress.external').click();
      await shown();
      expect(switchOf('data-handling-toggle-egress.external').checked).toBe(false);
      expect(at('data-handling-rule')!.textContent).toContain('blocked');
      expect(at('data-handling-toggle-egress.external-error')!.textContent)
        .toBe('Couldn\'t switch "Allow external AI providers" on. Try again.');
    });

    it('says when the settings could not be loaded, showing none as off, and tries again', async () => {
      service['dataHandling'].mockRejectedValueOnce(new Error('down'));
      await open(url);
      expect(at('data-handling')).toBeNull();
      at('data-handling-load-error')!.querySelector('button')!.click();
      await shown();
      expect(at('data-handling')).not.toBeNull();
    });

    it('is read-only without Project[Edit]', async () => {
      may.delete('Project');
      await open(url);
      expect([...harness.routeNativeElement!.querySelectorAll<HTMLInputElement>('p-toggleswitch input')].every(i => i.disabled)).toBe(true);
    });
  });

  it('shows what became of a change made before another tab was opened', async () => {
    let answer!: (result: unknown) => void;
    service['setDataHandling'].mockReturnValue(new Promise(resolve => answer = resolve));
    await open('/projects/P/assistants?tab=data-handling');
    switchOf('data-handling-toggle-egress.external').click();
    await shown();
    await harness.navigateByUrl('/projects/P/assistants');
    await shown();
    expect(at('data-handling')!.closest('[hidden]')).not.toBeNull();
    answer({ success: false, error: 'Not allowed' });
    await shown();
    await harness.navigateByUrl('/projects/P/assistants?tab=data-handling');
    await shown();
    expect(at('data-handling')!.closest('[hidden]')).toBeNull();
    expect(at('data-handling-toggle-egress.external-error')!.textContent).toBe('Not allowed');
    expect(service['dataHandling']).toHaveBeenCalledTimes(1);
  });

  it('starts again for another project, and stays read-only when the permissions fail to load', async () => {
    permissions.loadForProject.mockRejectedValue(new Error('down'));
    may.clear();
    await open('/projects/A/assistants');
    await harness.navigateByUrl('/projects/B/assistants');
    await shown();
    expect(service['list'].mock.calls).toEqual([['A'], ['B']]);
    expect(at('assistants-back')!.getAttribute('href')).toBe('/projects/B');
  });
});
