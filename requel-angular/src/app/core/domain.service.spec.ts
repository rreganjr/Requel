import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { DomainService } from './domain.service';

describe('DomainService (#514)', () => {
  let service: DomainService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DomainService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the domains and reads one by its key', async () => {
    const list = service.list();
    http.expectOne('/api/domains').flush([]);
    expect(await list).toEqual([]);
    const one = service.get('web app');
    http.expectOne('/api/domains/web%20app').flush({ key: 'web app' });
    expect((await one).key).toBe('web app');
  });

  it('#644: adds a domain at the version that was reviewed', async () => {
    const result = service.add('Shop', 'web', 3);
    const request = http.expectOne('/api/commands/AddDomain');
    expect(request.request.body).toEqual({ projectName: 'Shop', domainKey: 'web', expectedVersion: 3 });
    request.flush({ success: true, entity: { outcome: 'ADDED' } });
    expect((await result).entity?.outcome).toBe('ADDED');
  });
});
