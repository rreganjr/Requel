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
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AnnouncerService } from '../../core/announcer.service';
import { DiagramService } from '../../core/diagram.service';
import { PermissionService } from '../../core/permission.service';
import { ScenarioService } from '../../core/scenario.service';
import { ThemeService } from '../../core/theme.service';
import { ScenarioDto, StepDto } from '../../models/scenario';
import { UseCaseDto } from '../../models/use-case';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { expectNoAxeViolations } from '../../shared/testing/a11y';
import { ScenarioSaved } from '../../shared/use-case-return';
import { UseCaseScenariosComponent } from './use-case-scenarios';

const step = (id: number, name: string, more: Partial<StepDto> = {}) => ({
  id, version: 0, name, text: null, scenarioType: 'Primary', isScenario: false, scenarioId: null,
  entityKey: `SP-STEP0${id}`, ...more,
}) as StepDto;

const scenario = (id: number, name: string, scenarioType: string, steps: StepDto[] | null, more: Partial<ScenarioDto> = {}) => ({
  id, version: 0, name, text: null, scenarioType, createdBy: null, steps, referencedBy: null, entityKey: `SC-SCEN${id}`, ...more,
}) as ScenarioDto;

/** What the scenario read answers, by id. A use case carries its scenarios without their steps. */
const SCENARIOS: Record<number, ScenarioDto> = {
  40: scenario(40, 'taps in', 'Primary', [
    step(1, 'taps the card', { actorRole: 'PRIMARY_ACTOR' }),
    step(2, 'checks the balance', { actorRole: 'SYSTEM', openIssues: 2, highestOpenSeverity: 'Warning' } as Partial<StepDto>),
    step(3, 'Clerk opens the gate'),
  ], { actorRole: 'PRIMARY_ACTOR', text: 'The usual way in.' }),
  41: scenario(41, 'Pay by phone', 'Alternative', [step(4, 'Hold the phone to the reader')]),
  42: scenario(42, 'Card is refused', 'Exception', []),
};

const USE_CASE = {
  id: 30, version: 3, name: 'Tap in', text: null, entityKey: 'UC-TAPIN1', primaryActorName: 'Rider',
  scenarioId: 40, scenarioKey: 'SC-SCEN40', scenarioName: 'Rider taps in', scenarioStepCount: 3,
  goals: [{ id: 1, name: 'Fast entry' }], stories: [], actors: [], relationships: [{ id: 7 }, { id: 8 }],
  additionalScenarios: [scenario(41, 'Pay by phone', 'Alternative', null), scenario(42, 'Card is refused', 'Exception', null)],
} as unknown as UseCaseDto;

@Component({
  standalone: true, imports: [UseCaseScenariosComponent],
  template: `<app-use-case-scenarios projectName="Harbor" [useCase]="useCase()" [canEdit]="canEdit()" [saved]="saved()"
               (savedShown)="saved.set(null)" (add)="events.push('add')" (removed)="events.push($event)" (createPrimary)="events.push('create')"
               (selectPrimary)="events.push('select')" />`,
})
class HostComponent {
  useCase = signal(USE_CASE);
  canEdit = signal(true);
  saved = signal<ScenarioSaved | null>(null);
  events: unknown[] = [];
}

@Component({ standalone: true, template: '' })
class BlankComponent {}

describe('UseCaseScenariosComponent (#625)', () => {
  let harness: RouterTestingHarness;
  let host: HostComponent;
  let read: ReturnType<typeof vi.fn>;
  let draw: ReturnType<typeof vi.fn>;
  let canEditScenario: boolean;
  let announce: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    canEditScenario = true;
    announce = vi.fn();
    read = vi.fn((_project: string, id: number) => Promise.resolve(SCENARIOS[id]));
    draw = vi.fn((_p, _u, type, format) => Promise.resolve({ type, format, title: type, text: type }));
  });

  async function open(url = '/uc', setup?: (h: HostComponent) => void) {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([{ path: 'uc', component: HostComponent }, { path: '**', component: BlankComponent }]),
        { provide: ScenarioService, useValue: { getScenario: read } },
        { provide: PermissionService, useValue: { canEdit: () => canEditScenario } },
        { provide: AnnouncerService, useValue: { announce } },
        { provide: DiagramService, useValue: { scenarioDiagram: draw, download: vi.fn() } },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    host = await harness.navigateByUrl(url, HostComponent);
    setup?.(host);
    await settle();
  }
  async function settle() {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }
    harness.detectChanges();
  }
  const el = () => harness.routeNativeElement!;
  const all = (id: string) => [...el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  const q = (id: string) => all(id)[0] ?? null;
  const text = (n: Element | null) => n?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const list = () => all('use-case-scenario-item').map(text);
  const shown = () => text(q('use-case-scenario-name'));
  const steps = () => all('use-case-step').map(li => [
    text(li.querySelector('[data-testid="use-case-step-actor"]')), text(li.querySelector('[data-testid="use-case-step-name"]'))]);
  const url = () => TestBed.inject(Router).url;

  it('opens on the primary scenario, with the others under it by type', async () => {
    await open();
    expect(list()).toEqual(['Primary Rider taps in 3 steps', 'Alternative Pay by phone 1 step', 'Exception Card is refused 0 steps']);
    expect(shown()).toBe('Rider taps in');
    expect(all('use-case-scenario-item').map(a => a.getAttribute('aria-current'))).toEqual(['true', null, null]);
    expect(text(q('use-case-link-summary'))).toBe('1 goal · 0 stories · 2 model relationships');
  });

  it('shows who does each step, and leaves alone one whose wording says', async () => {
    await open();
    expect(steps()).toEqual([['Rider', 'Taps the card'], ['The system', 'Checks the balance'], [null, 'Clerk opens the gate']]);
  });

  it('reads a shared scenario with the primary actor of the use case it is shown in', async () => {
    await open('/uc', h => h.useCase.set({ ...USE_CASE, primaryActorName: 'Inspector' }));
    expect(shown()).toBe('Inspector taps in');
    expect(steps()[0]).toEqual(['Inspector', 'Taps the card']);
  });

  it('selects a scenario by its link, and goes back with the browser', async () => {
    await open();
    all('use-case-scenario-item')[1].click();
    await settle();
    expect(url()).toBe('/uc?scenario=SC-SCEN41');
    expect(shown()).toBe('Pay by phone');
    expect(steps()).toEqual([[null, 'Hold the phone to the reader']]);
    all('use-case-scenario-item')[0].click();
    await settle();
    expect(url()).toBe('/uc');
    expect(shown()).toBe('Rider taps in');
  });

  it('opens a copied link at its scenario and view', async () => {
    await open('/uc?scenario=SC-SCEN41&view=diagram');
    expect(shown()).toBe('Pay by phone');
    expect(q('use-case-steps')).toBeNull();
    expect(draw).toHaveBeenLastCalledWith('Harbor', 30, 'activity', 'mermaid', 41);
  });

  it('shows the first scenario for one that is gone', async () => {
    await open('/uc?scenario=SC-GONE99');
    expect(shown()).toBe('Rider taps in');
  });

  it('keeps the view when another scenario is picked, and draws that one', async () => {
    await open('/uc?view=diagram');
    expect(draw).toHaveBeenLastCalledWith('Harbor', 30, 'activity', 'mermaid', null);
    all('use-case-scenario-item')[2].click();
    await settle();
    expect(url()).toBe('/uc?view=diagram&scenario=SC-SCEN42');
    expect(draw).toHaveBeenLastCalledWith('Harbor', 30, 'activity', 'mermaid', 42);
  });

  it('keeps the kind of diagram after a look at the steps', async () => {
    await open('/uc?view=diagram');
    q('use-case-diagram-tab-sequence')!.closest<HTMLElement>('p-togglebutton')!.click();
    await settle();
    await harness.navigateByUrl('/uc');
    await settle();
    await harness.navigateByUrl('/uc?view=diagram');
    await settle();
    expect(draw).toHaveBeenLastCalledWith('Harbor', 30, 'sequence', 'mermaid', null);
    expect(el().querySelector('[data-testid="use-case-diagram-type"]')!.getAttribute('aria-label')).toBe('Diagram');
  });

  it('selects the first additional scenario when there is no primary one', async () => {
    await open('/uc', h => h.useCase.set({ ...USE_CASE, scenarioId: null, scenarioKey: null, scenarioName: null }));
    expect(shown()).toBe('Pay by phone');
    expect(q('use-case-no-primary')).not.toBeNull();
    q('use-case-create-primary-scenario')!.querySelector('button')!.click();
    q('use-case-select-primary-scenario')!.querySelector('button')!.click();
    expect(host.events).toEqual(['create', 'select']);
  });

  it('says so when there are no scenarios, and offers them only to someone who can edit', async () => {
    const none = { ...USE_CASE, scenarioId: null, scenarioName: null, additionalScenarios: [] };
    await open('/uc', h => h.useCase.set(none));
    expect(q('use-case-no-scenarios')).not.toBeNull();
    expect(q('use-case-add-scenario')).not.toBeNull();
    host.canEdit.set(false);
    await settle();
    expect(q('use-case-add-scenario')).toBeNull();
    expect(q('use-case-create-primary-scenario')).toBeNull();
    expect(q('use-case-no-primary')).not.toBeNull();
  });

  it('tells an empty scenario from one that failed to load, and tries again', async () => {
    await open('/uc?scenario=SC-SCEN42');
    expect(q('use-case-no-steps')).not.toBeNull();
    expect(q('use-case-scenario-error')).toBeNull();

    read.mockImplementation((_p: string, id: number) => id === 41 ? Promise.reject(new Error('down')) : Promise.resolve(SCENARIOS[id]));
    host.useCase.set({ ...USE_CASE });
    all('use-case-scenario-item')[1].click();
    await settle();
    expect(q('use-case-scenario-error')).not.toBeNull();
    expect(q('use-case-no-steps')).toBeNull();

    read.mockImplementation((_p: string, id: number) => Promise.resolve(SCENARIOS[id]));
    q('use-case-scenario-error')!.querySelector('button')!.click();
    await settle();
    expect(steps()).toHaveLength(1);
  });

  it('shows the selected scenario whichever order the answers come in', async () => {
    const answers = new Map<number, () => void>();
    read.mockImplementation((_p: string, id: number) =>
      new Promise(resolve => answers.set(id, () => resolve(SCENARIOS[id]))));
    await open();
    all('use-case-scenario-item')[1].click();
    await settle();
    expect(q('use-case-scenario-loading')).not.toBeNull();
    answers.get(41)!();
    await settle();
    answers.get(40)!();
    await settle();
    expect(shown()).toBe('Pay by phone');
    expect(steps()).toEqual([[null, 'Hold the phone to the reader']]);
  });

  it('reads its scenarios again when the use case is, with the steps still shown', async () => {
    await open();
    read.mockClear();
    let answer: (s: ScenarioDto) => void = () => undefined;
    read.mockImplementation((_p: string, id: number) => id === 40 ? new Promise(resolve => { answer = resolve; }) : Promise.resolve(SCENARIOS[id]));
    host.useCase.set({ ...USE_CASE, version: 4 });
    await settle();
    expect(steps()).toHaveLength(3);
    answer({ ...SCENARIOS[40], steps: [step(1, 'Waves')] });
    await settle();
    expect(steps()).toEqual([[null, 'Waves']]);
  });

  it('links a nested scenario and the issues on a step', async () => {
    read.mockImplementation(() => Promise.resolve(scenario(40, 'Tap in', 'Primary', [
      step(5, 'Buy a card', { isScenario: true, entityKey: 'SC-NESTED' }), SCENARIOS[40].steps![1]])));
    await open();
    expect(all('use-case-step-name')[0].getAttribute('href')).toBe('/projects/Harbor/scenarios/SC-NESTED');
    expect(all('use-case-edit-step')).toHaveLength(1);
    const issues = q('use-case-step-issues')!;
    expect(issues.getAttribute('aria-label')).toBe('Step 2: 2 open issues, highest Warning');
    expect(issues.getAttribute('href')).toBe('/projects/Harbor/steps/SP-STEP02?tab=notes');
  });

  describe('editing', () => {
    it('opens the scenario editor with the way back in its address', async () => {
      await open('/uc?scenario=SC-SCEN41');
      expect(q('use-case-edit-scenario')!.getAttribute('href')).toBe('/projects/Harbor/scenarios/SC-SCEN41?useCase=UC-TAPIN1');
      expect(q('use-case-edit-step')!.getAttribute('href'))
        .toBe('/projects/Harbor/scenarios/SC-SCEN41?useCase=UC-TAPIN1&step=SP-STEP04');
    });

    it('comes back to the diagram when it was left from there', async () => {
      await open('/uc?view=diagram');
      expect(q('use-case-edit-scenario')!.getAttribute('href'))
        .toBe('/projects/Harbor/scenarios/SC-SCEN40?useCase=UC-TAPIN1&view=diagram');
    });

    it('adds and removes additional scenarios, but not the primary one', async () => {
      await open();
      expect(q('use-case-remove-scenario')).toBeNull();
      q('use-case-add-scenario')!.click();
      all('use-case-scenario-item')[1].click();
      await settle();
      q('use-case-remove-scenario')!.querySelector('button')!.click();
      expect(host.events).toEqual(['add', { id: 41, name: 'Pay by phone' }]);
    });

    it('says what was added or removed, and keeps the focus', async () => {
      await open('/uc?scenario=SC-SCEN41');
      const reader = harness.routeDebugElement!.query(d => d.componentInstance instanceof UseCaseScenariosComponent)
        .componentInstance as UseCaseScenariosComponent;
      reader.announceAdded('Pay later');
      await settle();
      expect(announce).toHaveBeenLastCalledWith('Added Pay later');
      expect(document.activeElement).toBe(q('use-case-add-scenario'));

      host.useCase.set({ ...USE_CASE, additionalScenarios: [USE_CASE.additionalScenarios![1]] });
      reader.announceRemoved('Pay by phone');
      await settle();
      expect(announce).toHaveBeenLastCalledWith('Removed Pay by phone');
      expect(shown()).toBe('Rider taps in');
      expect(document.activeElement).toBe(q('use-case-scenario-name'));
    });

    it('is the same page without the actions for someone who cannot edit', async () => {
      await open('/uc?scenario=SC-SCEN41', h => h.canEdit.set(false));
      for (const id of ['use-case-add-scenario', 'use-case-edit-scenario', 'use-case-edit-step', 'use-case-remove-scenario']) {
        expect(q(id), id).toBeNull();
      }
      expect(list()).toHaveLength(3);
      expect(steps()).toHaveLength(1);
      expect(q('use-case-view-links')!.getAttribute('href')).toBe('/uc?scenario=SC-SCEN41&tab=traceability');
    });

    it('offers no editor to someone who can edit use cases but not scenarios', async () => {
      canEditScenario = false;
      await open();
      expect(q('use-case-edit-scenario')).toBeNull();
      expect(q('use-case-edit-step')).toBeNull();
      expect(q('use-case-add-scenario')).not.toBeNull();
    });
  });

  describe('after Save & return', () => {
    it('marks the step, says it was saved, and focuses its Edit step', async () => {
      await open('/uc', h => h.saved.set({ step: 'SP-STEP02' }));
      expect(all('use-case-step').map(li => li.classList.contains('step-saved'))).toEqual([false, true, false]);
      expect(q('use-case-scenario-saved')).not.toBeNull();
      expect(document.activeElement).toBe(all('use-case-edit-step')[1]);
      expect(announce).toHaveBeenCalledExactlyOnceWith('Scenario saved.');
    });

    it('focuses the scenario when the step is gone, or the diagram is shown', async () => {
      await open('/uc', h => h.saved.set({ step: 'SP-GONE99' }));
      expect(document.activeElement).toBe(q('use-case-scenario-name'));
      TestBed.resetTestingModule();
      await open('/uc?view=diagram', h => h.saved.set({ step: 'SP-STEP02' }));
      expect(document.activeElement).toBe(q('use-case-scenario-name'));
      expect(q('use-case-scenario-saved')).not.toBeNull();
    });

    it('stops saying so once another scenario is picked', async () => {
      await open('/uc', h => h.saved.set({ step: null }));
      all('use-case-scenario-item')[1].click();
      await settle();
      expect(q('use-case-scenario-saved')).toBeNull();
      all('use-case-scenario-item')[0].click();
      await settle();
      expect(q('use-case-scenario-saved')).toBeNull();
      expect(announce).toHaveBeenCalledOnce();
      expect(host.saved()).toBeNull();
    });
  });

  it('has no axe-core violations, as steps, as a diagram and for a reader', async () => {
    await open();
    await expectNoAxeViolations(el());
    host.canEdit.set(false);
    await harness.navigateByUrl('/uc?view=diagram');
    await settle();
    await expectNoAxeViolations(el());
  });
});
