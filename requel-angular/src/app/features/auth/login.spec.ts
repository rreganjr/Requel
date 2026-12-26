import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginComponent } from './login';
import { AuthService } from '../../core/auth.service';

describe('LoginComponent', () => {
  let authServiceMock: {
    login: ReturnType<typeof vi.fn>;
    mustChangePassword: ReturnType<typeof vi.fn>;
  };
  let comp: LoginComponent;

  beforeEach(() => {
    authServiceMock = {
      login: vi.fn().mockResolvedValue(undefined),
      mustChangePassword: vi.fn().mockReturnValue(false),
    };

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    comp = fixture.componentInstance;
  });

  afterEach(() => document.querySelectorAll('app-login').forEach(e => e.remove()));

  /** Fills the reactive form the way a user would leave it. */
  function fill(username: string, password: string): void {
    comp.form.setValue({ username, password });
  }

  it('renders exactly one <h1> page title and no <h2> (issue #135)', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelectorAll('h2').length).toBe(0);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Sign in');
    expect(el.querySelector('[below]')?.textContent).toBe('Need help signing in? Contact your Requel administrator.');
  });

  it('onLogin() calls authService.login with the entered credentials', async () => {
    fill('admin', 'secret');
    await comp.onLogin();
    expect(authServiceMock.login).toHaveBeenCalledWith({ username: 'admin', password: 'secret' });
  });

  it('goes to the dashboard after a normal sign-in', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fill('admin', 'secret');
    await comp.onLogin();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('goes to change-password when the user must change it (#381)', async () => {
    authServiceMock.mustChangePassword.mockReturnValue(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fill('admin', 'admin');
    await comp.onLogin();
    expect(navigate).toHaveBeenCalledWith(['/change-password']);
    expect(comp.error()).toBeNull();
  });

  it('has no error and is not busy after a sign-in', async () => {
    fill('admin', 'secret');
    await comp.onLogin();
    expect(comp.error()).toBeNull();
    expect(comp.loading()).toBe(false);
  });

  describe('when it fails (#642)', () => {
    async function open() {
      const fixture = TestBed.createComponent(LoginComponent);
      const el = fixture.nativeElement as HTMLElement;
      document.body.appendChild(el);
      const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
      };
      await settle();
      const input = (id: string) => el.querySelector<HTMLInputElement>('#' + id)!;
      const type = (id: string, text: string) => {
        input(id).value = text;
        input(id).dispatchEvent(new Event('input'));
      };
      const submit = async () => {
        el.querySelector('form')!.dispatchEvent(new Event('submit'));
        await settle();
        await settle();
      };
      const error = () => {
        const said = Array.from(el.querySelectorAll('[data-testid="login-error"] p')).map(p => p.textContent);
        return said.length ? said.join(' ') : undefined;
      };
      return { el, input, type, submit, error };
    }

    const response = (status: number) => new HttpErrorResponse({ status, statusText: 'x', url: '/api/auth/login' });

    it('puts the cursor in the username field when the page opens', async () => {
      const { input } = await open();
      expect(document.activeElement).toBe(input('username'));
    });

    it('leaves it alone on a phone, where that brings up the keyboard', async () => {
      const original = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({ matches: query === '(pointer: coarse)' })) as typeof matchMedia;
      try {
        await open();
        expect(document.activeElement).toBe(document.body);
      } finally {
        window.matchMedia = original;
      }
    });

    it('says so once for the pair, keeps the username, and is ready for the password again', async () => {
      authServiceMock.login.mockRejectedValue(response(401));
      const { el, input, type, submit, error } = await open();
      type('username', 'nina.patel');
      type('password', 'wrong');
      await submit();
      expect(error()).toBe("Couldn't sign in Check your username and password, then try again.");
      expect(input('username').value).toBe('nina.patel');
      expect(input('password').value).toBe('');
      expect(document.activeElement).toBe(input('password'));
      expect(el.querySelectorAll('[data-testid="field-error"]')).toHaveLength(0);
      expect(input('password').getAttribute('aria-invalid')).toBe('false');
    });

    it.each([
      [503, "The server couldn't check your username and password. Try again in a few minutes."],
      [0, "Requel can't be reached. Check your connection, then try again."],
    ])('does not blame the password for a %i, and keeps it', async (status, message) => {
      authServiceMock.login.mockRejectedValue(response(status));
      const { el, input, type, submit, error } = await open();
      type('username', 'nina.patel');
      type('password', 'right');
      await submit();
      expect(error()).toBe(`Sign-in is unavailable ${message}`);
      expect(input('password').value).toBe('right');
      expect(document.activeElement).toBe(el.querySelector('[data-testid="login-submit"] button'));
    });

    it('shows the message for too many attempts as the server gave it (#448)', async () => {
      authServiceMock.login.mockRejectedValue(new Error('Too many sign-in attempts. Try again in 3 minutes.'));
      const { type, submit, error } = await open();
      type('username', 'nina.patel');
      type('password', 'x');
      await submit();
      expect(error()).toContain('Too many sign-in attempts. Try again in 3 minutes.');
    });

    it('does not call it a failed sign-in when only the next page does not load', async () => {
      vi.spyOn(TestBed.inject(Router), 'navigate').mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
      const { type, submit, error } = await open();
      type('username', 'nina.patel');
      type('password', 'right');
      await submit();
      expect(error()).toBe("Requel didn't open Your username and password are right. Check your connection, then try again.");
    });

    it('drops the message at the next try, one with an empty field too', async () => {
      authServiceMock.login.mockRejectedValue(response(401));
      const { el, input, type, submit, error } = await open();
      type('username', 'nina.patel');
      type('password', 'wrong');
      await submit();
      await submit();
      expect(error()).toBeUndefined();
      expect(el.querySelector('[data-testid="field-error"]')?.textContent?.trim()).toBe('Enter your password.');
      expect(document.activeElement).toBe(input('password'));
      expect(authServiceMock.login).toHaveBeenCalledTimes(1);
    });

    it('sends one request however often it is submitted', async () => {
      let answer!: () => void;
      authServiceMock.login.mockReturnValue(new Promise<void>(resolve => { answer = resolve; }));
      fill('admin', 'secret');
      const first = comp.onLogin();
      await comp.onLogin();
      await comp.onLogin();
      expect(comp.loading()).toBe(true);
      answer();
      await first;
      expect(authServiceMock.login).toHaveBeenCalledTimes(1);
    });
  });

  describe('reactive form (issue #132)', () => {
    it('starts invalid with both fields required', () => {
      expect(comp.form.invalid).toBe(true);
      expect(comp.form.controls.username.hasError('required')).toBe(true);
      expect(comp.form.controls.password.hasError('required')).toBe(true);
    });

    it('becomes valid once both fields have values', () => {
      fill('admin', 'secret');
      expect(comp.form.valid).toBe(true);
    });

    it.each([
      ['', 'secret'],
      ['admin', ''],
      ['', ''],
    ])('stays invalid for username=%p password=%p', (username, password) => {
      fill(username, password);
      expect(comp.form.invalid).toBe(true);
    });

    /** #642: a browser can fill the fields in without telling the form until the page is used. */
    it('renders the submit button enabled while the form is empty', () => {
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="login-submit"] button'
      );
      expect(button?.disabled).toBe(false);
      expect(button?.textContent?.trim()).toBe('Sign in');
      // Or the browser would put the cursor there when the page opens.
      expect(button?.hasAttribute('autofocus')).toBe(false);
    });

    it('does not call the auth service when submitted while invalid', async () => {
      await comp.onLogin();
      expect(authServiceMock.login).not.toHaveBeenCalled();
    });

    it('marks fields touched and submitted on an invalid submit, so errors show', async () => {
      await comp.onLogin();
      expect(comp.submitted()).toBe(true);
      expect(comp.form.controls.username.touched).toBe(true);
      expect(comp.form.controls.password.touched).toBe(true);
    });

    it('shows the inline required error after an invalid submit', () => {
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      void fixture.componentInstance.onLogin();
      fixture.detectChanges();

      const errors = (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid="field-error"]'
      );
      expect(errors).toHaveLength(2);
      expect(errors[0].textContent?.trim()).toBe('Enter your username.');
    });

    it('shows no inline errors before any interaction', () => {
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      expect(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="field-error"]')
      ).toHaveLength(0);
    });

    it('re-enables the form after a failed login so the user can retry', async () => {
      authServiceMock.login.mockRejectedValue(new Error('Invalid credentials'));
      fill('admin', 'wrong');
      await comp.onLogin();
      expect(comp.form.enabled).toBe(true);
    });

    it('binds each label to its control (issue #138)', () => {
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      const labels = Array.from(el.querySelectorAll('label'));
      expect(labels.map(l => l.getAttribute('for'))).toEqual(['username', 'password']);
      expect(el.querySelector('#username')).not.toBeNull();
    });

    it('keeps the autocomplete hints password managers rely on', () => {
      const fixture = TestBed.createComponent(LoginComponent);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('#username')?.getAttribute('autocomplete')).toBe('username');
      expect(
        el.querySelector('#password')?.getAttribute('autocomplete')
      ).toBe('current-password');
    });
  });
});
