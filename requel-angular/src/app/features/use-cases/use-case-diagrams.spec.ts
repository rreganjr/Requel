import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { HttpErrorResponse } from '@angular/common/http';
import { UseCaseDiagramsComponent } from './use-case-diagrams';
import { DiagramService } from '../../core/diagram.service';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { ThemeService } from '../../core/theme.service';
import { ScenarioDto } from '../../models/scenario';

const flush = () => new Promise(r => setTimeout(r, 0));

/** jsdom has no ResizeObserver; p-tablist observes its own size. */
class NoopResizeObserver { observe(): void {} unobserve(): void {} disconnect(): void {} }

const ALT = { id: 41, name: 'Pay by card', entityKey: 'SC-41' } as unknown as ScenarioDto;

describe('UseCaseDiagramsComponent (#576)', () => {
  beforeAll(() => { vi.stubGlobal('ResizeObserver', globalThis.ResizeObserver ?? NoopResizeObserver); });
  afterAll(() => vi.unstubAllGlobals());
  let diagrams: { scenarioDiagram: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: UseCaseDiagramsComponent;

  function create(primary: string | null = 'Place order', additional: ScenarioDto[] = []) {
    TestBed.configureTestingModule({
      imports: [UseCaseDiagramsComponent],
      providers: [
        provideNoopAnimations(),
        { provide: DiagramService, useValue: diagrams },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    fixture = TestBed.createComponent(UseCaseDiagramsComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'P');
    fixture.componentRef.setInput('useCaseId', 7);
    fixture.componentRef.setInput('fileStem', 'UC-7');
    fixture.componentRef.setInput('primaryScenarioName', primary);
    fixture.componentRef.setInput('additionalScenarios', additional);
    fixture.detectChanges();
  }

  async function settle() {
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const toggle = () => (el().querySelector('[data-testid="use-case-diagrams-toggle"]') as HTMLButtonElement);

  beforeEach(() => {
    diagrams = {
      scenarioDiagram: vi.fn().mockImplementation((_p, _u, type, format) =>
        Promise.resolve({ type, format, title: `${type} title`, text: format === 'plantuml' ? '@startuml' : `${type} text` })),
      download: vi.fn(),
    };
  });

  it('starts collapsed and fetches nothing', async () => {
    create();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(el().querySelector('#use-case-diagrams-body')).toBeNull();
    expect(diagrams.scenarioDiagram).not.toHaveBeenCalled();
  });

  it('fetches the primary scenario activity diagram when opened', async () => {
    create();
    toggle().click();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(diagrams.scenarioDiagram).toHaveBeenCalledWith('P', 7, 'activity', 'mermaid', null);
    expect(comp.diagram()?.text).toBe('activity text');
    expect(el().querySelector('[data-testid="use-case-diagram-activity"]')).not.toBeNull();
  });

  it('fetches the sequence diagram on the Sequence tab', async () => {
    create();
    toggle().click();
    await settle();
    comp.tab.set('sequence');
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'sequence', 'mermaid', null);
    expect(el().querySelector('[data-testid="use-case-diagram-sequence"]')).not.toBeNull();
  });

  it('offers the scenario picker only with additional scenarios and sends the picked id', async () => {
    create('Place order', [ALT]);
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="use-case-diagram-scenario"]')).not.toBeNull();
    expect(comp.scenarioOptions().map(o => o.label)).toEqual(['Primary: Place order', 'Pay by card']);
    comp.scenarioId.set(41);
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'activity', 'mermaid', 41);
  });

  it('hides the scenario picker without additional scenarios', async () => {
    create();
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="use-case-diagram-scenario"]')).toBeNull();
  });

  it('falls back to the primary when the picked scenario is removed', async () => {
    create('Place order', [ALT]);
    toggle().click();
    await settle();
    comp.scenarioId.set(41);
    await settle();
    fixture.componentRef.setInput('additionalScenarios', []);
    await settle();
    expect(comp.scenarioId()).toBe(0);
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'activity', 'mermaid', null);
  });

  it('shows a hint and fetches nothing without a primary scenario', async () => {
    create(null);
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="use-case-diagrams-hint"]')).not.toBeNull();
    expect(diagrams.scenarioDiagram).not.toHaveBeenCalled();
  });

  it('refetches an open section when the editor reloads', async () => {
    create();
    toggle().click();
    await settle();
    const calls = diagrams.scenarioDiagram.mock.calls.length;
    fixture.componentRef.setInput('refreshKey', {});
    await settle();
    expect(diagrams.scenarioDiagram.mock.calls.length).toBe(calls + 1);
  });

  it('shows the API error message', async () => {
    diagrams.scenarioDiagram.mockRejectedValue(
      new HttpErrorResponse({ status: 400, error: { error: 'Use case has no scenario.' } }));
    create();
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="diagram-error"]')!.textContent).toContain('Use case has no scenario.');
  });

  it('downloads the shown diagram as PlantUML', async () => {
    create('Place order', [ALT]);
    toggle().click();
    await settle();
    comp.tab.set('sequence');
    comp.scenarioId.set(41);
    await settle();
    await comp.downloadPlantUml();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'sequence', 'plantuml', 41);
    expect(diagrams.download).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'plantuml', text: '@startuml' }), 'UC-7-SC-41-sequence');
  });
});
