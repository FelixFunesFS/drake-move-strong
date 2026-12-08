# src

Rules for application code. Project-wide rules are in the root AGENTS.md.

- Load every route with `lazyRoute` from loaders registered in `portalScreens.ts` or `sitePages.ts`, keep `v7_startTransition` on the router and one unkeyed Suspense boundary per shell; a keyed or per-screen boundary brings back the placeholder flash, and unregistered loaders miss link prefetching and the progress line.
- Workout pacing is derived, not stored: a ladder with a time cap is self-paced (one countdown, every rung on the rail), without one it is coach-led rung by rung. A complex is `step.parts`; screens read `segment.rail`, `segment.parts` and `segment.selfPaced` from `buildTimeline` and never recompute a progression.

- Portal class lists share `ClassWeekStrip` and `useClassDate` for studio-date URL navigation; keep role scopes and booking horizons in their owning screens so browsing never grants access.
- Workout library discovery uses `matchesWorkoutSearch` over structured content with compact list navigation; do not restore redundant numeric/category filter rows.
- Intake questions are shared by the wizard, PDF and server validation; immutable records and private PDFs precede editable outbox receipts, so delivery failures never lose a submission.
