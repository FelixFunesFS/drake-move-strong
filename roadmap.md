# Drake Fitness member platform — PRD completion roadmap

Source of truth for scope: the PRD in the user's Files (drake-fitness-member-platform-prd.md). Target cutover: on or before Jan 1, 2027.
Status legend: [x] done and checked · [~] in progress · [ ] ready to build · [!] waits on the owner.

## Done before this run
- [x] Phase 1 billing: embedded USD-only checkout, webhook transaction, credit ledger, rollover toggle, waiver gate, customer portal, paid Foundation test purchase.
- [x] Phase 2 core: atomic booking / cancel / waitlist promotion, 30-day / 15-minute window, PunchPass session bridge (12 studio / 10 Zoom), member booking page, coach roster.
- [x] Phase 3 base: outbox + delivery log, 24h/2h reminders, hourly sweep, two seeded drips, STOP/START webhook.
- [x] Phase 4 base: MRR, collected revenue, intro conversion, fill rate, sales CSV.
- [x] Member shell: home-screen manifest, mobile dock, class detail sheet.

## Defects found in the PRD audit (fix first)
- [x] Members can insert/update `bookings` and `waitlist` rows directly, bypassing credits, capacity and the waiver; lock both to the atomic functions.
- [x] Outbox worker calls Resend directly with a connector key (never delivered); route through the email connector like the intake form.
- [x] Outbox consent check reads columns that do not exist (`email_transactional`, `sms_marketing`); STOP webhook writes the same missing columns and accepts unsigned requests.
- [x] Nobody is ever enrolled in a drip; steps have no stop conditions; emails are unbranded with no unsubscribe link.
- [x] Member dashboard upcoming-class query selects `classes(name)`, which does not exist.
- [x] Coach roster only lists sessions whose class template has `coach_id`; imported sessions never appear.

## M1 Scheduling & check-in (PRD 5, 3)
- [x] Booking integrity migration (policies, grants, `bookings.environment`, past-due grace).
- [x] Recurring class templates + rolling session generator (4–8 weeks) + admin UI.
- [x] Single-session overrides: sub instructor, capacity, time change, studio cancel with refunds and member alerts.
- [x] Instructor name → coach account assignments; coach portal lists assigned sessions; admins see all.
- [x] Attendance: coach/admin check-in, no-show, bulk and retroactive; member QR self check-in; front-desk kiosk role and page.
- [x] Public `/schedule` native view behind an owner cutover switch (PunchPass stays default until switched).
- [x] Member home: next class, one-tap booking list, credits, renewal date and balance due pinned on top.

- [x] Verified signed in (preview): one-tap book, cancel with credit return, staff roster check-in/undo, front-desk screen, all schedule admin tabs, public schedule. Waitlist promotion and QR self check-in are covered by rules/tests, not yet by a two-member browser run.
- [x] Zoom links: move to a booked-members-only store (public tables are world-readable); deliver in confirmation/reminder emails.
- [x] Audit trail for staff role changes.

## M2 Messaging (PRD 6)
- [x] Branded email layout, 36 editable templates with class details, calendar invite on confirmations, private Zoom link for booked members.
- [x] Consent: essential / reminder / marketing categories, unsubscribe page + one-click header, daily marketing cap, 9 PM–8 AM deferral, STOP/START verified against Twilio.
- [x] Triggers with auto-stop: sign-up, campaign sign-up (UTM), intro class 1 and 2, booking + 24h/2h reminders, waitlist, class cancelled/changed, inactive 14/30, renewal notice, receipt, card expiring, failed payment day 0/3/7, balance due, low credits, pack expiring, cancellation + win-back 30/60/90, milestones.
- [x] Admin Messaging: sequence on/off and timing, copy editor with preview and test send, enrolled members (pause/remove), delivery log, manual sweep.
- [x] Checked live (preview, admin account): test email, booking confirmation with invite and cancellation email delivered and logged within seconds; outsiders rejected by every messaging endpoint.
- [ ] Not yet observed live: each billing-driven email (needs a sandbox renewal / failed card run in M4), a text message (waits on A2P), a real unsubscribe click from an inbox.
- [ ] Admin can add a member to a sequence by hand and create a brand-new sequence (today: the six built-in ones are editable).

## M3 Reporting (PRD 7, 9)
- [x] Reports (Admin → Reports): revenue (new / upgrade / downgrade / cancelled recurring revenue, failed and recovered payments, outstanding), memberships by plan and weekly growth, intro funnel by sign-up source against the 10% target, attendance by class / instructor / day / time with fill, waitlist and no-shows, retention by starting month with lifetime value, payroll with substitute log; spreadsheet export on every table; period and test/live filters.
- [x] Weekly Monday summary email to the owner (8 AM Eastern in winter, 9 AM in summer), on/off switch and "email me a preview" in Reports; stays silent until live payments exist.
- [x] Admin "Today" screen: today's classes with bookings, items needing attention, key numbers, newest accounts.
- [x] Checked signed in (preview, admin): Today, all seven report tabs, payments export contents, preview summary email sent, phone layout without sideways scroll.
- [ ] Not yet observed: the first scheduled Monday run (it skips until a live payment or membership exists).

## M4 Billing completion (PRD 4)
- [x] Credit pools: packs separate from cycle credits, pack expiry, intro expiry at 30 days, membership credits removed when a membership ends.
- [x] Drop-in ($40) and 10-class pack ($350, 6 months) purchases with receipts in billing history (only pack offered, by owner decision).
- [x] 1:1 coaching: in-app "Request a free mobility consultation" + admin request list.
- [x] Plan change: Foundation → Unlimited now with prorated charge; Unlimited → Foundation at renewal, cancellable until then.
- [x] Holds: member request, admin approve / decline / end early; billing and booking pause for the hold window.
- [x] Admin refunds (full/partial, optional credit removal), admin cancel now / at end of cycle, audit trail; balance-due banner.
- [x] Versioned studio policies accepted before checkout; admin can publish a new version.
- [x] Checked live in test mode (admin account): pack purchase, partial refund + credit removal, Foundation purchase, upgrade, scheduled downgrade and undo, hold approve and early end, admin cancel, declined card. Database checks: hold blocks classes in its window, failed renewal starts reminders, recovery stops them.
- [ ] Not yet observed live: a real renewal after a hold or a scheduled downgrade (needs time to pass or a provider test clock), 3-D Secure card, member-submitted hold / consultation request emails to the owner (not triggered to avoid emailing the owner during checks).
- [!] Owner to review the drafted studio policy wording (Admin → Membership Settings → Studio policies).

## M5 Migration, pilot, cutover (PRD 4.4, 11)
- [ ] PunchPass member import (CSV): plan, remaining credits, next billing date; activation invites; first charge aligned to the PunchPass renewal date.
- [ ] Pilot mode (allow-list) and cutover checklist with live checks.
- [!] Live payments claim (expires Feb 1, 2027); US A2P registration + pumping protection + geo limits for (854) 220-0587.

## M6 Privacy, monitoring, resilience (PRD 8)
- [ ] Member data export and account deletion request workflow.
- [~] Failure alerts: hourly sweep emails the owner when messages fail or stall (done); payment-webhook failure alert and runbook document still to do.
- [ ] Offline notice in the member app (no private caching).
- [ ] Accessibility pass on member, coach, kiosk pages (contrast, 44px targets, focus order).

## M7 Verification & cleanup
- [ ] Signed-in end-to-end: book → waitlist → cancel → promote → check-in → emails logged.
- [ ] Remove legacy `book-class`, `cancel-booking`, `send-notification`, unused `AuthContext`, dead pages after confirming no references.
- [ ] Real-device install check after publishing (owner).

## Waiting on the owner
- [!] New Google Maps listing link for 95 Tall Oak Ave, Suite 102 (map still pins the old spot).
- [!] Rename the PunchPass intro pass to 2 classes; refresh win-back emails already pushed to Resend.
- [!] David / Gavin staff accounts to assign as coaches.

## Deferred by owner decision
- Late-cancel / no-show penalties, family accounts, gift cards, referral credits.

## Review at every pass
- Sandbox/live isolation; idempotent webhooks; failed writes roll back; ledger is immutable history.
- Least privilege for member / coach / front desk / admin; staff actions audited.
- Four-week intervals, USD only, half-price first cycle eligibility, signed waiver.
- Mobile and tablet layout, loading / empty / error states, signed-in browser checks.
