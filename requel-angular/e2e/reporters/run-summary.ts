import type { Reporter, Suite, TestCase } from '@playwright/test/reporter';
import { appendFileSync } from 'fs';
import { API_ERRORS, type ApiError } from '../fixtures/api-errors';

/** The most calls to list, so one broken endpoint doesn't fill the page. */
const MOST = 50;

/**
 * #653: what a green run hides, for the CI job's summary, or the terminal when there is none: the tests
 * that passed only on a retry, with what went wrong the first time, and the failed API calls.
 */
export default class RunSummary implements Reporter {
  private suite?: Suite;

  onBegin(_config: unknown, suite: Suite): void {
    this.suite = suite;
  }

  onEnd(): void {
    const tests = (this.suite?.allTests() ?? []).filter(test => test.results.some(result => result.status !== 'skipped'));
    const summary = (tests.length === 0 ? ['### No Playwright test ran']
      : [`### ${tests.length} Playwright tests ran`, '', ...this.failed(tests), ...this.retried(tests), '', ...this.apiErrors(tests)])
      .join('\n') + '\n';
    const file = process.env['GITHUB_STEP_SUMMARY'];
    if (file) {
      appendFileSync(file, summary);
    } else {
      console.log(`\n${summary}`);
    }
  }

  printsToStdio(): boolean {
    return false;
  }

  private retried(tests: TestCase[]): string[] {
    const flaky = tests.filter(test => test.outcome() === 'flaky');
    return flaky.length === 0 ? ['**Tests that needed a retry:** none']
      : [`**Tests that needed a retry:** ${flaky.length}`, '', ...firstFailures(flaky)];
  }

  private failed(tests: TestCase[]): string[] {
    const failed = tests.filter(test => test.outcome() === 'unexpected');
    return failed.length === 0 ? [] : [`**Tests that failed:** ${failed.length}`, '', ...firstFailures(failed), ''];
  }

  private apiErrors(tests: TestCase[]): string[] {
    // A test marked `test.fail()` is about the record itself, and fails with such a call on purpose.
    const calls = tests.filter(test => test.expectedStatus !== 'failed').flatMap(test => test.results.flatMap(result => result.attachments
      .filter(attachment => attachment.name === API_ERRORS && attachment.body)
      .flatMap(attachment => (JSON.parse(attachment.body!.toString()) as ApiError[])
        .map(call => ({ test, call })))));
    if (calls.length === 0) {
      return ['**API calls that failed and no test expected:** none'];
    }
    return [`**API calls that failed and no test expected:** ${calls.length}`, '', '| Test | Call | Answer |', '|---|---|---|',
      ...calls.slice(0, MOST).map(({ test, call }) => row(title(test), `${call.method} ${call.path}`,
        `${call.status} ${call.message}`)),
      ...(calls.length > MOST ? ['', `and ${calls.length - MOST} more, in the report`] : [])];
  }
}

function firstFailures(tests: TestCase[]): string[] {
  return ['| Test | First failure |', '|---|---|', ...tests.map(test => row(title(test),
    test.results.find(result => result.error)?.error?.message ?? 'no message'))];
}

function title(test: TestCase): string {
  return `${test.location.file.split('/').pop()}:${test.location.line} ${test.title}`;
}

/** One table row: a line each, without colors or anything the table would read as its own. */
function row(...cells: string[]): string {
  return `| ${cells.map(cell => cell.replace(/\u001b\[[0-9;]*m/g, '').split('\n').map(line => line.trim())
    .filter(line => line).slice(0, 2).join(' ').replace(/\|/g, '\\|').replace(/</g, '&lt;').slice(0, 300)).join(' | ')} |`;
}
