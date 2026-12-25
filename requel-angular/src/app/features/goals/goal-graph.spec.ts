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

  beforeEach(() => {
    diagrams = {
      goalGraph: vi.fn().mockImplementation((_p, format, _g, depth) =>
        Promise.resolve({ type: 'goals', format, title: `around at ${depth}`,
          text: format === 'plantuml' ? '@startuml' : `flowchart BT %% ${depth}` })),
      download: vi.fn(),
    };
  });

  it('fetches the goal and its direct neighbours', async () => {
    create();
    await settle();
    expect(diagrams.goalGraph).toHaveBeenCalledTimes(1);
    expect(diagrams.goalGraph).toHaveBeenCalledWith('P', 'mermaid', 12, 1);
    expect(el().querySelector('[data-testid="diagram-svg"] svg')).not.toBeNull();
  });

  it('#609: names the depth control for what it does', async () => {
    create();
    await settle();
    const labelled = el().querySelector('[data-testid="goal-graph-depth"]')!.getAttribute('aria-labelledby')!;
    expect(el().querySelector('#' + labelled)!.textContent).toBe('Relations away');
  });

  it('refetches at the depth picked', async () => {
    create();
    await settle();
    comp.depth.set(3);
    await settle();
    expect(diagrams.goalGraph).toHaveBeenLastCalledWith('P', 'mermaid', 12, 3);
    expect(comp.diagram()?.title).toBe('around at 3');
  });

  it('refetches when the page reads the goal again', async () => {
    create();
    await settle();
    fixture.componentRef.setInput('refreshKey', {});
    await settle();
    expect(diagrams.goalGraph).toHaveBeenCalledTimes(2);
  });

  it('shows the API error message, with the depths still to pick from', async () => {
    diagrams.goalGraph.mockRejectedValueOnce(new HttpErrorResponse({ status: 400, error: { error: 'too many goals' } }));
    create();
    await settle();
    expect(el().querySelector('[data-testid="diagram-error"]')!.textContent).toContain('too many goals');
    comp.depth.set(2);
    await settle();
    expect(el().querySelector('[data-testid="diagram-error"]')).toBeNull();
    expect(comp.diagram()?.title).toBe('around at 2');
  });

  it('downloads the graph at the depth shown as PlantUML', async () => {
    create();
    await settle();
    comp.depth.set(2);
    await settle();
    await comp.downloadPlantUml();
    expect(diagrams.goalGraph).toHaveBeenLastCalledWith('P', 'plantuml', 12, 2);
    expect(diagrams.download).toHaveBeenCalledWith(expect.objectContaining({ text: '@startuml' }), 'GO-12-goals-2');
  });

  it('keeps a failed download off a graph that was picked meanwhile', async () => {
    create();
    await settle();
    let fail: (e: unknown) => void = () => {};
    diagrams.goalGraph.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    const download = comp.downloadPlantUml();
    comp.depth.set(2);
    await settle();
    fail(new HttpErrorResponse({ status: 500 }));
    await download;
    expect(comp.error()).toBeNull();
  });

  it('has no axe-core violations', async () => {
    create();
    await settle();
    await expectNoAxeViolations(el());
  });
});
