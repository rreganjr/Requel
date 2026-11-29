import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ReviewFilterComponent, matchesReviewFilter } from './review-filter';
import { ReviewCellComponent } from './review-cell';
import { expectNoAxeViolations } from './testing/a11y';

describe('matchesReviewFilter (#501)', () => {
  it('no filter passes everything, a missing review counts as Draft', () => {
    expect(matchesReviewFilter(undefined, null)).toBe(true);
    expect(matchesReviewFilter(undefined, 'Draft')).toBe(true);
    expect(matchesReviewFilter(null, 'Approved')).toBe(false);
  });

  it('a status matches that status; Changed matches approved entities changed since', () => {
    expect(matchesReviewFilter({ status: 'InReview', changedSinceApproval: false }, 'InReview')).toBe(true);
    expect(matchesReviewFilter({ status: 'Approved', changedSinceApproval: false }, 'Changed')).toBe(false);
    expect(matchesReviewFilter({ status: 'Approved', changedSinceApproval: true }, 'Changed')).toBe(true);
    expect(matchesReviewFilter({ status: 'Approved', changedSinceApproval: true }, 'Approved')).toBe(true);
  });
});

describe('ReviewFilterComponent (#501)', () => {
  function render(review: string | null) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(review ? { review } : {}));
    const router = { navigate: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [ReviewFilterComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { queryParamMap } },
        { provide: Router, useValue: router },
      ],
    });
    const fixture = TestBed.createComponent(ReviewFilterComponent);
    fixture.detectChanges();
    return { fixture, router, queryParamMap };
  }

  it('takes its value from the review query parameter, ignoring an unknown one', () => {
    expect(render('Changed').fixture.componentInstance.value()).toBe('Changed');
    TestBed.resetTestingModule();
    expect(render('Bogus').fixture.componentInstance.value()).toBeNull();
  });

  it('a choice updates the value and the query parameter; clearing removes it', () => {
    const { fixture, router } = render(null);
    fixture.componentInstance.choose('Approved');
    expect(fixture.componentInstance.value()).toBe('Approved');
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: { review: 'Approved' }, queryParamsHandling: 'merge', replaceUrl: true }));
    fixture.componentInstance.choose(null);
    expect(fixture.componentInstance.value()).toBeNull();
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { review: null } }));
  });

  it('has no axe-core violations', async () => {
    const { fixture } = render(null);
    await expectNoAxeViolations(fixture.nativeElement);
  });
});

describe('ReviewCellComponent (#501)', () => {
  function render(review: unknown) {
    TestBed.configureTestingModule({ imports: [ReviewCellComponent] });
    const fixture = TestBed.createComponent(ReviewCellComponent);
    fixture.componentRef.setInput('review', review);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the status, Draft when there is none, and flags a changed approval', async () => {
    expect(render(null).textContent).toContain('Draft');
    TestBed.resetTestingModule();
    expect(render({ status: 'InReview', changedSinceApproval: false }).textContent).toContain('In review');
    TestBed.resetTestingModule();
    const el = render({ status: 'Approved', changedSinceApproval: true });
    expect(el.textContent).toContain('Approved');
    expect(el.querySelector('[data-testid="review-cell-changed"]')!.getAttribute('aria-label'))
      .toBe('Changed since approval');
    await expectNoAxeViolations(el);
  });
});
