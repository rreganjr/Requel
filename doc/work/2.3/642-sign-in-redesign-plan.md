# #642 Sign-in and password change redesign implementation plan

GitHub issue [#642](https://github.com/rreganjr/Requel/issues/642). Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue.

## Summary

Bring sign-in and password changes into the same design as the rest of Requel. Keep the form short, make a rejected sign-in easy to retry, and explain when a password change is required.

| View | Mockup |
| --- | --- |
| Desktop sign-in | `01-sign-in.png` |
| Rejected sign-in | `02-sign-in-error.png` |
| Required password change | `03-required-password-change.png` |
| Mobile sign-in | `04-sign-in-mobile.png` |

## 1. Shared authentication layout

- Use one small layout for `/login` and `/change-password`, outside the authenticated project shell. Reuse the Requel wordmark and colors, plus the shared card, form, button, and error components on Optimus UI, which #643 lands.
- Keep one heading per page, explicit field labels, visible keyboard focus, password visibility controls, and the current password-manager autocomplete values. Remove the card's fixed minimum width, use a single column on narrow screens, and allow scrolling when the viewport is short or the on-screen keyboard is open. Keep desktop username focus and check on a phone that opening sign-in leaves the keyboard closed until the user taps a field.

## 2. Sign-in and retry

- Label the page and submit button **Sign in**. Keep the username and password fields and Enter-to-submit behavior. Place **Need help signing in? Contact your Requel administrator.** below the form. The existing administrator reset workflow provides the support path.
- For a credential rejection, keep the username, clear the password, and focus the password field after the form is enabled. Show one page-level message for the credential pair. Preserve the separate too-many-attempts message from #448, and show a request failure as a service error so the user knows whether to retry their credentials. Clear stale feedback on the next submission and block a second request while one is pending.
- Keep the existing `AuthService` request and session handling. Normal sign-in opens the dashboard. A user flagged for a password change goes directly to `/change-password` under the existing route and server rules.

## 3. Password change

- Keep the current password, new password, and confirmation fields. Use the required-state message when Requel redirects a user there. Keep **Sign out** available during the required flow and use the same form when the user opens **Change password** from My account (#641).
- Keep the current validation, field-specific server errors, rate-limit feedback, and successful redirect to the dashboard. Reuse the existing password command and session update. Leave self-service password recovery and registration outside this ticket.

## Verification

| Flow | What to verify |
| --- | --- |
| Sign-in | Valid credentials open the dashboard. A rejected pair shows one message, retains the username, clears the password, and puts focus where the user can retry. Enter submits, and rapid repeated activation produces one pending request. |
| Errors | A rate-limited request displays the current retry message. A service or network failure displays request feedback. Required-field errors remain attached to their fields. |
| Password change | A required password change blocks entry to the app until success or sign-out. The voluntary flow is reachable from My account and omits the required-state message. Test a mismatched confirmation, current-password rejection, and a successful change. |
| Accessibility and responsive behavior | Check keyboard order, visible focus, announced errors, password visibility, and autofill. Verify the form at desktop and mobile widths and on a short viewport with the keyboard open. |

Extend the existing login and change-password component and accessibility coverage for the changed behavior. No new authentication endpoints are needed.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #643. #641 adds the My account link to the voluntary flow; `/change-password` works without it.
- **Hands off to:** None.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `auth`, `change-password`; page object `LoginPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
