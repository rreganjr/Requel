import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { UseCaseDiagramsComponent } from './use-case-diagrams';
import { DiagramService } from '../../core/diagram.service';
import { MERMAID_RENDERER } from '../../shared/mermaid-renderer';
import { ThemeService } from '../../core/theme.service';

const flush = () => new Promise(r => setTimeout(r, 0));

describe('UseCaseDiagramsComponent (#576, #625)', () => {
  let diagrams: { scenarioDiagram: ReturnType<typeof vi.fn>; download: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<UseCaseDiagramsComponent>;
  let comp: UseCaseDiagramsComponent;

  function create(scenarioId: number | null = null) {
    TestBed.configureTestingModule({
      imports: [UseCaseDiagramsComponent],
      providers: [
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
    fixture.componentRef.setInput('scenarioId', scenarioId);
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
      scenarioDiagram: vi.fn().mockImplementation((_p, _u, type, format) =>
        Promise.resolve({ type, format, title: `${type} title`, text: format === 'plantuml' ? '@startuml' : `${type} text` })),
      download: vi.fn(),
    };
  });

  it("draws the primary scenario's activity diagram first", async () => {
    create();
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenCalledExactlyOnceWith('P', 7, 'activity', 'mermaid', null);
    expect(comp.diagram()?.text).toBe('activity text');
    expect(el().querySelector('[data-testid="use-case-diagram-activity"]')).not.toBeNull();
  });

  it('draws the sequence diagram when Sequence is picked', async () => {
    create();
    await settle();
    el().querySelector<HTMLElement>('[data-testid="use-case-diagram-tab-sequence"]')!.closest<HTMLElement>('button, [role="button"], p-togglebutton')!.click();
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'sequence', 'mermaid', null);
    expect(el().querySelector('[data-testid="use-case-diagram-sequence"]')).not.toBeNull();
  });

  it('follows the scenario the page selects, and keeps the type', async () => {
    create();
    comp.type.set('sequence');
    await settle();
    fixture.componentRef.setInput('scenarioId', 41);
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'sequence', 'mermaid', 41);
  });

  it('ignores a diagram that arrives after another scenario was selected', async () => {
    const answers: ((text: string) => void)[] = [];
    diagrams.scenarioDiagram.mockImplementation((_p, _u, type, format) =>
      new Promise(resolve => answers.push(text => resolve({ type, format, title: text, text }))));
    create();
    fixture.componentRef.setInput('scenarioId', 41);
    fixture.detectChanges();
    answers[1]('the second');
    await settle();
    answers[0]('the first');
    await settle();
    expect(comp.diagram()?.text).toBe('the second');
    expect(comp.loading()).toBe(false);
  });

  it('draws again when the page reloads', async () => {
    create();
    await settle();
    fixture.componentRef.setInput('refreshKey', {});
    await settle();
    expect(diagrams.scenarioDiagram).toHaveBeenCalledTimes(2);
  });

  it('says why a diagram cannot be drawn', async () => {
    diagrams.scenarioDiagram.mockRejectedValue(
      new HttpErrorResponse({ status: 400, error: { error: 'Use case has no scenario.' } }));
    create();
    await settle();
    expect(el().querySelector('[data-testid="diagram-error"]')!.textContent).toContain('Use case has no scenario.');
  });

  it('downloads the shown diagram as PlantUML', async () => {
    create(41);
    comp.type.set('sequence');
    await settle();
    await comp.downloadPlantUml();
    expect(diagrams.scenarioDiagram).toHaveBeenLastCalledWith('P', 7, 'sequence', 'plantuml', 41);
    expect(diagrams.download).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'plantuml', text: '@startuml' }), 'UC-7-sequence');
  });
});
