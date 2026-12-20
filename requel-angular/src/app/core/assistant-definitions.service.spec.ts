import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AssistantDefinitionsService } from './assistant-definitions.service';
import { CommandService } from './command.service';

describe('AssistantDefinitionsService (#264, #370)', () => {
  let service: AssistantDefinitionsService;
  let http: HttpTestingController;
  let execute: ReturnType<typeof vi.fn>;
  const ORG = { kind: 'organization', name: 'Acme Co' } as const;

  beforeEach(() => {
    execute = vi.fn().mockResolvedValue({ success: true });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: CommandService, useValue: { execute } }],
    });
    service = TestBed.inject(AssistantDefinitionsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads a project\'s definitions under the project, and an organization\'s under admin', async () => {
    const projectList = service.list('Proj A');
    http.expectOne('/api/projects/Proj%20A/definitions').flush([]);
    await projectList;
    const orgList = service.list(ORG);
    http.expectOne('/api/admin/organizations/Acme%20Co/definitions').flush([]);
    await orgList;
    const one = service.get(ORG, 'house-style');
    http.expectOne('/api/admin/organizations/Acme%20Co/definitions/house-style')
      .flush({ definition: null, bundled: null });
    await one;
  });

  it('names the project or the organization in each command', async () => {
    const draft = { kind: 'POLICY' as const, key: 'house-style', displayName: 'House style',
      scope: [], contextProviders: ['entity'], contextBudgets: {}, instructions: 'x',
      vocabulary: [], localOnly: false };
    await service.create('Proj A', draft);
    expect(execute).toHaveBeenLastCalledWith('CreateAssistantDefinition',
      expect.objectContaining({ projectName: 'Proj A', key: 'house-style' }));
    await service.create(ORG, draft);
    expect(execute).toHaveBeenLastCalledWith('CreateAssistantDefinition',
      expect.objectContaining({ organizationName: 'Acme Co' }));
    await service.edit(ORG, 3, draft);
    expect(execute).toHaveBeenLastCalledWith('EditAssistantDefinition',
      expect.objectContaining({ organizationName: 'Acme Co', version: 3 }));
    await service.fork(ORG, 'ai-review-goal');
    expect(execute).toHaveBeenLastCalledWith('ForkAssistantDefinition',
      { organizationName: 'Acme Co', key: 'ai-review-goal' });
    await service.revert(ORG, 'ai-review-goal', 2);
    expect(execute).toHaveBeenLastCalledWith('RevertAssistantDefinition',
      { organizationName: 'Acme Co', key: 'ai-review-goal', version: 2 });
    await service.delete('Proj A', 'house-style', 1);
    expect(execute).toHaveBeenLastCalledWith('DeleteAssistantDefinition',
      { projectName: 'Proj A', key: 'house-style', version: 1 });
  });
});
