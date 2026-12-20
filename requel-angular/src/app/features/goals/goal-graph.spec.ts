import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { GoalGraphComponent } from './goal-graph';
import { DiagramService } from '../../core/diagram.service';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { ThemeService } from '../../core/theme.service';
import { expectNoAxeViolations } from '../../shared/testing/a11y';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('GoalGraphComponent (#577)', () => {
  let diagrams: { goalGraph: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: GoalGraphComponent;

  function create() {
    TestBed.configureTestingModule({
      imports: [GoalGraphComponent],
      providers: [
        { provide: DiagramService, useValue: diagrams },
        { provide: MERMAID_RENDERER, useValue: { render: vi.fn().mockResolvedValue('<svg><title>g</title></svg>') } },
        { provide: ThemeService, useValue: { isDark: signal(false) } },
      ],
    });
    fixture = TestBed.createComponent(GoalGraphComponent);
    comp = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'P');
    fixture.componentRef.setInput('goalId', 12);
    fixture.componentRef.setInput('fileStem', 'GO-12');
    fixture.detectChanges();
  }

  async function settle() {
    await flush();
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const toggle = () => el().querySelector('[data-testid="goal-graph-toggle"]') as HTMLButtonElement;

  beforeEach(() => {
    diagrams = {
      goalGraph: vi.fn().mockImplementation((_p, format, _g, depth) =>
        Promise.resolve({ type: 'goals', format, title: `around at ${depth}`,
          text: format === 'plantuml' ? '@startuml' : `flowchart BT %% ${depth}` })),
      download: vi.fn(),
    };
  });

  it('starts collapsed and fetches nothing', async () => {
    create();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(diagrams.goalGraph).not.toHaveBeenCalled();
  });

  it('fetches the goal and its direct neighbours when opened', async () => {
    create();
    toggle().click();
    await settle();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(diagrams.goalGraph).toHaveBeenCalledWith('P', 'mermaid', 12, 1);
    expect(el().querySelector('[data-testid="goal-graph-diagram"]')).not.toBeNull();
  });

  it('#609: labels the depth control for what it does', async () => {
    create();
    toggle().click();
    await settle();
    const text = el().querySelector('.goal-graph-depth')!.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Show goals up to');
    expect(text).toContain('relations away');
  });

  it('#609: says a goal with no relations has none, with no depth control and no fetch', async () => {
    create();
    fixture.componentRef.setInput('related', false);
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="goal-graph-none"]')!.textContent).toContain("isn't related to any other goal");
    expect(el().querySelector('[data-testid="goal-graph-depth"]')).toBeNull();
    expect(el().querySelector('[data-testid="goal-graph-diagram"]')).toBeNull();
    expect(diagrams.goalGraph).not.toHaveBeenCalled();
  });

  it('refetches at the depth picked', async () => {
    create();
    toggle().click();
    await settle();
    comp.depth.set(3);
    await settle();
    expect(diagrams.goalGraph).toHaveBeenLastCalledWith('P', 'mermaid', 12, 3);
    expect(comp.diagram()?.title).toBe('around at 3');
  });

  it('refetches an open section when the editor reloads', async () => {
    create();
    toggle().click();
    await settle();
    const calls = diagrams.goalGraph.mock.calls.length;
    fixture.componentRef.setInput('refreshKey', {});
    await settle();
    expect(diagrams.goalGraph.mock.calls.length).toBe(calls + 1);
  });

  it('shows the API error message', async () => {
    diagrams.goalGraph.mockRejectedValue(new HttpErrorResponse({ status: 400, error: { error: 'depth must be 1 to 3' } }));
    create();
    toggle().click();
    await settle();
    expect(el().querySelector('[data-testid="diagram-error"]')!.textContent).toContain('depth must be 1 to 3');
  });

  it('downloads the graph at the depth shown as PlantUML', async () => {
    create();
    toggle().click();
    await settle();
    comp.depth.set(2);
    await settle();
    await comp.downloadPlantUml();
    expect(diagrams.goalGraph).toHaveBeenLastCalledWith('P', 'plantuml', 12, 2);
    expect(diagrams.download).toHaveBeenCalledWith(expect.objectContaining({ text: '@startuml' }), 'GO-12-goals-2');
  });

  it('has no axe-core violations when open', async () => {
    create();
    toggle().click();
    await settle();
    await expectNoAxeViolations(el());
  });
});
