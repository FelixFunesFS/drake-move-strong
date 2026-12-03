# Complete-app PRD and color harmonization

## What the audit found

**Colors in use: 22 distinct color families.**
- Brand palette (intended): 5 colors — Teal #0B4A52, Teal Light #10757E, Gold #F2B544 (plus an off-spec Gold #E5A635), Dark #1A1A1A, White.
- Supporting brand neutrals: Slate Gray, Cool Gray, Light, Dark Muted.
- Off-system defaults: 17 generic palettes used directly in screens — gray (153 uses), amber (73), green (42), blue (27), red (24), yellow (15), sky, rose, purple, teal, violet, slate, emerald, pink, indigo, cyan. Plus about 280 hard-coded white/black uses. They are spread over 47 files, including 8 staff screens.

**Visual hierarchy issues**
- Gold is used about 380 times. When it marks everything, it no longer points the eye to the one main action.
- Status colors are inconsistent: "booked", "paid" and "warning" use green-500, green-600, emerald, amber-600, -700 or -800 or yellow, depending on the screen.
- Admin and coach screens use a different card and text style from the member app (white cards, gray text) and have no shared heading scale.
- Purple, violet, pink, indigo and cyan are not brand colors. They show up in charts and badges.

**PRD gap:** the current PRD covers the member journey in depth. Coach, front desk and admin work is only listed as features, with no jobs, daily flows, permissions or success measures.

## How to think about it
One product, four roles, one database. Each role gets the same structure in the PRD: jobs to be done → daily flow → screens → permissions → notifications → edge cases → success metrics.

```text
Owner/Admin ── runs the business (money, plans, messaging, reports, launch)
Coach ─────── runs the class (roster, check-in, member notes, programs)
Front desk ── runs the door (names-only roster, check-in, walk-ins)
Member ────── books, pays, shows up
```

## Deliverables
1. **Complete-app PRD** (Markdown + branded PDF in Files, added to the "Member platform plans" collection), replacing the member-only PRD as the main document:
   - Vision, roles and permission matrix (who can see or change what)
   - Member section (kept and condensed from the current PRD)
   - New Coach section: today view, roster and check-in, the "first class" and waitlist cues, member progress and notes, templates, substitutes, payroll view, a phone-first flow
   - New Front desk section: names-only rosters, QR/kiosk check-in, walk-in drop-in sale, the paper fallback when offline
   - New Owner/Admin section: Today command center, members and billing actions, schedule manager, messaging, reports, launch and migration, content (blog, videos, social), settings, audit
   - Cross-role flows: class cancellation, refunds, waitlist promotion, holds, cutover day
   - Design system chapter: color, type and status rules (below)
   - Status per feature (built / verified / waiting on owner), the open edge cases and the launch sequence
2. **Color harmonization** (in the app):
   - Reduce to brand plus 4 semantic status tokens: success (teal-based green), warning (gold-dark), danger (one red), info (teal light). Add them as design tokens with light and dark variants.
   - Replace the 17 generic palettes and hard-coded white/black/gray with tokens. Start with the staff screens and shared badges, then the member and public pages.
   - Remove the off-spec Gold #E5A635 in favor of #F2B544 (with a darker hover token).
   - Gold rule: one gold primary action per view. Secondary actions use teal or outline.
   - Chart palette: teal, teal light, gold, slate and cool gray only.
   - Staff screens adopt the member shell's surface, card and heading scale, so all portals feel like one app.
3. **Checks:** a contrast check (4.5:1 for body text) on the new tokens, screenshots of the admin, coach and member screens at mobile and desktop sizes, and a build with no errors.

## Technical details
- Tokens go in `src/index.css` and `tailwind.config.ts` (`--success`, `--warning`, `--danger`, `--info`, plus `-foreground`), and badge/button variants are added for the statuses.
- Replace colors file by file with rg. No logic changes.
- PRD source: `/mnt/documents/drake-fitness-complete-app-prd.md`, rendered to PDF in the same brand style as the earlier PRD.
- Save the design rule (brand + 4 status colors, one gold action per view) to memory.
