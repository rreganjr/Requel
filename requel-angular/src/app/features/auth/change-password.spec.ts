import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ChangePasswordComponent } from './change-password';
import { AuthService } from '../../core/auth.service';

describe('ChangePasswordComponent (#381)', () => {
  let auth: {
    changePassword: ReturnType<typeof vi.fn>;
    mustChangePassword: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };

  function create(required = true, attached = false) {
    auth = {
      changePassword: vi.fn().mockResolvedValue(null),
      mustChangePassword: vi.fn().mockReturnValue(required),
      logout: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [ChangePasswordComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    const fixture = TestBed.createComponent(ChangePasswordComponent);
    if (attached) document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return { fixture, comp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  function fill(comp: ChangePasswordComponent, current: string, next: string, confirm: string) {
    comp.form.setValue({ currentPassword: current, newPassword: next, confirmPassword: confirm });
  }

  it('says the change is required when the user was sent here', () => {
    const { el } = create(true);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Change your password');
    expect(el.querySelector('[data-testid="change-password-required"]')).not.toBeNull();
  });

  it('does not say so when they chose to come, and leads back to My account (#642)', () => {
    const { el } = create(false);
    expect(el.querySelector('[data-testid="change-password-required"]')).toBeNull();
    expect(el.querySelector('[data-testid="change-password-sign-out"]')).toBeNull();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('[data-testid="change-password-cancel"]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/account']);
  });

  it('goes to the first field with something to put right (#642)', async () => {
    const { fixture, comp, el } = create(true, true);
    try {
      await fixture.whenStable();
      expect(document.activeElement?.id).toBe('currentPassword');
      fill(comp, 'old', 'new-one', 'new-two');
      await comp.onSubmit();
      fixture.detectChanges();
      expect(document.activeElement?.id).toBe('confirmPassword');
      auth.changePassword.mockResolvedValue({ success: false, entity: null, entityType: null, error: 'Password not changed.',
        violations: [{ field: 'currentPassword', message: 'Current password is incorrect.' }] });
      fill(comp, 'old', 'new-one', 'new-one');
      await comp.onSubmit();
      fixture.detectChanges();
      expect(document.activeElement?.id).toBe('currentPassword');
      expect(el.querySelector('[data-testid="field-error"]')?.textContent?.trim()).toBe('Current password is incorrect.');
    } finally {
      el.remove();
    }
  });

  it('keeps the autocomplete hints password managers rely on', () => {
    const { el } = create();
    expect(['currentPassword', 'newPassword', 'confirmPassword'].map(id => el.querySelector('#' + id)?.getAttribute('autocomplete')))
      .toEqual(['current-password', 'new-password', 'new-password']);
  });

  it('is ready to try again when the server did not answer (#642)', async () => {
    const { fixture, comp, el } = create(true, true);
    try {
      auth.changePassword.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      fill(comp, 'admin', 'better-one', 'better-one');
      await comp.onSubmit();
      fixture.detectChanges();
      expect(comp.errorMessage()).toBe("Your password wasn't changed. Try again in a few minutes.");
      expect(document.activeElement).toBe(el.querySelector('[data-testid="change-password-submit"] button'));
      expect(comp.form.controls.newPassword.value).toBe('better-one');
    } finally {
      el.remove();
    }
  });

  it('sends one request however often it is submitted, with no way out until it is answered (#642)', async () => {
    const { fixture, comp, el } = create();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    let answer!: (refusal: null) => void;
    auth.changePassword.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    fill(comp, 'admin', 'better-one', 'better-one');
    const first = comp.onSubmit();
    await comp.onSubmit();
    fixture.detectChanges();
    // Signing out now would be undone by the session the answer brings.
    expect(el.querySelector<HTMLButtonElement>('[data-testid="change-password-sign-out"]')!.disabled).toBe(true);
    answer(null);
    await first;
    expect(auth.changePassword).toHaveBeenCalledTimes(1);
  });

  it('does not submit an incomplete or mismatched form', async () => {
    const { comp } = create();
    await comp.onSubmit();
    fill(comp, 'old', 'new-one', 'new-two');
    await comp.onSubmit();
    expect(auth.changePassword).not.toHaveBeenCalled();
    expect(comp.form.controls.confirmPassword.hasError('passwordMismatch')).toBe(true);
  });

  it('changes the password and goes to the dashboard', async () => {
    const { comp } = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fill(comp, 'admin', 'better-one', 'better-one');
    await comp.onSubmit();
    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: 'admin', newPassword: 'better-one', confirmPassword: 'better-one',
    });
    expect(navigate).toHaveBeenCalledWith(['/']);
    expect(comp.saving()).toBe(false);
  });

  it('shows the server refusal on the field it names', async () => {
    const { comp } = create();
    auth.changePassword.mockResolvedValue({
      success: false, entity: null, entityType: null, error: 'Password not changed.',
      violations: [{ field: 'newPassword', message: 'New password must be different from the current password.' }],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fill(comp, 'admin', 'admin', 'admin');
    await comp.onSubmit();
    expect(navigate).not.toHaveBeenCalled();
    expect(comp.form.controls.newPassword.invalid).toBe(true);
    expect(comp.errorMessage()).toBeNull();
  });

  it('shows a page-level error when the request fails', async () => {
    const { comp } = create();
    auth.changePassword.mockRejectedValue(new Error('Network down'));
    fill(comp, 'admin', 'better-one', 'better-one');
    await comp.onSubmit();
    expect(comp.errorMessage()).toBe('Network down');
  });

  it('signs out', () => {
    const { comp } = create();
    comp.onSignOut();
    expect(auth.logout).toHaveBeenCalled();
  });
});
