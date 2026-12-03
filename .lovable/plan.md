# Review: what was missed and what's left

Confirmed today: no test purchase has ever completed (0 payment events, 0 new-system memberships), text messages are still off, and the map still points at the old Avondale spot. Target cutover is January 1, 2027 — about 4 weeks away.

## Missed in earlier passes (to fix first)
1. Checkout never proven end to end — the free intro test stayed "processing". Must finish a free, paid, declined and 3D-secure test purchase and see credits + receipts appear.
2. Duplicate / out-of-order payment events and renewal credits never tested against the real webhook.
3. Map on Contact/footer still shows the old address — need the new Google Maps link.
4. PunchPass intro pass still named "3-Class Intro" with 3 credits (you rename it in PunchPass).
5. Win-back emails already in Resend still say 3 classes (re-push or edit).
6. Live payments: test account must be claimed and live onboarding finished; live tax address re-checked after.
7. Text messages: US A2P registration, pumping protection and geo limits for (854) 220-0587 before turning sending on.

## Plan to continue (4 weeks)
- Week 1 — Close Phase 1 gate (items 1–2), fix the map once the link is provided.
- Week 1–2 — Phase 2 booking: book 30 days out / closes 15 min before, waitlist auto-promote, coach/QR check-in, credit deduction, public schedule reads our own data.
- Week 2–3 — Phase 3 messaging: sign-up and promo drips, class reminders, payment-due and failed-payment reminders, STOP handling, quiet hours.
- Week 3 — Phase 4 reporting: revenue, attendance, intro conversion, retention, CSV export.
- Week 4 — Phase 5: import PunchPass members and balances, align billing dates, 2-week parallel run with a pilot group, then switch off PunchPass links.

## Still deferred
Late-cancel / no-show penalties, family accounts, gift cards.

## Needs from you
New Google Maps link, rename the PunchPass intro pass, claim the payments account, finish text-message registration.
