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

  it('shows each kind beside the name, Person for an actor with none (#611, #630)', async () => {
    actorServiceMock.listActors.mockResolvedValue([{ ...MOCK_ACTORS[0], kind: 'SYSTEM' }, MOCK_ACTORS[1]]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr.dt-row')];
    expect(rows.map(r => r.querySelector('.dt-item-tag')?.textContent?.trim())).toEqual(['Person', 'System']);
    expect(rows.map(r => r.querySelector('.rq-icon-tile i')?.className)).toEqual(['pi pi-user', 'pi pi-server']);
  });

  it('shows where each actor is used, sorts by it, and says when it is not (#630)', async () => {
    actorServiceMock.listActors.mockResolvedValue([
      { ...MOCK_ACTORS[0], useCaseCount: 2, storyCount: 1 }, { ...MOCK_ACTORS[1], useCaseCount: 0, storyCount: 0 },
      { ...MOCK_ACTORS[1], id: 3, name: 'Courier', useCaseCount: 0, storyCount: 2 },
    ]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const usage = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="actor-usage"]')]
      .map(e => e.textContent);
    expect(usage()).toEqual(['No use cases or stories', '2 stories', '2 use cases · 1 story']);
    expect(comp.actors().map(a => a.usedIn)).toEqual([3, 0, 2]);
  });

  it('shows each actor\'s review status and filters by it (#501)', async () => {
    actorServiceMock.listActors.mockResolvedValue([
      { ...MOCK_ACTORS[0], review: { status: 'Approved', changedSinceApproval: true } }, MOCK_ACTORS[1],
    ]);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect([...el.querySelectorAll('[data-testid="review-cell"]')].map(c => c.textContent?.trim())).toEqual(['Draft', 'Approved']);
    expect(el.querySelector('[data-testid="review-filter"]')).not.toBeNull();
    comp.reviewFilter.set('Changed');
    expect(comp.reviewFiltered().map(a => a.id)).toEqual([1]);
  });

  it('has an Open actor link in each row, which keeps the list to come back to (#630)', async () => {
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="actor-open"]') as HTMLAnchorElement;
    expect(link.getAttribute('aria-label')).toBe('Open actor: Admin');
    expect(link.getAttribute('href')).toBe('/projects/proj1/actors/2');
  });

  it('onRowSelect navigates to actor editor', async () => {
    fixture.detectChanges();
    await flush();
    comp.onRowSelect(comp.actors()[0]);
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
