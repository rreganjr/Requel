import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ListViewOption, ListViewToggleComponent } from './list-view-toggle';
import { expectNoAxeViolations } from './testing/a11y';

const OPTIONS: ListViewOption[] = [
  { label: 'Table', value: 'table', icon: 'pi pi-table' },
  { label: 'Graph', value: 'graph', icon: 'pi pi-sitemap' },
];

@Component({
  standalone: true,
  imports: [ListViewToggleComponent],
  template: `<app-list-view-toggle [options]="options" [(value)]="view" ariaLabel="Show goals as" testid="toggle" />`,
})
class HostComponent {
  options = OPTIONS;
  view = signal('');
}

describe('ListViewToggleComponent (#576/#577)', () => {
  let queryParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let router: Router;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fixture: any;

  beforeEach(() => {
    queryParams$ = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams$.asObservable() } },
      ],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  const toggle = () => fixture.debugElement.children[0].componentInstance as ListViewToggleComponent;

  it('starts on the first option without a view parameter', () => {
    expect(fixture.componentInstance.view()).toBe('table');
  });

  it('follows the view parameter, and ignores one it does not offer', () => {
    queryParams$.next(convertToParamMap({ view: 'graph' }));
    expect(fixture.componentInstance.view()).toBe('graph');
    queryParams$.next(convertToParamMap({ view: 'diagram' }));
    expect(fixture.componentInstance.view()).toBe('table');
  });

  it('keeps the choice in the query string, leaving it off for the first option', () => {
    toggle().choose('graph');
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { view: 'graph' }, queryParamsHandling: 'merge', replaceUrl: true }));
    toggle().choose('table');
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { view: null } }));
  });

  it('labels the group and shows each option', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const group = el.querySelector('[data-testid="toggle"]')!;
    expect(group.getAttribute('aria-label')).toBe('Show goals as');
    expect(group.textContent).toContain('Table');
    expect(group.textContent).toContain('Graph');
    await expectNoAxeViolations(el);
  });
});
