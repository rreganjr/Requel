import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ScenarioService } from './scenario.service';

describe('ScenarioService', () => {
  let service: ScenarioService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ScenarioService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('listScenarios() sends GET to the project scenarios endpoint', async () => {
    const promise = service.listScenarios('My Project');
    const req = httpMock.expectOne('/api/projects/My%20Project/scenarios');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'Successful login', text: null, type: 'Primary', steps: [] }]);
    const result = await promise;
    expect(result[0].name).toBe('Successful login');
  });

  it('getScenario() sends GET to the individual scenario endpoint', async () => {
    const promise = service.getScenario('My Project', 9);
    const req = httpMock.expectOne('/api/projects/My%20Project/scenarios/9');
    req.flush({ id: 9, name: 'Failed login', text: null, type: 'Alternative', steps: [] });
    const result = await promise;
    expect(result.id).toBe(9);
  });

  it('listSteps() sends GET to the project steps endpoint (#483)', async () => {
    const steps = [{ id: 40, name: 'Download the receipt', text: null, scenarioType: 'Primary', usedIn: 2 }];
    const promise = service.listSteps('My Project');
    const req = httpMock.expectOne('/api/projects/My%20Project/steps');
    expect(req.request.method).toBe('GET');
    req.flush(steps);
    expect(await promise).toEqual(steps);
  });

  it('nameTakenBy() looks through the steps and the scenarios, but not at the item itself (#628)', async () => {
    const ask = (name: string, id: number | null) => {
      const answer = service.nameTakenBy('P', name, id);
      httpMock.expectOne('/api/projects/P/steps').flush([{ id: 40, name: 'Download the receipt' }]);
      httpMock.expectOne('/api/projects/P/scenarios').flush([{ id: 9, name: 'Failed login' }]);
      return answer;
    };
    expect(await ask(' download THE receipt ', null)).toBe('step');
    expect(await ask('failed login', 40)).toBe('scenario');
    expect(await ask('Download the receipt', 40)).toBeNull();
    expect(await ask('Something else', null)).toBeNull();
  });
});
