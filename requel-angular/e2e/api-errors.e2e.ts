import type { TestInfo } from '@playwright/test';
import { API_ERRORS, type ApiError } from './fixtures/api-errors';
import { test, expect } from './fixtures/auth';

/** #653: the record of failed API calls that every test has. */
test('a failed API call is attached to its test, unless the test expected it', async ({ adminContext, request, apiErrors }) => {
  const attached: ApiError[][] = [];
  const testInfo = {
    attach: (name: string, options: { body: string }) => {
      expect(name).toBe(API_ERRORS);
      attached.push(JSON.parse(options.body) as ApiError[]);
      return Promise.resolve();
    },
  } as unknown as TestInfo;

  await test.step('from a page, and from the API helper', async () => {
    const page = await adminContext.newPage();
    await page.route('**/api/broken/**', route => route.fulfill({ status: 500, body: 'It broke' }));
    await page.goto('/projects');
    await page.evaluate(() => fetch('/api/broken/100%', { method: 'POST' }));
    await request.get('/api/projects');
    await apiErrors.report(testInfo, 'report');
    expect(attached.pop()).toEqual([
      { method: 'POST', path: '/api/broken/100%', status: 500, message: 'It broke' },
      { method: 'GET', path: '/api/projects', status: 401, message: expect.any(String) },
    ]);
  });

  await test.step('what the test said it provokes is left out', async () => {
    apiErrors.expect(500, /broken/);
    await apiErrors.report(testInfo, 'server');
    expect(attached.pop()).toEqual([expect.objectContaining({ status: 401 })]);
    apiErrors.expect(401, '/api/projects');
    await apiErrors.report(testInfo, 'server');
    expect(attached).toEqual([]);
  });
});

test.describe('with the gate on', () => {
  test.use({ apiGate: 'server' });

  test('a 5xx that the test did not expect fails it', async ({ adminContext }) => {
    test.fail(); // when it is over, by the record: nothing below fails
    const page = await adminContext.newPage();
    await page.route('**/api/broken', route => route.fulfill({ status: 500, body: 'It broke' }));
    await page.goto('/projects');
    await page.evaluate(() => fetch('/api/broken'));
  });
});
