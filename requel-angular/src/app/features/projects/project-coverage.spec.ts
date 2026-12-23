import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectCoverageComponent } from './project-coverage';
import { TraceabilityService } from '../../core/traceability.service';
import { TraceabilityCoverageDto } from '../../models/traceability';

/** The text shown, element by element: a template keeps no space between two elements. */
const textOf = (root: Element | null | undefined) => {
  if (!root) return undefined;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walk.nextNode()) parts.push(walk.currentNode.textContent!.trim());
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ');
};

const c = (entityType: string, eligibleCount: number, withGapsCount: number): TraceabilityCoverageDto =>
  ({ entityType, eligibleCount, withGapsCount });
/** In the server's order, which isn't the page's. */
const COVERAGE = [c('Goal', 12, 2), c('UseCase', 9, 0), c('SolutionElement', 10, 10), c('Stakeholder', 5, 1),
  c('Actor', 0, 0), c('Scenario', 14, 2), c('Story', 24, 5)];

describe('ProjectCoverageComponent (#615)', () => {
  let getCoverage: ReturnType<typeof vi.fn>;
  const flush = () => new Promise(r => setTimeout(r, 0));

  async function render(name = 'Acme') {
    TestBed.configureTestingModule({ imports: [ProjectCoverageComponent],
      providers: [provideRouter([]), { provide: TraceabilityService, useValue: { getCoverage } }] });
    const fixture = TestBed.createComponent(ProjectCoverageComponent);
    fixture.componentRef.setInput('projectName', name);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const at = (id: string) => el.querySelector<HTMLElement>(`[data-testid="workspace-coverage${id}"]`);
    const text = (id: string) => textOf(at(id));
    const bar = (id: string) => Array.from(at(id)!.querySelectorAll<HTMLElement>('app-coverage-bar span'))
      .map(s => `${s.className} ${s.style.flexGrow}`);
    return { fixture, el, at, text, bar };
  }

  it('shows each type in the page\'s order with its count and a proportional bar', async () => {
    getCoverage = vi.fn().mockResolvedValue(COVERAGE);
    const { el, text, bar } = await render();
    expect(getCoverage).toHaveBeenCalledWith('Acme');
    expect(Array.from(el.querySelectorAll('.coverage-label')).map(h => h.textContent)).toEqual(
      ['Goals', 'Stories', 'Use cases', 'Actors', 'Scenarios', 'Stakeholders', 'Solution elements']);
    expect(text('-Story')).toBe('Stories 5 of 24 with gaps');
    expect(bar('-Story')).toEqual(['seg-ok 19', 'seg-gap 5']);
    expect(bar('-UseCase')).toEqual(['seg-ok 9']);
    expect(bar('-SolutionElement')).toEqual(['seg-gap 10']);
  });

  it('has no bar for a type with nothing to check, and no solution elements without a model', async () => {
    getCoverage = vi.fn().mockResolvedValue(COVERAGE.map(x => x.entityType === 'SolutionElement' ? c('SolutionElement', 0, 0) : x));
    const { at, text, bar } = await render();
    expect(text('-Actor')).toBe('Actors None to check');
    expect(at('-Actor')!.querySelector('app-coverage-bar')).toBeNull();
    expect(at('-SolutionElement')).toBeNull();
    expect(bar('-Goal')).toEqual(['seg-ok 10', 'seg-gap 2']);
  });

  it('says a type the server left out is not available, rather than without gaps', async () => {
    getCoverage = vi.fn().mockResolvedValue([c('Goal', 1, 0)]);
    const { text } = await render();
    expect(text('-Story')).toBe('Stories Not available');
  });

  it('says so while loading and when it fails, with no counts, and can be tried again', async () => {
    let fail!: (e: Error) => void;
    getCoverage = vi.fn().mockReturnValueOnce(new Promise((_, reject) => { fail = reject; })).mockResolvedValue(COVERAGE);
    const { fixture, el, at } = await render();
    expect(at('-loading')).not.toBeNull();
    fail(new Error('boom'));
    await flush();
    fixture.detectChanges();
    expect(at('-loading')).toBeNull();
    expect(at('-failed')).not.toBeNull();
    expect(el.textContent).not.toContain('with gaps');
    expect(el.querySelector('[data-testid="workspace-traceability"]')!.getAttribute('href')).toBe('/projects/Acme/traceability');
    at('-retry')!.click();
    await flush();
    fixture.detectChanges();
    expect(at('-failed')).toBeNull();
    expect(at('-Goal')).not.toBeNull();
  });

  it('drops the answer for a project that is no longer open', async () => {
    let first!: (x: TraceabilityCoverageDto[]) => void;
    getCoverage = vi.fn((name: string) => name === 'Acme' ? new Promise(r => { first = r; })
      : Promise.resolve([c('Goal', 3, 1)]));
    const { fixture, text } = await render();
    fixture.componentRef.setInput('projectName', 'Other');
    fixture.detectChanges();
    await flush();
    first(COVERAGE);
    await flush();
    fixture.detectChanges();
    expect(text('-Goal')).toBe('Goals 1 of 3 with gaps');
  });

  it('keeps the counts up during a quiet refresh', async () => {
    let second!: (x: TraceabilityCoverageDto[]) => void;
    getCoverage = vi.fn().mockResolvedValueOnce(COVERAGE).mockReturnValue(new Promise(r => { second = r; }));
    const { fixture, at, text } = await render();
    void fixture.componentInstance.load(true);
    fixture.detectChanges();
    expect(at('-loading')).toBeNull();
    expect(text('-Goal')).toBe('Goals 2 of 12 with gaps');
    second([c('Goal', 13, 3)]);
    await flush();
    fixture.detectChanges();
    expect(text('-Goal')).toBe('Goals 3 of 13 with gaps');
  });
});
