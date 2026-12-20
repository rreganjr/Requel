# #618 Annotations link opens the overview at the top: plan

Issue: https://github.com/rreganjr/Requel/issues/618 · Release: 2.2 (#520) · Follows #614

## Summary

A link to `/projects/<name>#annotations` should open the project overview with the annotations
at the top. #614 made the overview wait for the annotations section before scrolling to it, but
on rc4 the section renders about 200 ms after navigation, while the overview is still too short
to scroll. The panels above it then load on their own and push it about 1100 px down. The fix
keeps the section in view while the overview grows.

## Scope and decisions

- **One file of code:** `requel-angular/src/app/features/projects/project-workspace.ts`.
- **Keep the section in view for a short time:** after the first `scrollIntoView`, a
  `ResizeObserver` on the workspace host scrolls to the section again each time the overview
  grows.
- **Stop when the user takes over:** the first wheel, touch, key or pointer input stops it, so a
  user who starts reading or scrolling isn't pulled back. It also stops after
  `SCROLL_HOLD_MS = 3000` and when the component is destroyed.
- **No `ResizeObserver` (old browser, test environment):** a single scroll, which is #614's
  behavior.
- **Not chosen:** waiting for every panel's load signal. The panels load independently and
  there's no single "done" signal, so growth is the dependable trigger.

## Steps

1. `scrollToFragment()` hands the section to a new `holdScroll(host, section)` once it exists.
2. `holdScroll`:
   - scrolls to the section;
   - observes the host and scrolls again on each resize;
   - adds capture listeners on `window` for `wheel`, `touchstart`, `keydown` and `pointerdown`,
     each of which stops the hold;
   - stops after the timer or on destroy. Stopping disconnects the observer and removes the
     listeners, and is idempotent.

## Tests

- New `project-workspace.spec.ts` case using a fake `ResizeObserver`:
  - one scroll when the section appears;
  - two more scrolls for two resizes;
  - no further scroll after a `wheel` event.
- The existing #614 scroll test is unchanged and still passes (one scroll).
- Gates: both `tsc` checks, the full frontend unit suite, the dev build and `mvn clean verify`.
  Only the frontend changed, but the verify script runs the whole gate. e2e runs in CI.
- rc5: follow Open issues → a project issue, and check that the annotations are at the top.

## Acceptance

| AC | Covered by |
|---|---|
| The link opens with the annotations at the top after the panels above them load | `holdScroll` re-scrolls on resize; checked against rc4 from the console |
| Scrolling in the first 3 s isn't overridden | user-input listeners stop the hold; unit test |
| Unit test for repeat and stop | new spec case |

## Risks

- **A panel loads after 3 s on a slow server:** the annotations may end up below the top again.
  3 s covers rc4's ~400 ms with a wide margin.
- **A user who lands on the link and waits without scrolling** stays pinned for up to 3 s. That
  is the intent of the link.
