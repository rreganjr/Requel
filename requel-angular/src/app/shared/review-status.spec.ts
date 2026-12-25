import { TestBed } from '@angular/core/testing';
import { ReviewStatusComponent } from './review-status';
import { PermissionService } from '../core/permission.service';
import { ReviewService } from '../core/review.service';
import { ReviewDto, ReviewedEntity } from '../models/review';
import { CommandResult } from '../models/command';
import { expectNoAxeViolations } from './testing/a11y';

describe('ReviewStatusComponent (#501)', () => {
  let perms: { canEdit: boolean; canApprove: boolean };
  let reviewService: { setStatus: ReturnType<typeof vi.fn>; approve: ReturnType<typeof vi.fn>; revoke: ReturnType<typeof vi.fn> };

  const ok = (review: ReviewDto, version = 8): CommandResult<ReviewedEntity> =>
    ({ success: true, entityType: 'Goal', entity: { id: 5, version, review }, error: null, violations: null });

  function render(review: ReviewDto | null, setup?: () => void) {
    perms = { canEdit: true, canApprove: true };
    reviewService = { setStatus: vi.fn(), approve: vi.fn(), revoke: vi.fn() };
    setup?.();
    TestBed.configureTestingModule({
      imports: [ReviewStatusComponent],
      providers: [
        { provide: PermissionService, useValue: {
          canEdit: () => perms.canEdit, canApprove: () => perms.canApprove } },
        { provide: ReviewService, useValue: reviewService },
      ],
    });
    const fixture = TestBed.createComponent(ReviewStatusComponent);
    fixture.componentRef.setInput('projectName', 'Acme');
    fixture.componentRef.setInput('entityType', 'Goal');
    fixture.componentRef.setInput('entityId', 5);
    fixture.componentRef.setInput('version', 7);
    fixture.componentRef.setInput('review', review);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
    const click = async (id: string) => {
      (q(id)!.querySelector('button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, q, click };
  }

  it('renders nothing without a review status (a new entity)', () => {
    const { q } = render(null);
    expect(q('review-status')).toBeNull();
  });

  it('a draft: the Draft badge, Submit for review and Approve', () => {
    const { q } = render({ status: 'Draft', changedSinceApproval: false, blockingIssues: [] });
    expect(q('review-status-badge')!.textContent).toContain('Draft');
    expect(q('review-submit')).not.toBeNull();
    expect(q('review-approve')!.textContent).toContain('Approve');
    expect(q('review-revoke')).toBeNull();
    expect(q('review-back-to-draft')).toBeNull();
    expect(q('review-status-approved-by')).toBeNull();
  });

  it('in review: Back to draft and Approve', () => {
    const { q } = render({ status: 'InReview', changedSinceApproval: false, blockingIssues: [] });
    expect(q('review-status-badge')!.textContent).toContain('In review');
    expect(q('review-back-to-draft')).not.toBeNull();
    expect(q('review-submit')).toBeNull();
    expect(q('review-approve')).not.toBeNull();
  });

  it('approved: who and when, Revoke, and no Approve while unchanged', () => {
    const { q } = render({ status: 'Approved', approvedBy: 'Pat Owner', approvedAt: '2026-11-20T10:00:00Z',
      changedSinceApproval: false, blockingIssues: [] });
    expect(q('review-status-approved-by')!.textContent).toContain('Approved by Pat Owner on Nov 20, 2026');
    expect(q('review-revoke')).not.toBeNull();
    expect(q('review-approve')).toBeNull();
    expect(q('review-status-changed')).toBeNull();
  });

  it('approved and changed since: the Changed tag and Re-approve', () => {
    const { q } = render({ status: 'Approved', approvedBy: 'Pat Owner', changedSinceApproval: true, blockingIssues: [] });
    expect(q('review-status-changed')!.textContent).toContain('Changed since approval');
    expect(q('review-approve')!.textContent).toContain('Re-approve');
  });

  it('an approver unknown on this install reads as "an unknown user"', () => {
    const { q } = render({ status: 'Approved', approvedBy: null, changedSinceApproval: false });
    expect(q('review-status-approved-by')!.textContent).toContain('Approved by an unknown user');
  });

  it('open must-resolve issues disable Approve and are listed, a step\'s named', () => {
    const { q, el } = render({ status: 'Draft', changedSinceApproval: false, blockingIssues: [
      { issueId: 1, text: 'Measured how?', entityType: 'Goal', entityId: 5, entityName: 'Cut costs' },
      { issueId: 2, text: 'Which payment types?', entityType: 'Step', entityId: 9, entityName: 'Clerk takes payment' },
    ] });
    const approve = q('review-approve')!.querySelector('button') as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    const items = Array.from(el.querySelectorAll('[data-testid="review-blocker"]')).map(li => li.textContent!.trim());
    expect(items[0]).toBe('Measured how?');
    expect(items[1]).toContain('Which payment types?');
    expect(items[1]).toContain('on step “Clerk takes payment”');
    expect(q('review-blockers')!.textContent).toContain('these must-resolve issues are open');
  });

  it('only Edit: Submit, no Approve; only Approve: no Submit', () => {
    let r = render({ status: 'Draft', changedSinceApproval: false }, () => { perms.canApprove = false; });
    expect(r.q('review-submit')).not.toBeNull();
    expect(r.q('review-approve')).toBeNull();
    TestBed.resetTestingModule();
    r = render({ status: 'Draft', changedSinceApproval: false }, () => { perms.canEdit = false; });
    expect(r.q('review-submit')).toBeNull();
    expect(r.q('review-approve')).not.toBeNull();
  });

  it('drops an answer for the entity that was on the page before, with its error (#627)', async () => {
    let answer: (result: unknown) => void = () => {};
    const { fixture, click, q } = render({ status: 'Draft', changedSinceApproval: false }, () => {
      reviewService.approve.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
      reviewService.setStatus.mockResolvedValue({ success: false, status: 409, code: 'STALE_VERSION', error: 'stale' });
    });
    const emitted: ReviewedEntity[] = [];
    fixture.componentInstance.changed.subscribe(e => emitted.push(e));
    await click('review-submit');
    expect(q('review-status-error')).not.toBeNull();
    const approving = fixture.componentInstance.approve();
    fixture.componentRef.setInput('entityId', 6);
    fixture.detectChanges();
    expect(q('review-status-error')).toBeNull();
    expect(fixture.componentInstance.busy()).toBe(false);
    answer(ok({ status: 'Approved', changedSinceApproval: false }));
    await approving;
    expect(emitted).toEqual([]);
  });

  it('Submit for review sends SetReviewStatus with the version and emits the result', async () => {
    const after: ReviewDto = { status: 'InReview', changedSinceApproval: false };
    const { fixture, click } = render({ status: 'Draft', changedSinceApproval: false },
      () => reviewService.setStatus.mockResolvedValue(ok(after)));
    const emitted: ReviewedEntity[] = [];
    fixture.componentInstance.changed.subscribe(e => emitted.push(e));
    await click('review-submit');
    expect(reviewService.setStatus).toHaveBeenCalledWith('Acme', 'Goal', 5, 7, 'InReview');
    expect(emitted).toEqual([{ id: 5, version: 8, review: after }]);
  });

  it('Approve, Revoke and Back to draft send their commands', async () => {
    const r1 = render({ status: 'InReview', changedSinceApproval: false },
      () => {
        reviewService.approve.mockResolvedValue(ok({ status: 'Approved', changedSinceApproval: false }));
        reviewService.setStatus.mockResolvedValue(ok({ status: 'Draft', changedSinceApproval: false }));
      });
    await r1.click('review-approve');
    expect(reviewService.approve).toHaveBeenCalledWith('Acme', 'Goal', 5, 7);
    await r1.click('review-back-to-draft');
    expect(reviewService.setStatus).toHaveBeenCalledWith('Acme', 'Goal', 5, 7, 'Draft');
    TestBed.resetTestingModule();
    const r2 = render({ status: 'Approved', changedSinceApproval: false },
      () => reviewService.revoke.mockResolvedValue(ok({ status: 'Draft', changedSinceApproval: false })));
    await r2.click('review-revoke');
    expect(reviewService.revoke).toHaveBeenCalledWith('Acme', 'Goal', 5, 7);
  });

  it('a stale version or a refusal shows its message and emits nothing', async () => {
    const { fixture, click, q } = render({ status: 'Draft', changedSinceApproval: false }, () =>
      reviewService.approve
        .mockResolvedValueOnce({ success: false, entityType: null, entity: null, error: 'stale', violations: null,
          status: 409, code: 'STALE_VERSION' })
        .mockResolvedValueOnce({ success: false, entityType: null, entity: null,
          error: 'Can\'t approve "Cut costs" while 1 must-resolve issue is open: #1 Measured how?',
          violations: null, status: 409, code: 'CONFLICT' }));
    const emitted: ReviewedEntity[] = [];
    fixture.componentInstance.changed.subscribe(e => emitted.push(e));
    await click('review-approve');
    expect(q('review-status-error')!.textContent).toContain('Someone else changed this');
    await click('review-approve');
    expect(q('review-status-error')!.textContent).toContain('Measured how?');
    expect(emitted).toEqual([]);
  });

  describe('accessibility', () => {
    const states: [string, ReviewDto][] = [
      ['draft', { status: 'Draft', changedSinceApproval: false, blockingIssues: [] }],
      ['blocked', { status: 'InReview', changedSinceApproval: false, blockingIssues: [
        { issueId: 1, text: 'Measured how?', entityType: 'Goal', entityId: 5, entityName: 'Cut costs' }] }],
      ['changed', { status: 'Approved', approvedBy: 'Pat', approvedAt: '2026-11-20T10:00:00Z', changedSinceApproval: true }],
    ];
    for (const [name, review] of states) {
      it(`has no axe-core violations: ${name}`, async () => {
        const { el } = render(review);
        await expectNoAxeViolations(el);
      });
    }
  });
});
