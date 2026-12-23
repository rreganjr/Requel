# Zoneless change-detection readiness

**The app runs zoneless.** Zoneless is Angular's default from version 21, and `zone.js` is not a
dependency (checked under #643, on Angular 22 with Optimus UI 2). The unit suite runs the same way.

The rest of this page is the readiness review written for #144 (5.3), when the app still ran
Zone.js. It is kept because its rules still apply: OnPush on every component, and timers and
callbacks that change what is on screen must write signals.

## What #144 already established
- `ChangeDetectionStrategy.OnPush` on every component. A component that renders
  correctly under OnPush is most of the way to zoneless, because both refresh the
  view from the same triggers: signal reads, input changes, template events, and
  explicit marks.
- View state is signals/`computed` (from #143), so CD no longer depends on Zone
  monkey-patching to notice mutations.
- Manual `Subscription` bookkeeping replaced by `takeUntilDestroyed`; route-param
  and SSE subscriptions tear down with the component. No `NgZone` usage anywhere.

## Checks listed before zoneless was enabled
1. **`setTimeout` / `setInterval` callbacks must write signals, not plain fields.**
   Under zoneless a timer callback does not itself trigger CD; only the signal
   writes inside it do. Audit sites:
   - `core/event-stream.service.ts` — reconnect backoff timer; already writes the
     `connectionState`/`sessionId` signals (#145). OK.
   - `core/announcer.service.ts` — throttle/debounce timers; drive the CDK
     LiveAnnouncer (imperative DOM), no view binding, OK — but confirm no bound
     field is set from a timer.
   - `features/projects/project-editor.ts`, `features/users/api-tokens.ts` —
     confirm any timer that changes view state writes a signal.
2. **The component library under a zoneless provider.** `p-table`, `p-dialog`,
   `p-tree`, `p-inputNumber`, `p-accordion`, overlays. These drive their own CD;
   a library upgrade has to keep scheduling its updates without Zone.
3. **Test configuration.** Enabling zoneless in the app also means the unit suite
   must run with `provideExperimentalZonelessChangeDetection()` (or the zoneless
   test providers); the whole suite must be re-greened under it.
4. **`app-field-group` host-class marking** stamps classes imperatively via the
   element ref. It does not read/write bound state, so it is safe under zoneless;
   noted only so a future reader does not mistake it for a Zone dependency.

## Non-blockers (already handled)
- Async route-param loads use `takeUntilDestroyed(...).subscribe(...)` and write
  results into signals — those signal writes tick the view under zoneless.
- No `ChangeDetectorRef.detectChanges()`/`markForCheck()` calls remain (the two
  historical ones were removed in #143; only explanatory comments reference them).
