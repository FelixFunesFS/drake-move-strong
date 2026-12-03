# Drake Fitness member platform
- [x] Current pass: manifest-only home-screen setup, installation helper, layered member shell, mobile dock and reduced-motion transitions; removed five confirmed unused UI wrappers and recorded the continuation plan in member-app-plan.md.
- [ ] Home-screen release gate: publish, then verify actual iPhone/Android installation, authenticated reopening, safe areas and Stripe return navigation on real devices; browser simulation cannot establish OS installation behavior.
- [x] Phase 1 implementation: embedded checkout, billing event transaction, environment-scoped credit wallet, audited admin settings/adjustments, waiver gate and SMS preferences.
- [x] Verification: 8 pricing/booking/security checks passed; signed-in waiver gate and signature flow, admin rollover save/read-back, desktop/mobile layouts checked.
- [x] Phase 1 release gate (paid test checkout): Foundation ($225) test purchase completed end-to-end in preview; webhook processed `checkout.session.completed`, `customer.subscription.created`, and `invoice.paid`, granting 8 credits and displaying active membership + $225 invoice on `/member/billing`. Declined/3DS test cards still to check manually if desired.
- [ ] Twilio sender: use confirmed SMS-capable +18542200587; awaiting US A2P registration verification; configure SMS Pumping Protection and geo permissions before sending.
- [ ] Payments live onboarding: owner must claim test account and complete Payments live steps.
- [x] Phase 2: atomic booking (`book_class_atomic`), cancellation with credit refund & waitlist auto-promotion (`cancel_booking_atomic`), 30-day/15-minute window enforcement, member booking UI (`/member/bookings`), and coach check-in roster (`/coach/classes`).
- [x] Member portal class links consolidated: sidebar/mobile nav "Classes & Bookings" and dashboard buttons go to `/member/bookings`; public PunchPass schedule reachable only from the bookings empty state.
- [x] Member dashboard "Upcoming Classes" card wired to live confirmed bookings and next class date; 12 unused UI wrapper files removed.
- [x] Phase 3 foundation: `domain_events` outbox, `message_deliveries` audit log, automatic booking/cancellation triggers, `messagingPolicy` (9 PM–8 AM ET quiet hours, A2P gate, consent checks), `process-messaging-outbox` worker, and `twilio-inbound-sms` STOP/START webhook.
- [x] Phase 3 reminders & monitor: `enqueue-class-reminders` (24h/2h idempotent reminder scanner), expanded `process-messaging-outbox` templates (24h/2h reminders, waitlist promotion, failed payment), and `/admin/messaging` monitor UI with on-demand trigger buttons.
- [x] Phase 3 triggers: automatic DB triggers for `payment.failed` (past_due) and `waitlist.promoted` events.
- [x] Phase 3 SMS & Drips: Twilio Connector Gateway SMS delivery branch in `process-messaging-outbox` (gated by A2P toggle, opt-in, E.164, 9 PM–8 AM ET quiet hours) and `message_sequences` / `sequence_enrollments` drip engine seeded with Intro Welcome & Promo Follow-Up sequences.
- [x] Phase 3 automatic schedule: single consolidated hourly cron job (`messaging-hourly-sweep`) running `enqueue-class-reminders` (24h/2h reminders + drip progression + outbox delivery); `/member` shortcut route added.
- [x] Member app polish: swipeable Vaul class-detail bottom sheet on `/member/bookings` verified on mobile with zero console errors.
- [x] Phase 4: Revenue, MRR, intro conversion, schedule fill rate, and CSV sales export at `/admin/reports`.
- [x] Phase 5 readiness: live PunchPass cutover checklist at `/admin/reports` (owner still needs live Stripe onboarding, Twilio A2P verification, and final PunchPass balance reconciliation before cutover).
- [ ] Deferred: late cancellation/no-show penalties, family accounts and gift cards.

- [x] Import PunchPass occurrences into portal schedule with stable source IDs, studio-timezone dates, instructor names, and studio/Zoom distinction.
- [x] Confirmed capacity: 12 in studio / 10 Zoom; imported sessions opened, with future syncs capped by owner settings.
- [ ] Assign imported instructor names to verified coach accounts before coach roster access (no matching David/Gavin staff accounts exist yet).
- [ ] Reconcile PunchPass reservations at cutover; native portal counts are not PunchPass attendance or sales history.

## Review at every pass
- [x] Existing checkout conflict now preserves the safe database message and offers an explicit close action after reload; checkout reservations and duplicate-purchase protections remain intact.
- [x] Disable checkout currency conversion, reject non-USD catalog prices, and replace older open converting sessions; regression tests added.
- [x] Corrected payment origin allowlist for the hosted lovableproject.com preview, shared by checkout and customer portal, with regression/security tests.
- Catalog review caught weekly rather than four-week prices: replaced and archived weekly prices; checkout refuses any interval other than four weeks. Verify the same interval again after live catalog sync.
- Security review caught inherited write grants: explicitly revoked member/anonymous financial writes and verified privileges plus RLS.
- Tax setup required a studio head-office address: configured the Tall Oak address for test payments; verify live tax setup after claiming.
- Cancellation is end-of-cycle; mid-cycle plan changes/proration remain disabled until their policy is agreed.
- Rollover starts off; cap defaults to four only when enabled and can be edited by admin. Booking values are saved now; enforcement follows in Phase 2.
- Sandbox/live isolation; webhook duplicate, concurrent and out-of-order delivery; failed writes roll back.
- Renewal credits vs proration; half-price eligibility and repeat purchases; signed waiver.
- Least-privilege member/admin/coach access and audited staff actions.
- Mobile/tablet layout, errors and signed-in end-to-end checks.
- Outstanding external items: map listing URL, PunchPass intro naming, Resend win-back refresh.
