# Drake Fitness member platform
- [ ] Phase 1: embedded checkout, secure billing processing, credit wallet, admin settings and adjustments, SMS preferences, verification.
- [ ] Twilio sender: awaiting a Drake Fitness SMS-capable number and US A2P registration; configure SMS Pumping Protection and geo permissions before sending.
- [ ] Payments live onboarding: owner must claim test account and complete Payments live steps.
- [ ] Phase 2: atomic booking, 30-day/15-minute window enforcement, waitlist, attendance; migrate existing booking credit deductions.
- [ ] Phase 3: consent-aware email/SMS drips, reminders, STOP callbacks, dunning and delivery reporting.
- [ ] Phase 4: attendance, revenue and retention reporting.
- [ ] Phase 5: migration rehearsal, billing-date and balance reconciliation, pilot and cutover by January 1, 2027 (target, subject to readiness).
- [ ] Deferred: late cancellation/no-show penalties, family accounts and gift cards.

## Review at every pass
- Sandbox/live isolation; webhook duplicate, concurrent and out-of-order delivery; failed writes roll back.
- Renewal credits vs proration; half-price eligibility and repeat purchases; signed waiver.
- Least-privilege member/admin/coach access and audited staff actions.
- Mobile/tablet layout, errors and signed-in end-to-end checks.
- Outstanding external items: map listing URL, PunchPass intro naming, Resend win-back refresh.
