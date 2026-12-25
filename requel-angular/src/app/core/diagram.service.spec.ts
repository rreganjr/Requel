import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { DiagramService } from './diagram.service';

describe('DiagramService (#576)', () => {
  let service: DiagramService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DiagramService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('useCaseDiagram() GETs the project use case diagram as Mermaid by default', async () => {
    const promise = service.useCaseDiagram('My Project');
    const req = httpMock.expectOne(r => r.url === '/api/projects/My%20Project/diagrams/usecases');
    expect(req.request.params.get('format')).toBe('mermaid');
    req.flush({ type: 'usecases', format: 'mermaid', title: 'Use cases', text: 'flowchart LR' });
    expect((await promise).text).toBe('flowchart LR');
  });

  it('scenarioDiagram() sends the type, format and scenarioId', async () => {
    const promise = service.scenarioDiagram('P', 7, 'sequence', 'plantuml', 12);
    const req = httpMock.expectOne(r => r.url === '/api/projects/P/use-cases/7/diagrams/sequence');
    expect(req.request.params.get('format')).toBe('plantuml');
    expect(req.request.params.get('scenarioId')).toBe('12');
    req.flush({ type: 'sequence', format: 'plantuml', title: 't', text: '@startuml' });
    await promise;
  });

  it('scenarioDiagram() leaves scenarioId off for the primary scenario', async () => {
    const promise = service.scenarioDiagram('P', 7, 'activity');
    const req = httpMock.expectOne(r => r.url === '/api/projects/P/use-cases/7/diagrams/activity');
    expect(req.request.params.has('scenarioId')).toBe(false);
    req.flush({ type: 'activity', format: 'mermaid', title: 't', text: 'flowchart TD' });
    await promise;
  });

  it('goalGraph() GETs the whole project goal graph without goal or depth', async () => {
    const promise = service.goalGraph('P');
    const req = httpMock.expectOne(r => r.url === '/api/projects/P/diagrams/goals');
    expect(req.request.params.get('format')).toBe('mermaid');
    expect(req.request.params.has('goal')).toBe(false);
    expect(req.request.params.has('depth')).toBe(false);
    req.flush({ type: 'goals', format: 'mermaid', title: 'P: goals', text: 'flowchart BT' });
    expect((await promise).text).toBe('flowchart BT');
  });

  it('goalGraph() sends the focus goal and depth (#577)', async () => {
    const promise = service.goalGraph('P', 'plantuml', 12, 2);
    const req = httpMock.expectOne(r => r.url === '/api/projects/P/diagrams/goals');
    expect(req.request.params.get('format')).toBe('plantuml');
    expect(req.request.params.get('goal')).toBe('12');
    expect(req.request.params.get('depth')).toBe('2');
    req.flush({ type: 'goals', format: 'plantuml', title: 't', text: '@startuml' });
    await promise;
  });

  it('c4Drawing() asks for the interactive view (#621)', async () => {
    const promise = service.c4Drawing('My Project', 7, 'container');
    const req = httpMock.expectOne(r => r.url.endsWith('/projects/My%20Project/diagrams/c4'));
    expect(req.request.params.toString()).toBe('system=7&view=container&interactive=true');
    req.flush({ type: 'container', format: 'mermaid', title: 't', text: 'a', drawing: 'b', nodes: [] });
    expect((await promise).drawing).toBe('b');
  });

  it('errorMessage() uses the API error text from a 400', () => {
    const e = new HttpErrorResponse({ status: 400, error: { error: 'Use case has no scenario.' } });
    expect(DiagramService.errorMessage(e)).toBe('Use case has no scenario.');
    expect(DiagramService.errorMessage(new HttpErrorResponse({ status: 404 }))).toBe('Not found.');
    expect(DiagramService.errorMessage(new Error('x'))).toBe('The diagram could not be loaded.');
  });

  it('safeFileStem() keeps file names portable', () => {
    expect(DiagramService.safeFileStem('UC-7Q2K/Place order')).toBe('UC-7Q2K_Place_order');
    expect(DiagramService.safeFileStem('')).toBe('diagram');
  });

  it('download() saves PlantUML text as .puml', async () => {
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    let name = '';
    let blob: Blob | null = null;
    created.mockImplementation((b: Blob | MediaSource) => { blob = b as Blob; return 'blob:x'; });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    service.download({ type: 'activity', format: 'plantuml', title: 't', text: '@startuml\n@enduml' }, 'UC-1-activity');
    expect(name).toBe('UC-1-activity.puml');
    expect(await blob!.text()).toBe('@startuml\n@enduml');
    click.mockRestore();
    created.mockRestore();
  });
});
