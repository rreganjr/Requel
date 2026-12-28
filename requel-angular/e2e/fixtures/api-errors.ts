import type { APIRequestContext, BrowserContext, TestInfo } from '@playwright/test';

/** Under which name a test's failed calls are attached; `reporters/run-summary.ts` looks for it. */
export const API_ERRORS = 'api-errors';

export interface ApiError {
  method: string;
  path: string;
  status: number;
  /** What the server said, cut short. */
  message: string;
}

/**
 * #653: the `/api` calls that answered 4xx or 5xx while a test ran, from its pages and from the API
 * helper. A page can look right after a call that failed, and `deleteProject` in the helper ignores
 * its own failures.
 *
 * A test that provokes an error on purpose says so, before or after:
 *
 *     apiErrors.expect(409, '/api/commands/EditGoal');
 */
export class ApiErrors {
  private readonly calls: Promise<ApiError>[] = [];
  private readonly provoked: { status: number; path: string | RegExp }[] = [];

  /** The test makes this happen, so it isn't reported. `path` is a part of the URL's path, or a pattern. */
  expect(status: number, path: string | RegExp): void {
    this.provoked.push({ status, path });
  }

  watchContext(context: BrowserContext): void {
    context.on('response', response =>
      this.record(response.request().method(), response.url(), response.status(), () => response.text()));
  }

  /** `get`, `post` and the rest all go through `fetch`. */
  watchRequests(api: APIRequestContext): void {
    const fetch = api.fetch.bind(api);
    api.fetch = async (request, options) => {
      const response = await fetch(request, options);
      const method = options?.method ?? (typeof request === 'string' ? 'GET' : request.method());
      this.record(method, response.url(), response.status(), () => response.text());
      return response;
    };
  }

  /**
   * Attaches the calls the test didn't expect to it. With the gate at `server`, a 5xx among them also
   * fails the test. Otherwise they are only reported.
   */
  async report(testInfo: TestInfo, gate: string): Promise<void> {
    const unexpected = (await Promise.all(this.calls)).filter(call => !this.isProvoked(call));
    if (unexpected.length === 0) {
      return;
    }
    await testInfo.attach(API_ERRORS, { body: JSON.stringify(unexpected, null, 2), contentType: 'application/json' });
    const server = unexpected.filter(call => call.status >= 500);
    if (gate === 'server' && server.length > 0) {
      throw new Error(`The server failed ${server.length} call(s) during this test:\n`
        + server.map(call => `  ${call.status} ${call.method} ${call.path}: ${call.message}`).join('\n'));
    }
  }

  private isProvoked(call: ApiError): boolean {
    return this.provoked.some(({ status, path }) => status === call.status
      && (typeof path === 'string' ? call.path.includes(path) : path.test(call.path)));
  }

  private record(method: string, url: string, status: number, body: () => Promise<string>): void {
    const path = new URL(url).pathname;
    if (status < 400 || !path.startsWith('/api/')) {
      return;
    }
    // The body is gone once the page has left or closed.
    this.calls.push(body().catch(() => '').then(message =>
      ({ method, path: decoded(path), status, message: message.slice(0, 500) })));
  }
}

/** As sent, when a caller forgot to encode a name and it can't be decoded. */
function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
