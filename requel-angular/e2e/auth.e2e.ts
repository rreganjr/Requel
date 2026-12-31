import { test, expect } from './fixtures/auth';
import { LoginPage } from './pages/LoginPage';

// Auth tests that require a fresh (unauthenticated) browser context use Playwright's
// built-in `page` fixture rather than the pre-authenticated admin/project contexts.

test.describe('Authentication', () => {

  test('valid credentials redirect to projects page', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login('admin', 'admin');
    await loginPage.expectRedirectedToDashboard();

    await ctx.close();
  });

  test('bad credentials show error, no navigation', async ({ browser, apiErrors }) => {
    apiErrors.expect(401, '/api/auth/login');
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login('admin', 'wrongpassword');
    await loginPage.expectError('Check your username and password, then try again.');
    await expect(page).toHaveURL(/\/login/);
    // #642: ready for another go at the password.
    await expect(page.locator('#username')).toHaveValue('admin');
    await expect(page.locator('#password')).toHaveValue('');
    await expect(page.locator('#password')).toBeFocused();
    await page.keyboard.type('admin');
    await page.keyboard.press('Enter');
    await loginPage.expectRedirectedToDashboard();

    await ctx.close();
  });

  test('a server that fails is not taken for a wrong password (#642)', async ({ browser, apiErrors }) => {
    apiErrors.expect(503, '/api/auth/login');
    apiErrors.expect(429, '/api/auth/login');
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const loginPage = new LoginPage(page);
    let requests = 0;
    await page.route('**/api/auth/login', async route => {
      requests++;
      await new Promise(resolve => setTimeout(resolve, 300));
      await (requests === 1 ? route.fulfill({ status: 503, body: '' })
        : requests === 2 ? route.fulfill({ status: 429, contentType: 'application/json',
          body: JSON.stringify({ message: 'Too many sign-in attempts. Try again in 3 minutes.' }) })
          : route.abort('failed'));
    });

    await loginPage.goto();
    await page.locator('#username').fill('admin');
    await page.locator('#password').fill('admin');
    // Rapid presses make one request.
    await page.locator('form').evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); form.requestSubmit(); });
    await loginPage.expectError('Sign-in is unavailable');
    expect(requests).toBe(1);
    await expect(page.locator('#password')).toHaveValue('admin');
    // The focus is on the button, so Enter tries again.
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await page.keyboard.press('Enter');
    await loginPage.expectError('Too many sign-in attempts. Try again in 3 minutes.');
    await page.keyboard.press('Enter');
    await loginPage.expectError("Requel can't be reached.");
    await ctx.close();
  });

  test('on a phone the page opens without the keyboard, and all of it can be reached with it open (#642)', async ({ browser }) => {
    // What is left of a 390 x 844 screen over the keyboard.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 360 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto('/login');
    const username = page.locator('#username');
    await expect(username).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await username.tap();
    await expect(username).toBeFocused();
    for (const last of [page.getByRole('button', { name: 'Sign in' }), page.getByText('Contact your Requel administrator.')]) {
      await last.evaluate(element => element.scrollIntoView({ block: 'center' }));
      await expect(last).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await ctx.close();
  });

  test('the password can be shown by keyboard (#642)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto('/login');
    await expect(page.locator('#username')).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.type('hunter2');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#password')).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Hide password' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await expect(page).toHaveURL(/\/login$/);
    await ctx.close();
  });

  test('accessing /projects while logged out redirects to /login', async ({ browser }) => {
    const ctx = await browser.newContext(); // no storageState → no token
    const page = await ctx.newPage();

    await page.goto('/projects');
    await page.waitForURL(/\/login/);
    await expect(page).toHaveURL(/\/login/);

    await ctx.close();
  });

  test('admin can see admin section in sidebar', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/projects');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.getByTestId('sidebar-admin-users')).toBeVisible();
    await page.close();
  });

  test('project user cannot see admin section in sidebar', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto('/projects');
    await page.waitForLoadState('domcontentloaded');

    // The sidebar is there, without the Admin section.
    await expect(page.getByTestId('sidebar-domains')).toBeVisible();
    await expect(page.getByTestId('sidebar-admin-users')).toHaveCount(0);
    await page.close();
  });

  // Simulates a mid-session JWT expiry: the client still holds a token in localStorage
  // (so the auth guard lets navigation through), but the server has invalidated it and
  // returns 401. The auth interceptor should detect the 401, call AuthService.logout(),
  // and the resulting /login navigation should be observable in the URL.
  //
  // Covers both the "JWT expiry → subsequent API call redirects to login" row in the
  // Authentication section of RELEASE_20_TEST_PLAN.md and the equivalent
  // "Token expires mid-session" row in the Forbidden-state UX section — they describe
  // the same scenario.
  test('expired JWT on API call triggers interceptor logout and redirects to /login', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(401, '/api/');
    const page = await adminContext.newPage();

    // First load /projects normally so we know the test exercises a mid-session
    // expiry rather than a fresh-load failure.
    await page.goto('/projects');
    await page.waitForLoadState('domcontentloaded');
    await expect(page).toHaveURL(/\/projects$/);

    // Now intercept any subsequent API call (other than /auth/login, which the
    // interceptor explicitly excludes from logout) and return 401 to simulate the
    // server having invalidated the token.
    await page.route('**/api/**', async route => {
      const url = route.request().url();
      if (url.includes('/api/auth/login')) {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Token expired' }),
      });
    });

    // Trigger an API call by reloading the project list. The new GET /api/projects
    // hits the mock, returns 401, the interceptor calls logout(), and the user is
    // redirected to /login.
    await page.reload();

    await page.waitForURL(/\/login/, { timeout: 10000 });
    await expect(page).toHaveURL(/\/login/);

    // The interceptor's logout() also clears the stored token from localStorage.
    const storedToken = await page.evaluate(() => localStorage.getItem('requel_token'));
    expect(storedToken).toBeNull();

    await page.close();
  });

});
