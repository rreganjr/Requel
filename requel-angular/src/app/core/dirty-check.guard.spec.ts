import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap } from '@angular/router';
import { dirtyCheckGuard, DirtyCheckable, whenLeavingTheForm } from './dirty-check.guard';

const cleanComponent: DirtyCheckable = { hasUnsavedChanges: () => false };
const dirtyComponent: DirtyCheckable = { hasUnsavedChanges: () => true };

describe('dirtyCheckGuard', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it('returns true immediately when the component has no unsaved changes', () => {
    const result = TestBed.runInInjectionContext(() =>
      dirtyCheckGuard(cleanComponent, {} as any, {} as any, {} as any)
    );
    expect(result).toBe(true);
  });

  it('returns the confirm() result (true) when the user acknowledges leaving', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const result = TestBed.runInInjectionContext(() =>
      dirtyCheckGuard(dirtyComponent, {} as any, {} as any, {} as any)
    );
    expect(result).toBe(true);
    expect(window.confirm).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('returns false when the user cancels the confirm dialog', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const result = TestBed.runInInjectionContext(() =>
      dirtyCheckGuard(dirtyComponent, {} as any, {} as any, {} as any)
    );
    expect(result).toBe(false);
    vi.restoreAllMocks();
  });
});

describe('whenLeavingTheForm (#625)', () => {
  const page = (id: string, query: Record<string, string> = {}) =>
    ({ params: { name: 'P', useCaseId: id }, queryParamMap: convertToParamMap(query) }) as unknown as ActivatedRouteSnapshot;

  it('asks when the form is left, and when another item is opened', () => {
    expect(whenLeavingTheForm(page('30', { edit: 'details' }), page('30'))).toBe(true);
    expect(whenLeavingTheForm(page('30', { edit: 'details' }), page('30', { tab: 'actors' }))).toBe(true);
    expect(whenLeavingTheForm(page('30'), page('31'))).toBe(true);
  });

  it('does not ask when the form is opened, or a tab or a scenario is picked', () => {
    expect(whenLeavingTheForm(page('30'), page('30', { edit: 'details' }))).toBe(false);
    expect(whenLeavingTheForm(page('30'), page('30', { tab: 'actors' }))).toBe(false);
    expect(whenLeavingTheForm(page('30', { tab: 'actors' }), page('30', { scenario: 'SC-1' }))).toBe(false);
  });
});
