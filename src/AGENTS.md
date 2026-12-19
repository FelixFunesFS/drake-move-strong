# src

Rules for application code. Project-wide rules are in the root AGENTS.md.

- Load every route with `lazyRoute` from loaders registered in `portalScreens.ts` or `sitePages.ts`, keep `v7_startTransition` on the router and one unkeyed Suspense boundary per shell; a keyed or per-screen boundary brings back the placeholder flash, and unregistered loaders miss link prefetching and the progress line.
- Workout pacing is derived, not stored: a ladder with a time cap is self-paced (one countdown, every rung on the rail), without one it is coach-led rung by rung. A complex is `step.parts`; screens read `segment.rail`, `segment.parts` and `segment.selfPaced` from `buildTimeline` and never recompute a progression. The builder's Coach-led/Self-paced switch (step card and preview chip) only sets or clears that cap. Live sessions switch it through `display_set_pacing` on the session copy only, restarting that movement.
- AI "Change this workout" sends the current draft to `draft-workout` and applies the full revised workout; "Add something new" keeps the merge flow.
- Adding movements uses `MovementPicker` multi-select (`onPickMany`) for new steps and round-matrix rows; swapping stays single-pick.

- Portal class lists share `ClassWeekStrip` and `useClassDate` for studio-date URL navigation; keep role scopes and booking horizons in their owning screens so browsing never grants access.
- Class occupancy reads `class_schedules.booked_count`, maintained in the database as the greater of active app reservations and taken PunchPass spots; booking, waitlist and capacity rules use the same value, while rosters and attendance still use booking rows.
- Workout library discovery uses `matchesWorkoutSearch` over structured content with compact list navigation; do not restore redundant numeric/category filter rows.
- Intake questions are shared by the wizard, PDF and server validation; immutable records and private PDFs precede editable outbox receipts, so delivery failures never lose a submission.
- Signed contracts render `member_contracts.signed_content` at `template_version`, never the current template body; the server trigger owns that snapshot, signing time and adult/guardian attestation so later edits cannot rewrite legal history.
- Class milestones and weekly streaks are decided only in `src/lib/milestones.ts`; the database returns raw attendance (`member_attendance_summary`, roster class numbers), so member and coach screens can never disagree about what counts.
- Roster heads-up data (first class, class number, health note) comes from `roster_intel_internal` through `staff_class_roster` (detail) and `staff_roster_flags` (counts for classes the caller may run); change those payloads additively, because the published app reads the same database.
- Owner "Needs attention" items come from `useAttentionQueue` and are settled in place; hold decisions go only through `HoldDecisionDialog`, shared with the Requests tab, so the payment provider is always updated first.
- Portal lists load with TanStack Query (visible error and retry), keep search text in the URL via `useSearchQuery`, and name or match people through `src/lib/people.ts`; date-only values use `formatStudioDate` so they never shift a day.
- Links to a class roster use `rosterPath(id, start)`; the class list opens on the URL's date, so a link without the class's day lands on today.
- Everyday content removal uses `useUndoableContent` and `archived_at`, restoring the prior `is_active` state; workout drafts use the existing archive function so history stays immutable. Never route contracts, payments, credit history or privacy erasure through casual Undo.
- Live +/- adjustments are bounded by `liveTune.ts`; `liveTuneQueue.ts` serializes seq-guarded `display_tune_step` writes and overlays pending targets without changing server seq or clock, rolling back on failure/conflict so rapid taps never race. Counts cannot drop below the round reached; cap on/off remains the pacing switch.
- Phone and TV coaching shelf share `QuickSwaps` and `LiveTune` for class targets, not individual tracking; fixed reps update session wording through the same optimistic queue, preserving units and clearing stale dose overrides. Ranges, complexes, matrices and progressions are never flattened into a single rep target. The shelf stays open during interaction and closes explicitly.
- Share cards: `public/og` + `src/data/editorial-og.json` (from `scripts/render_og.py`) are the only source; build meta and `og-redirect` always emit absolute `https://www.drake.fitness` image URLs. `page_og_images` is retired.

- Public location facts and address-based map URLs come from `src/data/studioLocation.ts`; omit geo coordinates until the relocated entrance pin is verified, so copy and machine-readable location signals cannot drift.

- Brand identity uses the owner-supplied Kamikaze uppercase wordmark everywhere, with outlined SVG for UI and PNG for email; UI uses currentColor with local semantic foreground, explicit light/dark tones on fixed surfaces, never pure black or theme inversion, so it harmonizes with its background. Keep non-logo typography unchanged.
- Keep the browser favicon as outlined DF initials from the same uploaded Kamikaze font, independent of full-wordmark and home-screen icons, so it stays legible at tab size without relying on font loading.

- Open the owner checklist only by a hashed private key (long token or `shortCode()` at `/c/<code>`); `captureOwnerKey` in `main.tsx` stores it on the device and cleans the address before render, so the key never reaches analytics, pixels or history. Never add a guessable or unhashed link.
