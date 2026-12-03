# Owner-Coach unified experience + PRD v2.2

## Answer in short
Yes, this plan updates the PRD (new v2.2 files; v2.0 and v2.1 are kept). David gets one sign-in with full access to everything. The app does not split him into "two accounts"; instead it organises his day by what he is doing right now: running a class (Coach) or running the business (Owner). Any coach added later sees only the Coach side, with the same layout, so there is one system to learn and maintain.

## How to think about it
Roles are permissions; modes are jobs. David holds both permissions, but at any moment he is doing one job:

```text
            ONE ACCOUNT (David: admin + coach)
                         │
        ┌────────────────┴────────────────┐
   COACH MODE ("On the floor")       OWNER MODE ("Run the business")
   Today's classes                   Money, members, reports
   Check-in roster                   Plans, billing, refunds
   Workouts + studio screen          Messaging, schedule setup
   Member movement notes             Staff, settings, launch
        │                                  │
   Default before/during class      Default outside class times
```

Principles:
1. Time-aware home: when a class he teaches starts within 30 minutes or is running, the app opens on that class (Coach). Otherwise it opens the Owner "Today" overview. He can always switch with one tap.
2. One persistent switcher, two labels in plain words: "Coach" and "Owner" (plus "Member view" in a menu to see what members see). The current mode is shown by a coloured label in the header so he never wonders where he is.
3. Same building blocks in both: the class card, roster and member profile look identical; Owner simply shows extra panels (billing, history). Learning one teaches the other.
4. Sensitive data rules by screen, not by person: even David's screen hides money and health notes when the studio display or door tablet is active, because members can see those screens.
5. Coaches added later: same Coach mode, no switcher (or only "Member view"); Owner items never appear, and the database refuses them regardless.
6. Cross-links instead of duplicates: from a roster, David (owner) sees "Open billing for this member" which jumps into Owner mode; a coach does not see that link.

## David's day (user journey)
```text
6:40  Opens app → class at 7:00 → lands on Coach: Active Session
6:45  Checks in arrivals, sees first-timer and injury badges
7:00  Starts workout, pushes to studio screen, edits live
7:55  Ends class → wrap-up (no-shows, notes)
8:10  Taps "Owner" → Today: revenue, failed payments, new intros
      Fixes a failed payment, replies to a lead, adjusts next week
```

## What gets built
1. Header mode switcher (Coach / Owner / Member view) shared across all staff screens, replacing the separate portal links.
2. Smart landing after sign-in and on "Home" based on David's next/current class.
3. Owner "Today" screen kept as the business home; Coach "Today" screen centred on the next class.
4. Owner-only shortcuts inside coach screens (member billing, class revenue) shown only to admins.
5. First-use guide: a 3-step overlay explaining Coach vs Owner, dismissible, re-openable from Help.
6. Same mobile dock pattern for staff: Coach tabs (Today, Classes, Workouts, Members); Owner tabs (Today, Members, Money, Messages, More).
7. PRD v2.2 (Markdown + PDF) adding: owner-coach dual role, mode rules, journeys for owner-coach and coach-only, disclosure matrix, acceptance criteria; added to the "Member platform plans" collection.

## Acceptance checks
- Envision (admin+coach) lands on Coach within 30 min of an assigned class, Owner otherwise; switch is one tap and remembered per session.
- A coach-only account never sees Owner items and is refused at the database if it tries.
- Studio display and door tablet never show billing or health notes, even when opened by an admin.
- Works at phone, tablet and desktop sizes.

## Technical details
- Roles stay in `user_roles`; mode is UI state only (sessionStorage key for last mode is fine because it grants nothing). Permissions remain server-side via `has_role`.
- New `useStaffMode()` hook: derives available modes from roles, computes default from `class_sessions` where the user is the assigned instructor and start is within [-60, +30] min, using `studioTime` helpers.
- Shared `StaffModeSwitcher` in AdminLayout and CoachLayout; remove the ad-hoc portal-switch links from commit a196e06.
- Owner-only shortcuts gated by `isAdmin` in UI and by existing admin RPCs.
- Display/kiosk routes use names-only RPCs regardless of caller role.
- Add unit tests for default-mode selection (in class window → coach; outside → owner; coach-only → coach).
- PRD files: `/mnt/documents/drake-fitness-complete-app-prd-v2-2.{md,pdf}`.
- Record in AGENTS.md: "Staff mode is presentation only; access is decided by roles in the database."
