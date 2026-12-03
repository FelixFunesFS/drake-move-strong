# PRD: Drake Fitness Member Platform (replacing PunchPass)

A members-only app (installable on phones) for Drake Fitness members, coaches and admins. It replaces PunchPass for memberships, payments, class booking, check-in and reporting, with Stripe handling payments.

## Deliverables
1. **PRD document** (PDF + Markdown in Files) covering everything below, for your review before building.
2. **Phased build**, after you approve the PRD.

## 1. Users and roles
- **Member**: book and cancel classes, waitlist, pay, manage card, view history, sign waivers and the intake form, choose email/text preferences.
- **Coach**: see their classes and rosters, check people in, add notes, see members assigned to them (existing scoped access).
- **Admin (David)**: everything, plus pricing, refunds, comps, reports, messaging and settings.
- **Front desk / check-in kiosk** (optional): a tablet mode for QR or name check-in.

## 2. Plans and payments (Stripe)
- Plans: Foundation/Gold $225 (8 classes/mo), Longevity/VIP Unlimited $250, 2-Class Intro ($0), first month Unlimited $125, plus class packs, drop-ins, 1:1 coaching and community class (free).
- Monthly subscriptions with class credits that reset each billing cycle (decide: unused credits roll over or expire).
- Recurring billing, saved cards, Apple/Google Pay, promo codes, prorated upgrades and downgrades, pause and freeze, cancellation with notice period, refunds and comps.
- Failed payments: automatic Stripe retries, dunning emails, a grace period, then booking is blocked until the card is updated.
- Customer self-service portal for cards, invoices and cancelling.
- Tax handling and receipts by Stripe.
- **Migration from PunchPass**: import members and active passes, and line up billing dates so nobody is charged twice. Run both systems side by side during the switch.

## 3. Scheduling and booking
- Recurring class templates (Kettlebell, Mobility, Yoga with Misty, Wed 6:45 AM, 1st-Saturday community class at 10 AM ET, Zoom classes).
- Capacity, waitlist with auto-promote, booking and cancel cut-offs, late-cancel and no-show fees (optional), sub-instructors, cancelled-class notices.
- Check-in by QR code, a coach's roster, or the admin.
- The public website schedule reads from this system, so PunchPass syncing ends.

## 4. Automated messages (email, plus optional text)
| Trigger | Messages |
|---|---|
| New sign-up | Welcome, what to expect, intake form, 2-class intro nurture |
| Promo / landing-page sign-up | Promo-specific drip that ends when they buy |
| Intro attended 1 and 2 | "How was it?", then the $125 first-month offer with a deadline |
| Booking | Confirmation, reminder 24h and 2h before, waitlist spot opened |
| Class cancelled or changed | Instant notice |
| No-show / inactive 14-30 days | Re-engagement, then the win-back sequence |
| Payment | Upcoming renewal, receipt, failed payment (day 0/3/7), card expiring |
| Outstanding balance | Reminders until it is paid |
| Credits running low or expiring | Nudge to upgrade |
| Milestones | 10th/50th/100th class, birthday, anniversary |
| Cancellation | Exit survey, then win-back at 30/60/90 days |
- Each sequence stops automatically when the person converts, books, pays or unsubscribes.
- Admin screen: turn sequences on and off, edit copy, preview, see who is in which sequence, remove a person.
- Send-quality basics: unsubscribe links, quiet hours, frequency cap, and text consent (TCPA) if texts are used.

## 5. Reporting
- Revenue (monthly recurring revenue, new, churned, failed), active members by plan, intro-to-paid conversion (target 10%+), attendance by class/coach/time, fill rates, no-shows, retention cohorts, member lifetime value, outstanding balances, and coach payroll by classes taught.
- CSV export, plus a weekly summary email to David.

## 6. Things you may be missing
- Waivers and contract e-signature at sign-up (we already have signature capture).
- Family or shared accounts, gift cards, referral credit.
- Pause and medical holds, and what happens to their credits.
- Policies written down: late cancel, refunds, freezes, credit expiry.
- An audit log of who changed what (refunds, comps, price edits).
- An offline-friendly check-in app and push notifications in the installed app.
- Accessibility (WCAG AA) and large-tap mobile design for older members.
- Data export and account deletion on request.
- Backups and a recovery plan, plus a plan for if Stripe or email is down.
- A testing period with a few real members before going live.

## 7. UX principles
- Book in 2 taps from the home screen; the next class is always on top.
- Balance due and credits left are always visible.
- Admin dashboard opens to "today": classes, check-ins, failed payments, new leads.
- Same Drake brand system (Oswald/Montserrat, teal/gold), mobile first.

## 8. Phased rollout
1. **Foundation**: accounts, roles, member profiles, plans, Stripe checkout and subscriptions, payment handling.
2. **Booking**: schedule templates, booking, waitlist, check-in, website schedule switch-over.
3. **Messaging**: event-driven email engine, the sequences above, admin controls, optional texting.
4. **Reporting**: dashboards, exports, weekly summary.
5. **Migration and launch**: PunchPass import, side-by-side month, cutover.

## Technical details
- **Stack**: existing React/Vite app as an installable PWA (manifest, service worker for app shell only, no caching of auth pages); Lovable Cloud database, auth (email + Google), edge functions, scheduled jobs.
- **Payments**: Lovable built-in Stripe payments (no keys to manage) as the default; your own Stripe account only if you prefer. Stripe is the source of truth for billing; a signature-verified webhook updates `subscriptions`, `invoices`, `payments` tables idempotently (event id dedupe). Card data never touches our servers.
- **Core tables**: profiles, user_roles (existing has_role()), plans, subscriptions, credit_ledger (append-only), class_templates, class_sessions, bookings, waitlist, attendance, invoices, payments, balances view, message_sequences, sequence_enrollments, message_log, consents, audit_log.
- **Booking safety**: booking and credit use happen in one database function with row locks, so classes cannot overbook and credits cannot go negative.
- **Messaging engine**: domain events (booking_created, invoice_failed, etc.) go into an outbox table; a scheduled worker sends via Resend (verified drake.fitness domain) with retries, throttling, unsubscribe tokens and suppression lists. Texts via Twilio, opt-in only.
- **Security**: RLS on every table (members see only their rows, coaches scoped to assigned classes/members, admins all); JWT + role checks in every edge function (existing staffAuth helper); rate limiting on public endpoints; secrets only in backend storage; audit log on money and role changes; minimal health data, kept out of email bodies.
- **Scale and reliability**: indexes on session date and member id, paginated reports with summary views, a monitoring email on job or webhook failure (reuse the schedule alert pattern), staging tests with Stripe test mode, and tests for pricing, credit and cancellation rules.

## Decisions needed from you (asked in the PRD)
Credit rollover, late-cancel/no-show fees, booking cut-off times, text messaging yes/no, and the PunchPass switch-over date.
