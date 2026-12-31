import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { AnnouncerService } from '../../core/announcer.service';
import { ScenarioService } from '../../core/scenario.service';
import { ScenarioDto, StepSummaryDto } from '../../models/scenario';
import { actorRoleChoices } from '../../shared/actor-role';
import { expectNoAxeViolations, getOpenDialog } from '../../shared/testing/a11y';
import { UseCaseReturn } from '../../shared/use-case-return';
import { ScenarioSequenceComponent } from './scenario-sequence';
import { SequenceRow, isSaved, linkedRow, newRow, rowsOf, stepInputs } from './step-sequence';

const flush = () => new Promise(r => setTimeout(r, 0));

const SCENARIO = {
  id: 15, version: 3, name: 'Pay with a balance', entityKey: 'SC-PAY001', scenarioType: 'Primary', text: null, primaryActorName: 'Rider',
  steps: [
    { id: 1, name: 'taps the card', text: 'On the reader.', scenarioType: 'Primary', isScenario: false, entityKey: 'SP-TAP001', actorRole: 'PRIMARY_ACTOR' },
    { id: 2, name: 'checks the balance', text: null, scenarioType: 'Primary', isScenario: false, entityKey: 'SP-CHK002', actorRole: 'SYSTEM',
      openIssues: 2, highestOpenSeverity: 'High' },
    { id: 3, name: 'The gate opens', text: null, scenarioType: 'Primary', isScenario: false, entityKey: 'SP-GAT003' },
    { id: 9, name: 'Add money', text: null, scenarioType: 'Alternative', isScenario: true, entityKey: 'SC-ADD009', openIssues: 1 },
  ],
} as unknown as ScenarioDto;

const step = (id: number, name: string, usedIn: number, more: Partial<StepSummaryDto> = {}): StepSummaryDto =>
  ({ id, name, usedIn, openIssues: 0, scenarioType: 'Primary', ...more });
/** Step 2 is also used by two other scenarios; 40 and 41 are in others only. */
const STEPS = [
  step(1, 'taps the card', 1), step(2, 'checks the balance', 3, { usedInNames: ['Pay with a balance', 'Pay <b>cash</b>', 'Pay by phone'] }),
  step(3, 'The gate opens', 1),
  step(40, 'shows the fare', 2, { entityKey: 'SP-FAR040', actorRole: 'SYSTEM', displayName: 'The system shows the fare', usedInNames: ['Pay cash', 'Pay by phone'] }),
  step(41, 'prints a receipt', 4, { usedInNames: ['Pay cash', 'Pay by phone', 'Refund', 'Transfer'], displayName: 'prints a receipt' }),
];
const USED_IN = [{ entityType: 'Scenario', id: 15, name: 'Pay with a balance' }, { entityType: 'Scenario', id: 16, name: 'Pay <b>cash</b>', entityKey: 'SC-CSH016' },
  { entityType: 'Scenario', id: 17, name: 'Pay by phone' }];

/** Step 2 as its own page reads it. */
const CHECK = { id: 2, name: 'checks the balance', text: null, scenarioType: 'Primary', actorRole: 'SYSTEM', usedIn: USED_IN };

@Component({
  standalone: true,
  imports: [ScenarioSequenceComponent],
  template: `<app-scenario-sequence projectName="proj1" [scenarioName]="scenario()?.name ?? 'New one'" [scenario]="scenario()" [(rows)]="rows"
    [dirty]="dirty()" [canEdit]="canEdit()" [roleChoices]="roles" [opened]="opened()" [from]="from()" [heading]="heading()"
    (reload)="reloads = reloads + 1" />`,
})
class HostComponent {
  readonly scenario = signal<ScenarioDto | null>(SCENARIO);
  readonly rows = signal<readonly SequenceRow[]>(rowsOf(SCENARIO.steps));
  readonly dirty = () => !isSaved(this.rows(), rowsOf(this.scenario()?.steps));
  readonly canEdit = signal(true);
  readonly opened = signal<string | null>(null);
  readonly from = signal<UseCaseReturn | null>(null);
  readonly heading = signal(true);
  readonly roles = actorRoleChoices(['Clerk'], 'Rider');
  readonly sequence = viewChild.required(ScenarioSequenceComponent);
  reloads = 0;
}

describe('ScenarioSequenceComponent (#628)', () => {
  let service: Record<'listSteps' | 'listScenarios' | 'getStep', ReturnType<typeof vi.fn>>;
  let confirm: ReturnType<typeof vi.fn>;
  let announce: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const q = (id: string, root: ParentNode = document) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  const text = (e: Element | null | undefined) => e?.textContent?.replace(/\s+/g, ' ').trim();
  const rowAt = (n: number) => all('scenario-step-row')[n - 1];
  const names = () => host.rows().map(r => r.content.name);
  const button = (id: string, root: ParentNode = document) => {
    const e = q(id, root)!;
    return e.matches('button') ? e as HTMLButtonElement : e.querySelector('button')!;
  };

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await flush();
    }
    fixture.detectChanges();
  }

  const click = async (id: string, root: ParentNode = document) => {
    button(id, root).click();
    await settle();
  };

  async function type(id: string, value: string): Promise<void> {
    const input = q(id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  /** The row's menu, as it is built when it opens; run by label. */
  function menu(n: number) {
    host.sequence().openMenu(host.rows()[n - 1], n - 1, new Event('click'), { toggle: vi.fn() } as never);
    const items = host.sequence().menuItems.filter(i => !i.separator);
    return {
      labels: items.map(i => (i.disabled ? '(' + i.label + ')' : i.label)),
      run: async (label: string) => {
        items.find(i => i.label === label)!.command!({} as never);
        await settle();
      },
    };
  }

  async function render(prepare: () => void = () => undefined): Promise<void> {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    prepare();
    document.body.appendChild(fixture.nativeElement);
    await settle();
  }

  beforeEach(() => {
    service = {
      listSteps: vi.fn().mockResolvedValue(STEPS),
      listScenarios: vi.fn().mockResolvedValue([{ id: 15, name: 'Pay with a balance' }, { id: 9, name: 'Add money' }, { id: 20, name: 'Refund' }]),
      getStep: vi.fn().mockResolvedValue(CHECK),
    };
    confirm = vi.fn();
    announce = vi.fn();
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([]), { provide: ScenarioService, useValue: service }, { provide: ConfirmationService, useValue: { confirm } },
        { provide: AnnouncerService, useValue: { announce } }],
    });
  });

  afterEach(() => {
    fixture.destroy();
    document.body.innerHTML = '';
  });

  it('lists who does each step, what it says, its key and its open issues, and how many scenarios share it', async () => {
    await render();
    expect(all('scenario-step-row').map(r => [text(q('scenario-step-actor', r)), text(q('scenario-step-name', r) ?? q('scenario-step-link', r))])).toEqual([
      ['Rider', 'Taps the card'], ['The system', 'Checks the balance'], [undefined, 'The gate opens'], [undefined, 'Add money']]);
    expect(text(q('scenario-step-key', rowAt(1)))).toBe('SP-TAP001');
    expect(all('scenario-step-shared')).toHaveLength(1);
    expect(text(q('scenario-step-shared', rowAt(2)))).toBe('Shared · 3 scenarios');
    const issues = q('scenario-step-issues', rowAt(2))!;
    expect(issues.getAttribute('aria-label')).toBe('Step 2: 2 open issues, highest High');
    expect(issues.getAttribute('href')).toBe('/projects/proj1/steps/SP-CHK002?scenario=SC-PAY001&tab=notes');
    expect(q('scenario-step-issues', rowAt(4))!.getAttribute('href')).toBe('/projects/proj1/scenarios/SC-ADD009?tab=notes');
    expect(q('scenario-step-issues', rowAt(4))!.getAttribute('aria-label')).toBe('Step 4: 1 open issue');
    expect(q('scenario-step-issues', rowAt(1))).toBeNull();
    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('the name of a step that is only here edits it; a shared one\'s doesn\'t', async () => {
    await render();
    expect(q('scenario-step-name', rowAt(1))!.tagName).toBe('BUTTON');
    expect(q('scenario-step-name', rowAt(2))!.tagName).toBe('SPAN');
    expect(q('scenario-step-link', rowAt(4))!.getAttribute('href')).toBe('/projects/proj1/scenarios/SC-ADD009');
  });

  it('someone who can\'t edit reads it: each name opens the step\'s page, and nothing can be changed', async () => {
    await render(() => host.canEdit.set(false));
    expect(q('scenario-step-name', rowAt(1))!.getAttribute('href')).toBe('/projects/proj1/steps/SP-TAP001?scenario=SC-PAY001');
    for (const id of ['scenario-add-step', 'scenario-add-sub', 'scenario-step-menu', 'scenario-step-drag-handle']) expect(q(id), id).toBeNull();
    await click('scenario-step-shared');
    expect(text(q('scenario-step-used-in'))).toBe('Pay with a balance, Pay <b>cash</b> and Pay by phone');
    expect(q('scenario-step-copy')).toBeNull();
    expect(q('scenario-step-edit-shared')).toBeNull();
    expect(service.listScenarios).not.toHaveBeenCalled();
  });

  describe('a shared step', () => {
    it('says where it is used, with a link to each scenario, and what can be done', async () => {
      await render(() => host.from.set({ useCase: 'UC-RIDE01', view: 'diagram', step: null }));
      await click('scenario-step-shared');
      expect(service.getStep).toHaveBeenCalledExactlyOnceWith('proj1', 2);
      const used = q('scenario-step-used-in')!;
      expect(text(used)).toBe('Pay with a balance, Pay <b>cash</b> and Pay by phone');
      expect([...used.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/projects/proj1/scenarios/SC-CSH016', '/projects/proj1/scenarios/17']);
      expect(q('scenario-step-edit-shared')!.getAttribute('href')).toBe('/projects/proj1/steps/SP-CHK002?scenario=SC-PAY001&useCase=UC-RIDE01&view=diagram');
      expect(q('scenario-step-shared')!.getAttribute('aria-expanded')).toBe('true');
      await expectNoAxeViolations(fixture.nativeElement);
      await click('scenario-step-shared');
      expect(q('scenario-step-use')).toBeNull();
      await click('scenario-step-shared');
      expect(service.getStep).toHaveBeenCalledTimes(1);
      // Another read of the usage keeps what is shown until it has the answer, also when it fails.
      service.listSteps.mockRejectedValueOnce(new Error('boom'));
      await host.sequence().refreshUsage();
      fixture.detectChanges();
      expect(text(q('scenario-step-used-in'))).toContain('Pay by phone');
    });

    it('can be asked again when that could not be read, and can\'t be copied before', async () => {
      service.getStep.mockRejectedValueOnce(new Error('boom'));
      await render();
      await click('scenario-step-shared');
      expect(text(q('scenario-step-use'))).toContain('Could not load the scenarios that use it.');
      expect(button('scenario-step-copy').disabled).toBe(true);
      await click('scenario-step-use-retry');
      expect(text(q('scenario-step-used-in'))).toContain('Pay by phone');
      expect(button('scenario-step-copy').disabled).toBe(false);
    });

    it('is not called shared, or editable, while it isn\'t known who uses it', async () => {
      service.listSteps.mockRejectedValueOnce(new Error('boom'));
      await render();
      expect(q('scenario-usage-error')).not.toBeNull();
      expect(q('scenario-step-shared')).toBeNull();
      expect(rowAt(1).querySelector('[data-testid="scenario-step-name"]')!.tagName).toBe('SPAN');
      expect(menu(1).labels).toEqual(['Open step page', 'Add step above', 'Add step below', '(Move up)', 'Move down', 'Remove from scenario']);
      await host.sequence().refreshUsage();
      await settle();
      expect(q('scenario-usage-error')).toBeNull();
      expect(q('scenario-step-shared')).not.toBeNull();
    });

    it('opens on the step it was reached from, with its use, and the focus there', async () => {
      await render(() => host.opened.set('SP-CHK002'));
      expect(rowAt(2).classList.contains('row-open')).toBe(true);
      expect(q('scenario-step-used-in')).not.toBeNull();
      expect(document.activeElement).toBe(q('scenario-step-shared'));
    });
  });

  describe('the menu', () => {
    it('has what each kind of row can do', async () => {
      await render();
      expect(menu(1).labels).toEqual(['Edit step', 'Open step page', 'Add step above', 'Add step below', '(Move up)', 'Move down', 'Remove from scenario']);
      expect(menu(2).labels).toEqual(['Edit shared step', 'Use a copy here', 'Add step below', 'Move up', 'Move down', 'Remove from scenario']);
      expect(menu(4).labels).toEqual(['Open scenario', 'Add step below', 'Move up', '(Move down)', 'Remove from scenario']);
    });

    it('opens a step\'s page with the way back, and a sub-scenario\'s page', async () => {
      await render();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      await menu(2).run('Edit shared step');
      expect(navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'steps', 'SP-CHK002'], expect.objectContaining({ queryParams: { scenario: 'SC-PAY001' } }));
      await menu(4).run('Open scenario');
      expect(navigate).toHaveBeenLastCalledWith(['/projects', 'proj1', 'scenarios', 'SC-ADD009'], expect.objectContaining({ queryParams: {} }));
    });
  });

  describe('order', () => {
    it('moves a row with the arrow keys on its handle, keeping the focus, and says where it is', async () => {
      await render();
      const press = async (n: number, key: string) => {
        q('scenario-step-drag-handle', rowAt(n))!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        await settle();
      };
      await press(1, 'ArrowDown');
      expect(names()).toEqual(['checks the balance', 'taps the card', 'The gate opens', 'Add money']);
      expect(document.activeElement).toBe(q('scenario-step-drag-handle', rowAt(2)));
      expect(announce).toHaveBeenLastCalledWith('Moved Taps the card to step 2.');
      expect(text(q('scenario-steps-unsaved'))).toBe('The steps have unsaved changes. Save the scenario to apply them.');
      await press(2, 'ArrowUp');
      expect(q('scenario-steps-unsaved')).toBeNull();
      await press(1, 'ArrowUp');
      expect(names()[0]).toBe('taps the card');
    });

    it('moves a row from the menu, and by dropping it', async () => {
      await render();
      await menu(4).run('Move up');
      expect(names()[2]).toBe('Add money');
      expect(document.activeElement).toBe(rowAt(3).querySelector('.menu button'));
      host.sequence().onDrop({ previousIndex: 2, currentIndex: 0 } as never);
      expect(names()[0]).toBe('Add money');
      expect(stepInputs(host.rows()).every(s => Object.keys(s).length === 2)).toBe(true);
    });
  });

  describe('adding', () => {
    it('links one of the project\'s steps where it was asked for, by its id alone', async () => {
      await render();
      await menu(1).run('Add step below');
      expect(text(q('add-step-place'))).toBe('Insert after step 1, Taps the card.');
      expect(all('add-step-option').map(o => text(o.querySelector('.found-text')))).toEqual([
        'Shows the fare The system · Used in Pay cash and Pay by phone', 'prints a receipt Used in Pay cash and 3 other scenarios']);
      await expectNoAxeViolations(getOpenDialog()!);
      await type('add-step-search', 'THE SYSTEM');
      expect(all('add-step-option')).toHaveLength(1);
      await click('add-step-reuse');
      expect(names()).toEqual(['taps the card', 'shows the fare', 'checks the balance', 'The gate opens', 'Add money']);
      expect(stepInputs(host.rows())[1]).toEqual({ stepId: 40, isScenario: false });
      expect(text(q('scenario-step-shared', rowAt(2)))).toBe('Shared · 3 scenarios');
      expect(host.sequence().addAt()).toBeNull();
      expect(announce).toHaveBeenLastCalledWith('Added Shows the fare as step 2.');
      host.sequence().onAdded(linkedRow(STEPS[3]), false);
      expect(host.rows()).toHaveLength(5);
    });

    it('writes new steps one after the other, and says when a name is taken', async () => {
      await render();
      await menu(1).run('Add step above');
      expect(text(q('add-step-place'))).toBe('Insert before step 1, Taps the card.');
      await type('add-step-search', 'opens the app');
      expect(text(q('add-step-none'))).toContain('No other step matches "opens the app".');
      await click('add-step-write-instead');
      expect((q('step-form-name') as HTMLInputElement).value).toBe('opens the app');
      await click('add-step-another');
      expect((q('step-form-name') as HTMLInputElement).value).toBe('');
      expect(text(q('add-step-place'))).toBe('Insert after step 1, opens the app.');
      await click('add-step-add');
      expect(getOpenDialog()!.textContent).toContain('A step needs a name.');
      await type('step-form-name', '   ');
      await click('add-step-add');
      expect(host.rows()).toHaveLength(5);

      await type('step-form-name', 'Shows the FARE');
      expect(text(q('add-step-taken'))).toContain("Another step in this project is already named 'shows the fare'.");
      await expectNoAxeViolations(getOpenDialog()!);
      await click('add-step-add');
      expect(host.rows()).toHaveLength(5);
      await click('add-step-reuse-taken');
      expect(names().slice(0, 3)).toEqual(['opens the app', 'shows the fare', 'taps the card']);
      expect(text(q('scenario-step-note', rowAt(1)))).toBe('New');
      expect(stepInputs(host.rows())[0]).toEqual({ stepId: null, isScenario: false, name: 'opens the app', text: '', scenarioTypeName: 'Primary', actorRole: 'NONE' });
    });

    it('gives the focus back when nothing was added', async () => {
      await render();
      await click('scenario-add-step');
      expect(text(q('add-step-place'))).toBe('Insert after step 4, Add money.');
      await click('add-step-cancel');
      expect(document.activeElement).toBe(button('scenario-add-step'));
      await menu(4).run('Add step below');
      await click('add-step-cancel');
      expect(document.activeElement).toBe(rowAt(4).querySelector('.menu button'));
    });

    it('starts with writing one when the project has no steps', async () => {
      service.listSteps.mockResolvedValue([]);
      await render(() => { host.scenario.set(null); host.rows.set([]); });
      expect(text(q('scenario-no-steps'))).toBe('No steps yet.');
      await click('scenario-add-step');
      expect(text(q('add-step-place'))).toBe("This is the scenario's first step.");
      expect(q('step-form-name')).not.toBeNull();
      host.sequence().steps.set(null);
      host.sequence().closeAdd();
      await settle();
    });

    it('says when the project\'s steps can\'t be listed, and tries again', async () => {
      service.listSteps.mockRejectedValue(new Error('boom'));
      await render();
      await click('scenario-add-step');
      expect(q('add-step-error')).not.toBeNull();
      service.listSteps.mockResolvedValue(STEPS);
      q('add-step-error')!.querySelector('button')!.click();
      await settle();
      expect(all('add-step-option')).toHaveLength(2);
    });

    it('adds a sub-scenario once, and not the scenario to itself', async () => {
      await render();
      expect(host.sequence().scenarioIds()).toEqual([15, 9]);
      host.sequence().onSubScenario({ id: 20, name: 'Refund', scenarioType: 'Alternative' } as never);
      host.sequence().onSubScenario({ id: 9, name: 'Add money' } as never);
      await settle();
      expect(names()).toHaveLength(5);
      expect(stepInputs(host.rows())[4]).toEqual({ stepId: 20, isScenario: true });
      expect(q('scenario-step-link', rowAt(5))!.getAttribute('href')).toBe('/projects/proj1/scenarios/20');
    });
  });

  describe('editing a step that only this scenario has', () => {
    it('keeps the change in the draft', async () => {
      await render();
      await click('scenario-step-name', rowAt(1));
      expect((q('step-form-name') as HTMLInputElement).value).toBe('taps the card');
      expect((q('step-form-text') as HTMLTextAreaElement).value).toBe('On the reader.');
      await expectNoAxeViolations(getOpenDialog()!);
      await type('step-form-name', ' taps the phone ');
      await click('scenario-step-edit-apply');
      expect(text(q('scenario-step-name', rowAt(1)))).toBe('Taps the phone');
      expect(text(q('scenario-step-note', rowAt(1)))).toBe('Edited');
      expect(stepInputs(host.rows())[0]).toEqual({ stepId: 1, isScenario: false, name: 'taps the phone' });
      expect(document.activeElement).toBe(q('scenario-step-name', rowAt(1)));
    });

    it('goes to the row as it is by then: saved meanwhile, or with a newer wording of what wasn\'t changed', async () => {
      await render(() => host.rows.set([...rowsOf(SCENARIO.steps), newRow({ who: '', name: 'Doors close', type: 'Primary', text: '' })]));
      const added = host.rows()[4];
      await click('scenario-step-name', rowAt(5));
      host.rows.set([...host.rows().slice(0, 4), { ...added, stepId: 77, key: 'SP-DOR077', read: added.content }]);
      await type('step-form-name', 'Doors shut');
      await click('scenario-step-edit-apply');
      expect(stepInputs(host.rows())[4]).toEqual({ stepId: 77, isScenario: false, name: 'Doors shut' });

      await click('scenario-step-name', rowAt(1));
      const [first, ...rest] = host.rows();
      const now = { ...first.content, text: 'New notes.' };
      host.rows.set([{ ...first, content: now, read: now }, ...rest]);
      await type('step-form-name', 'taps the phone');
      await click('scenario-step-edit-apply');
      expect(stepInputs(host.rows())[0]).toEqual({ stepId: 1, isScenario: false, name: 'taps the phone' });
    });

    it('says when the step has left the scenario, or is shared by now, and keeps what was typed', async () => {
      await render();
      service.listSteps.mockResolvedValue([{ ...STEPS[0], usedIn: 2 }, ...STEPS.slice(1)]);
      await click('scenario-step-name', rowAt(1));
      await type('step-form-name', 'taps the phone');
      expect(text(q('scenario-step-edit-error'))).toContain('Another scenario uses this step now.');
      expect(button('scenario-step-edit-apply').disabled).toBe(true);
      host.rows.set(host.rows().slice(1));
      await settle();
      expect(text(q('scenario-step-edit-error'))).toContain('Someone took this step out of the scenario');
      expect((q('step-form-name') as HTMLInputElement).value).toBe('taps the phone');
      host.sequence().onEdited({ who: '', name: 'x', type: 'Primary', text: '' });
      expect(names()).not.toContain('x');
    });

    it('refuses a name that is taken, in the project or in this draft, and an empty one', async () => {
      await render();
      await menu(1).run('Edit step');
      await type('step-form-name', 'Refund');
      await click('scenario-step-edit-apply');
      expect(text(q('scenario-step-edit-error'))).toContain("A scenario in this project is already named 'Refund'.");
      await type('step-form-name', 'the gate OPENS');
      await click('scenario-step-edit-apply');
      expect(text(q('scenario-step-edit-error'))).toContain("'The gate opens' is already a step in this scenario.");
      await type('step-form-name', '');
      await click('scenario-step-edit-apply');
      expect(getOpenDialog()!.textContent).toContain('A step needs a name.');
      await click('scenario-step-edit-cancel');
      expect(names()[0]).toBe('taps the card');
      expect(host.sequence().editing()).toBeNull();
    });
  });

  describe('Use a copy here', () => {
    it('names the scenarios that keep the shared step, and puts a new step in its place', async () => {
      await render();
      await menu(2).run('Use a copy here');
      expect(text(q('copy-step-what'))).toBe('Replace step 2 in Pay with a balance with a new step. '
        + 'Pay <b>cash</b> and Pay by phone keep using the shared step Checks the balance.');
      await expectNoAxeViolations(getOpenDialog()!);
      await click('copy-step-apply');
      expect(text(q('copy-step-error'))).toBe('The shared step has this name. Give the copy a different one.');
      await type('copy-step-name', 'shows the fare');
      await click('copy-step-apply');
      expect(text(q('copy-step-error'))).toContain('already named');
      await type('copy-step-name', '');
      await click('copy-step-apply');
      expect(getOpenDialog()!.textContent).toContain('The new step needs an action.');
      await type('copy-step-name', 'checks the balance twice');
      await click('copy-step-apply');
      expect(names()).toEqual(['taps the card', 'checks the balance twice', 'The gate opens', 'Add money']);
      expect(text(q('scenario-step-note', rowAt(2)))).toBe('Copy');
      expect(q('scenario-step-shared')).toBeNull();
      expect(stepInputs(host.rows())[1]).toEqual({ stepId: null, isScenario: false, name: 'checks the balance twice', text: '',
        scenarioTypeName: 'Primary', actorRole: 'SYSTEM', copyOfStepId: 2 });
      expect(menu(2).labels).toContain('Cancel the copy');
      await menu(2).run('Cancel the copy');
      expect(q('scenario-steps-unsaved')).toBeNull();
      expect(text(q('scenario-step-shared', rowAt(2)))).toBe('Shared · 3 scenarios');
    });

    it('starts from what the step says now, not from when the page was read', async () => {
      await render();
      await click('scenario-step-shared');
      service.getStep.mockResolvedValue({ ...CHECK, name: 'reads the balance', text: 'On the screen.', scenarioType: 'Optional' });
      await click('scenario-step-copy');
      expect((q('copy-step-name') as HTMLInputElement).value).toBe('reads the balance');
      expect(q('scenario-steps-unsaved')).toBeNull();
      await type('copy-step-name', 'reads it out');
      await click('copy-step-apply');
      expect(stepInputs(host.rows())[1]).toMatchObject({ name: 'reads it out', text: 'On the screen.', scenarioTypeName: 'Optional', copyOfStepId: 2 });
    });

    it('says when the step has left the scenario while its name is typed', async () => {
      await render();
      await menu(2).run('Use a copy here');
      host.rows.set(host.rows().filter(r => r.stepId !== 2));
      await settle();
      expect(text(q('copy-step-error'))).toContain("a copy can't take its place");
      expect(button('copy-step-apply').disabled).toBe(true);
      host.sequence().onCopied('x');
      expect(names()).not.toContain('x');
    });

    it('cancelled while the shared step is back in the list as well leaves it there once', async () => {
      await render();
      await menu(2).run('Use a copy here');
      await type('copy-step-name', 'checks it twice');
      await click('copy-step-apply');
      host.sequence().startAdd(4);
      await settle();
      expect(all('add-step-option').map(o => text(o.querySelector('.found-name')))).toContain('checks the balance');
      host.sequence().onAdded(linkedRow(STEPS[1]), false);
      await settle();
      await menu(2).run('Cancel the copy');
      expect(names()).toEqual(['taps the card', 'The gate opens', 'Add money', 'checks the balance']);
      expect(document.activeElement).toBe(rowAt(2).querySelector('.menu button'));
    });

    it('can be left without a change', async () => {
      await render();
      await click('scenario-step-shared');
      await click('scenario-step-copy');
      await click('copy-step-cancel');
      expect(q('scenario-steps-unsaved')).toBeNull();
      expect(document.activeElement).toBe(q('scenario-step-shared'));
    });

    it('isn\'t offered for a step that no one else uses any more; it is edited here then', async () => {
      await render();
      service.getStep.mockResolvedValue({ ...CHECK, usedIn: [USED_IN[0]] });
      service.listSteps.mockResolvedValue([STEPS[0], { ...STEPS[1], usedIn: 1 }, ...STEPS.slice(2)]);
      await menu(2).run('Use a copy here');
      expect(host.sequence().copying()).toBeNull();
      expect(announce).toHaveBeenLastCalledWith('Only this scenario uses Checks the balance now.');
      expect(q('scenario-step-name', rowAt(2))!.tagName).toBe('BUTTON');
    });

    it('says when the scenarios can\'t be read', async () => {
      await render();
      service.getStep.mockRejectedValue(new Error('boom'));
      await menu(2).run('Use a copy here');
      expect(q('scenario-usage-error')).not.toBeNull();
      expect(host.sequence().copying()).toBeNull();
    });

    it('that can\'t take its place says why, and can be undone or the scenario reloaded', async () => {
      await render();
      host.sequence().copying.set({ row: host.rows()[1], position: 2, others: ['Pay by phone'] });
      host.sequence().onCopied('checks it twice');
      host.scenario.set({ ...SCENARIO, steps: SCENARIO.steps!.filter(s => s.id !== 2) } as ScenarioDto);
      await settle();
      expect(text(q('scenario-copy-problem'))).toContain("Someone took checks the balance out of this scenario, so Checks it twice can't take its place.");
      await expectNoAxeViolations(fixture.nativeElement);
      await click('scenario-copy-reload');
      expect(host.reloads).toBe(1);
      await click('scenario-copy-cancel');
      expect(names()).toEqual(['taps the card', 'The gate opens', 'Add money']);
    });
  });

  describe('removing', () => {
    const asked = () => confirm.mock.calls.at(-1)![0] as { message: string; acceptLabel: string; accept: () => void };

    it('says the last use of a step deletes it', async () => {
      await render();
      await menu(1).run('Remove from scenario');
      expect(asked().acceptLabel).toBe('Remove and delete');
      expect(asked().message).toBe('No other scenario uses Taps the card. When you save, the step is deleted, with its issues and annotations.');
      expect(host.rows()).toHaveLength(4);
      asked().accept();
      await settle();
      expect(names()).toEqual(['checks the balance', 'The gate opens', 'Add money']);
      expect(document.activeElement).toBe(rowAt(1).querySelector('.menu button'));
    });

    it('says where a shared step or a sub-scenario stays, and escapes their names', async () => {
      await render();
      await menu(2).run('Remove from scenario');
      expect(asked().acceptLabel).toBe('Remove');
      expect(asked().message).toBe('Checks the balance stays in Pay &lt;b&gt;cash&lt;/b&gt; and Pay by phone. When you save, it is no longer a step here.');
      // It isn't in the list of names when the scenario is called something else by now.
      service.listSteps.mockResolvedValue([STEPS[0], step(2, 'checks the balance', 3)]);
      await menu(2).run('Remove from scenario');
      expect(asked().message).toContain('stays in the 2 other scenarios that use it.');
      await menu(4).run('Remove from scenario');
      expect(asked().message).toBe('Add money stays in the project as a scenario. When you save, it is no longer a step here.');
    });

    it('asks who uses the step now, so it never says that one stays that the save would delete', async () => {
      await render();
      service.listSteps.mockResolvedValue([STEPS[0], { ...STEPS[1], usedIn: 1 }]);
      await menu(2).run('Remove from scenario');
      expect(asked().acceptLabel).toBe('Remove and delete');
      service.listSteps.mockRejectedValue(new Error('boom'));
      await menu(2).run('Remove from scenario');
      expect(asked().acceptLabel).toBe('Remove');
      expect(asked().message).toContain('If no other scenario uses it, it is deleted');
    });

    it('takes a row that was never saved out without asking', async () => {
      await render(() => { host.scenario.set(null); host.rows.set([linkedRow(STEPS[3])]); });
      await menu(1).run('Remove from scenario');
      expect(confirm).not.toHaveBeenCalled();
      expect(host.rows()).toEqual([]);
      expect(document.activeElement).toBe(button('scenario-add-step'));
    });
  });

  it('in the wizard has the panel\'s heading, and says how its steps are saved', async () => {
    await render(() => host.heading.set(false));
    expect(q('scenario-sequence')!.getAttribute('aria-label')).toBe('Step sequence');
    await menu(1).run('Move down');
    expect(text(q('scenario-steps-unsaved'))).toBe('Press Done to save these steps.');
  });
});
