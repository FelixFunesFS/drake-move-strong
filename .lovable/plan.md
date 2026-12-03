# Phase 1 — Foundation & Billing (PunchPass replacement)

Decisions locked in: Stripe payments, Twilio SMS + email, credit rollover as an admin on/off toggle, late-cancel/no-show policy postponed, booking 30 days ahead up to 15 minutes before start, cutover within 30 days (new-year launch).

## Timeline (30-day cutover)
```text
Week 1  Phase 1: billing foundation, plans, checkout, webhooks, member wallet
Week 2  Phase 2: booking engine on native schedule (30d / 15min rules), check-in
Week 3  Phase 3: messaging (email + SMS), reminders, dunning, drip sequences
Week 4  Phase 4-5: reporting, PunchPass member migration, parallel run, cutover
```

## Phase 1 scope (this build)
1. Enable Lovable's built-in Stripe payments (test mode first); create products: 2-Class Intro $0, First Month Unlimited $125 → renews $250, Foundation/Gold $225 (8 classes / 4 weeks), Longevity/VIP Unlimited $250.
2. Member account: sign-up with waiver signature (existing contracts), profile, emergency contact.
3. Checkout + Stripe Customer Portal (update card, cancel, invoices).
4. Webhook that records subscriptions, invoices and payments idempotently and keeps membership status (active / past_due / cancelled) in sync.
5. Class-credit wallet: credit ledger (grant, use, refund, expire, rollover); credits granted on each paid renewal.
6. Admin settings page: credit rollover toggle (off = expire at cycle end; on = roll over up to a max set by admin), booking window values (default 30 days / 15 minutes) stored as settings, not hardcoded.
7. Admin member view: plan, status, credits, payment history, manual comp/credit adjust with reason (audit logged).
8. Twilio connected now (number + SMS consent flag on profile) so Phase 3 reminders can send; enable SMS Pumping Protection and US-only geo permissions.

## Technical details
- New tables: `app_settings` (rollover_enabled, rollover_max, booking_window_days=30, booking_cutoff_minutes=15), `credit_ledger`, `stripe_events` (unique event id for idempotency), `invoices`, `payments`, `audit_log`, `communication_preferences` (email/SMS opt-in, quiet hours). All with GRANTs + RLS via `has_role()`; members read only their own rows; writes to billing tables via service role in edge functions only.
- Reuse `memberships` / `membership_plans` (stripe ids columns exist in schema).
- Edge functions: `create-checkout`, `customer-portal`, `stripe-webhook` (signature verified), `admin-adjust-credits` (JWT + admin role check).
- Credit balance = SUM(ledger) computed in a DB function; renewal grant runs in webhook transaction; rollover applied at grant time reading `app_settings`.
- Tests: rollover on/off math, renewal grant, webhook duplicate event ignored, past_due blocks booking flag.

## What tends to get missed (checked each pass)
- Every place showing prices/credits/address (pages, emails, chatbot, OG previews, edge functions) — sweep after each phase.
- Webhook retries / duplicate events, and out-of-order events.
- Proration and mid-cycle plan changes; $125 first month must auto-renew at $250.
- Failed payments: card expiry, 3-D Secure, past_due state reaching the booking UI.
- Timezone (America/New_York) for 15-minute cutoff and reminders, incl. DST.
- SMS consent (TCPA), STOP handling, quiet hours.
- Test vs live mode separation in preview vs published site.
- Admin actions audited; members cannot edit their own credits/status.
- Mobile layout of every new screen; accessibility contrast.
- Data migration gaps: PunchPass members' remaining credits and billing dates.
- Rename PunchPass "3-Class Intro" pass, new Google Maps link, re-push old Resend win-back emails (still open from before).

## Plan to continue after Phase 1
- Phase 2 Booking: book/cancel with row locks, 30d/15min rules, waitlist auto-promote, coach/QR check-in, public schedule from DB (end PunchPass sync).
- Phase 3 Messaging: sign-up and promo drips, class booked/reminder (24h + 2h), payment reminders, outstanding balance/dunning (Day 0/3/7), win-back; email + SMS with preferences.
- Phase 4 Reporting: MRR, intro conversion vs 10%, attendance/fill rate, retention, sales and coach reports, CSV export, weekly digest.
- Phase 5 Migration & launch: import members, align billing dates, 1–2 week parallel run, cutover before Jan 1.
- Later: late-cancel/no-show policy (postponed), family accounts, gift cards, PWA install.
