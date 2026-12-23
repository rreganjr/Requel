import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ActorListComponent } from './actor-list';
import { ActorService } from '../../core/actor.service';
import { PermissionService } from '../../core/permission.service';

const MOCK_ACTORS = [
  { id: 1, version: 0, name: 'Customer', text: 'End user.', createdBy: null,
    goals: null, referencedByUseCases: null, referencedByStories: null },
  { id: 2, version: 0, name: 'Admin', text: 'Administrator.', createdBy: null,
    goals: null, referencedByUseCases: null, referencedByStories: null }
];

const flush = () => new Promise(r => setTimeout(r, 0));

describe('ActorListComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let actorServiceMock: { listActors: ReturnType<typeof vi.fn> };
  let permissionServiceMock: { loadForProject: ReturnType<typeof vi.fn>; canEdit: ReturnType<typeof vi.fn> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;
  let comp: ActorListComponent;
  let router: Router;

  beforeEach(() => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ name: 'proj1' }));

    actorServiceMock = { listActors: vi.fn().mockResolvedValue(MOCK_ACTORS) };
    permissionServiceMock = {
      loadForProject: vi.fn().mockResolvedValue(undefined),
      canEdit: vi.fn().mockReturnValue(true)
    };

    TestBed.configureTestingModule({
      imports: [ActorListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParamMap: new BehaviorSubject(convertToParamMap({})).asObservable() } },
        { provide: ActorService, useValue: actorServiceMock },
        { provide: PermissionService, useValue: permissionServiceMock }
      ]
    });
    fixture = TestBed.createComponent(ActorListComponent);
    comp = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('actors() populated from actorService.listActors on init', async () => {
    fixture.detectChanges();
    await flush();
    expect(actorServiceMock.listActors).toHaveBeenCalledWith('proj1');
    expect(comp.actors().length).toBe(2);
    expect(comp.actors()[0].name).toBe('Customer');
    expect(comp.loading()).toBe(false);
  });

  it('canEdit() reflects permissionService.canEdit("Actor")', async () => {
    fixture.detectChanges();
    await flush();
    expect(permissionServiceMock.canEdit).toHaveBeenCalledWith('Actor');
    expect(comp.canEdit()).toBe(true);
  });

  it('shows each kind, Person for an actor with none (#611)', async () => {
    actorServiceMock.listActors.mockResolvedValue([{ ...MOCK_ACTORS[0], kind: 'SYSTEM' }, MOCK_ACTORS[1]]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr.dt-row')];
    expect(rows.map(r => r.querySelectorAll('td')[2].textContent?.trim())).toEqual(['Person', 'System']);
  });

  it('onRowSelect navigates to actor editor', async () => {
    fixture.detectChanges();
    await flush();
    comp.onRowSelect({ data: MOCK_ACTORS[0] });
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors', 1],
      { state: { listUrl: '/projects/proj1/actors' } });
  });

  it('onNewActor navigates to new actor', async () => {
    fixture.detectChanges();
    await flush();
    comp.onNewActor();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors', 'new'],
      { state: { listUrl: '/projects/proj1/actors' } });
  });

  it('errorMessage set when listActors throws', async () => {
    actorServiceMock.listActors.mockRejectedValue(new Error('Network error'));
    fixture.detectChanges();
    await flush();
    expect(comp.errorMessage()).toBe('Failed to load actors.');
    expect(comp.loading()).toBe(false);
  });

  it('renders the name as a real link and still navigates on row click (issue #129)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    // AC #2 - the name cell is a real link to the detail route
    const link = el.querySelector('tbody tr.dt-row a.rq-item-link') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.textContent?.trim()).toBe('Admin');
    expect(link.getAttribute('href')).toBe('/projects/proj1/actors/2');

    // AC #3 - whole-row click still navigates to the same target (kept as a convenience)
    const row = el.querySelector('tbody tr.dt-row') as HTMLElement;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'proj1', 'actors', 2],
      { state: { listUrl: '/projects/proj1/actors' } });
  });
});
