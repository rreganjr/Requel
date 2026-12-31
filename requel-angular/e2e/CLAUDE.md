# Playwright tests: `requel-angular/e2e/`

Read this before you write, change or fix a Playwright test. The root `CLAUDE.md` applies too.

## Facts

- Files are `<area>.e2e.ts`, or `<area>-<issue>.e2e.ts` for a ticket's own spec. Only Chromium runs.
- **One worker and one shared database.** Tests never run at the same time, but they see what earlier
  ones left behind.
- CI retries a failed test twice, so **a test can fail twice and the run is still green**. The job
  summary lists the tests that needed a retry, and the `playwright-report` download has their traces,
  on a green run too.
- A trace is recorded only on a retry. Locally there are none, so ask for one, as below.
- The setup resets the `admin` and `project` users and signs both in once. That needs the server's
  `dev` profile.
- Local run, with the app on port 8080 (from `requel-angular/`):

  ```bash
  npx playwright test e2e/<name>.e2e.ts --retries=0 --trace retain-on-failure
  npx tsc -p tsconfig.e2e.json --noEmit
  npm run lint                                   # finds a missing await
  ```

## Where things go

- **Import `test` and `expect` from `./fixtures/auth`,** not from `@playwright/test`. That gives you
  `adminContext` and `projectContext`, already signed in, the coverage hooks, and the record of failed
  API calls.
- **Create data with `fixtures/api-helper.ts`,** not through the screens, unless the screen is what
  you are testing. Clean up in `afterEach`.
- **Put clicks and locators in a page object** (`pages/`). Keep `expect` in the test, unless several
  tests share the same check.
- **Find elements by test id or by role and name.** Never by CSS class: Optimus UI changes them.
- **Give every project, goal and user a unique name:** `e2e-<what>-${Date.now()}`.

## Waiting

- **Never use `isVisible({ timeout })`.** Playwright ignores the timeout and answers at once. To
  branch on something that may appear, use `waitFor`:

  ```ts
  const shown = await option.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false);
  ```

- **Don't sleep.** Use `await expect(locator)...`, or `await expect.poll(fn).toBe(...)` for a value
  that changes. `waitForTimeout` is only for a pause with nothing to observe, with a comment that says
  why.
- **Start waiting for a response before the click that causes it,** and check that it succeeded:

  ```ts
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/commands/EditGoal')),
    page.getByTestId('goal-save').locator('button').click(),
  ]);
  expect(response.ok()).toBe(true);
  ```

- **Open an editor with `gotoAndWaitForGet`,** not a bare `goto`. Otherwise you type before the item
  loads, and the load wipes what you typed.
- **"It never appears" needs a reason to be true.** `toBeHidden` passes at once on a page that is
  still loading. First wait for something that shows the page is ready, then check.

## Writing a test

- **A flow is one test with `test.step`,** not several tests in serial mode. In serial mode, one
  failure skips the rest, which looks like lost coverage. Put the step that everything needs first.
- **Check that something was saved by reloading,** not by reading what the editor still shows.
- **Names match by substring.** Use `exact: true`, above all when you check that something is gone:
  "Old name" also matches "Old name copy".
- **Say when a test provokes an API error on purpose:** take the `apiErrors` fixture and call
  `apiErrors.expect(409, '/api/commands/EditGoal')`. Every other `/api` call that answers 4xx or 5xx
  is attached to the test as `api-errors` and listed in the run's summary (#653).
- **Don't let a test skip its own checks.** If the checks sit inside an `if`, or after an early
  `return`, the test can pass without checking anything.

## When a test fails

1. **Read the evidence before you form a theory,** in this order: the error message, then
   `error-context.md` (what was on screen), then the trace, then the app log (`requel-e2e.log`).
2. **Read the trace from the command line.** You don't need the viewer:

   ```bash
   npx playwright trace open <path>/trace.zip
   npx playwright trace actions                 # each step, with its time
   npx playwright trace requests --failed       # API calls that failed
   npx playwright trace console --errors-only
   npx playwright trace snapshot <action-id>    # the page at that step (needs Chromium installed)
   npx playwright trace close
   ```

3. **Run it three times with `--retries=0 --trace retain-on-failure`.** If it fails every time, it is a real problem. If it
   passes sometimes, it is flaky, so find it in the table below.
4. **Decide what is wrong:**
   - **The app returned a 5xx, or did the wrong thing:** report the bug. Never change the test to get
     around it.
   - **The behaviour changed on purpose:** update the test.
   - **The change was not meant to alter behaviour:** fix the code, not the test.
   - **The test is flaky:** fix the cause. A longer timeout is not a fix unless you can show that the
     app was slow.
5. **"It only fails sometimes" says when, not why.** Read the app code that the test was racing. If
   you couldn't find the cause, say so.

### Known causes

Add a row when you find a new one. Keep the fixes that didn't work: they save the next person a try.

| What you see | Cause | Fix |
|---|---|---|
| The form loses what the test typed, and Save stays disabled | The item loaded after the test started typing | `gotoAndWaitForGet` in `helpers/navigation.ts` |
| A click on an option hangs until the test times out, or an option is found twice | The list from the previous pick was still closing | Wait for no open list, then retry the whole pick: `pickSeverity` in `open-issues.e2e.ts` |
| The wizard or a delete seems to do nothing, and a later step fails | The test went on before the command answered | Wait for the command's response: `delete` in `pages/GoalEditorPage.ts`, `completeCreateWizard` in `pages/wizard.ts` |
| A button click is blocked just after a save | The toast covers the `p-button` element | Click the inner `button`: `pages/wizard.ts` |
| A password or number field stays empty for the app | `fill()` sends no key events, and Optimus UI needs them | `focus()`, then `pressSequentially()`: `pages/UserEditorPage.ts` |
| A live update never arrives | The change was made before the page had subscribed | Wait for the subscription's response first: `openLive` in `goal-page-627.e2e.ts` |
| A menu opens and closes again during a retry | The control is a toggle, and the retry clicked it twice | Click only when it is closed: check `aria-expanded`, as in `pages/ProjectsPage.ts` |

## A green run is not proof

- **Read what passed only on a retry.** "Flaky" means it failed, then passed. A server error that
  succeeds the second time ends up there.
- **Read the failed API calls,** in the same summary. Locally it is printed at the end of the run. With
  `E2E_API_GATE=server`, a 5xx that no test expected also fails its test. CI only reports for now.
- **Check that the tests ran.** A run with no tests, or with the new ones missing, is also green.
- **Check the app log.** CI prints these counts in the job summary:

| In the log | Must be |
|---|---|
| `Command execution failed`, `TransientObject`, `Lock wait timeout`, `Assistant run failed` | 0 |
| `Deadlock found` | The same as `succeeded after retry` |

`deleteProject` in the API helper ignores its own failures, so a broken delete only shows in this log.
