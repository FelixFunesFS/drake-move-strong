# PWA scale review — what is left

Reviewed from the roadmap, the home-screen manifest and a quick scan of data loading. The core app (booking, billing, messaging, reports, themes, persistent portal screens, studio workouts) is built. What remains falls into four groups.

## 1. Launch blockers (owner actions, cannot be built)
- Claim live payments (deadline Feb 1, 2027) and finish text-message registration for (854) 220-0587.
- Export PunchPass members and run the import in Live; then turn off PunchPass renewals.
- Assign David and Gavin as coaches; review studio policy wording, Terms page wording and starter workouts.
- New Google Maps link for 95 Tall Oak Ave, Suite 102; rename the PunchPass intro pass to 2 classes.
- Install the published app on a real iPhone and Android phone.

## 2. Build next (small, ready)
1. Status chips on the public schedule use theme status colours.
2. Studio TV and phone remote get a fixed dark theme so shared buttons match.
3. Owner menu: unique icons and section headings for the 19 links.
4. Social Graphics: one gold button, the other outlined.
5. Member follow-along workout screen restyled to the member look.
6. Home-screen bar colour follows Light/Dark (today it is always dark).
7. Clear test data before launch (test workout, demo plan, 2 test credits).

## 3. Scale hardening (as members grow)
- Lists that load everything at once (about 15 screens select all columns, few page their results): add paging and narrower columns to admin members, delivery log, bookings history and reports tables.
- Check the slowest database queries after launch traffic and add indexes only where measured.
- Error monitoring for the installed app (failed screens, failed payments) surfaced in Admin → Today.
- Offline support stays off on purpose (protects private member data); revisit only if requested.

## 4. Unverified live paths (need real time or a second account)
- Real renewal, failed card emails, 3-D Secure, hold and downgrade at renewal.
- First Monday summary email, a text message, an inbox unsubscribe click.
- Waitlist promotion and QR self check-in with two members; screen-reader pass on a phone.

## Optional ideas
- Push notifications for class reminders (needs a messaging service).
- Remove retired workout fields and old PunchPass-era email tables after cutover (needs your permission).

## Technical details
- Manifest: `theme_color` fixed `#1A1A1A`; add `<meta name="theme-color" media="(prefers-color-scheme: …)">` and update it from `appTheme.ts`.
- Paging: `.range()` with `count: 'exact'` via TanStack Query keys per page.
- Order: group 2 in one pass, then group 3 after launch measurements.
