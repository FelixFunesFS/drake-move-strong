# Drake Fitness member app: delivered work and continuation plan

## Delivered in this pass
- Manifest-only home-screen support: member dashboard launch URL, stable app ID, square 192/512px icons, a maskable icon, 180px Apple icon and safe-area metadata. No service worker or offline cache.
- Private member shell: matte dark canvas, white content cards, restrained gold selection, desktop navigation and a five-action mobile dock. Videos and contracts remain available from the mobile More menu.
- Small page-entry and tap transitions using the already-installed Framer Motion, with reduced-motion support; drawers use the already-installed Vaul and accessible existing controls. No new premium library is needed.
- An on-demand Add to Home Screen helper in Profile and the desktop sidebar, native install action when the browser provides it, iOS/browser fallback instructions, and hiding when standalone is detected. No automatic interrupting banner or nested installation drawers.
- Removed five confirmed unreferenced wrappers: breadcrumb, pagination, hover-card, input-otp and resizable. Preserved dependencies and other uncertain files pending a broader dependency audit.

## What was missed or overstated earlier
1. The Apple icon was 653×627 and favicon 582×641, not proper square app icons. These are now resized without stretching, with safe padding.
2. Manifest-only support does not guarantee a native Android install prompt. The browser controls availability; the helper falls back to its menu instructions.
3. Installation is not offline support. Booking and payment data must stay online; no private data is cached by an app-shell worker.
4. Reducing navigation to five tabs must not hide Videos or Contracts. They are now in More on mobile, and remain in the desktop sidebar.
5. The proposed cleanup was overconfident: TemplateElements and TemplateThumbnails are referenced and must stay. Only confirmed unused files were removed.
6. Browser testing is not a substitute for real-device installation, keyboard/safe-area behavior, login persistence and payment-return testing after publication.
7. The gliding active indicator is configured with shared motion, but the current page-owned layouts remount during route changes. Continuous cross-route glide needs a persistent parent member shell; page-entry and tap motion work without that refactor.

## Next steps, in order
### 1. Device and member-experience release gate
- Publish this version and test Safari/iPhone and Chrome/Android: install, reopen signed in, session expiry/relogin, all five tabs, More, forms with keyboard, back navigation and Stripe return links.
- Refactor member routes into a persistent parent shell if continuous cross-page indicator motion is required; avoid duplicate authentication providers.
- Replace the dashboard's fixed upcoming-class count with the member's actual bookings and test that it updates after booking/cancellation.
- Add class-details/booking confirmation sheets as a separate scoped pass; preserve all server-side booking checks and error states.
- Produce a studio QR handout pointing to the canonical member dashboard after the published install flow is verified.

### 2. Complete booking and billing verification before switching off PunchPass
- Exercise native booking, full-class waitlisting, cancellation/refund, promotion, coach check-in and permission denials end to end using controlled test records.
- Resolve David/Gavin account assignments; imported instructor names do not grant staff privileges.
- Reconcile existing PunchPass reservations before simultaneous booking systems can overbook a shared class. Portal capacity counts are not external reservations.
- Test free intro, first-cycle discount, declined and 3D Secure cards, renewals, duplicate/out-of-order events and rollback. The paid Foundation test was previously proven, not every billing path.
- Owner must complete Stripe live onboarding and verify live prices, four-week intervals and tax settings.

### 3. Messaging, reporting and cutover
- Build consent-aware email and Twilio sequences: sign-up/promotion drips, booking and payment reminders, STOP handling, quiet hours, retries, deduplication and delivery reporting.
- Keep SMS disabled until sender registration and protection settings are verified.
- Build attendance, revenue and retention reporting; rehearse balances, billing dates, member migration and pilot cutover.
- Keep public PunchPass links until the native booking cutover is verified. January 1, 2027 remains a readiness-dependent target.

## External items still open
- Stripe live onboarding/account claim.
- Twilio US A2P registration, SMS Pumping Protection and geo permissions.
- New studio Google Maps listing link; the existing map was previously identified as using old coordinates and was not changed here.
- Rename/update the PunchPass introductory pass to two classes and refresh previously pushed Resend win-back content.

## Deferred
Late-cancel/no-show penalties, family accounts and gift cards remain deferred. No business rules, booking capacities, prices or public marketing layouts changed in this pass.