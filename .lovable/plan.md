# Light / Dark Mode for the App (Member, Coach, Admin)

## Goal
Members and staff can choose Light, Dark or System appearance. Every screen uses one harmonized, layered palette so the eye always lands on the right thing first, with WCAG 2.2 AA contrast in both modes. Public marketing pages keep their current look.

## What the user sees
- An Appearance control (Light / Dark / System) in the profile menu and on the Profile screen; choice is remembered on the device and follows the phone setting by default.
- No flash of the wrong theme on open; the phone status bar colour matches the chosen mode.
- Same hierarchy in both modes: page ground → raised cards → popovers/sheets, with one gold primary action per view, teal for secondary actions, and clear focus rings.

## Harmonized palette (app surfaces)

```text
Role              Light            Dark
Ground (page)     Bone #F4EFE6     Ink #0F1414
Surface 1 (card)  White #FFFFFF    Charcoal #1A1A1A
Surface 2 (raise) #FBF8F3          #222828
Overlay (sheet)   White + shadow   #2A3131 + border
Text primary      Ink #0F1414      Bone #F4EFE6
Text secondary    Slate #4A5555    Stone #CFC7B8
Border            #E2DBCF          #2F3737
Primary (teal)    #0B4A52          #4FA3A5 (Tide)
Link / small text #10757E          #6FC0C1
Focal (one/view)  Gold #F2B544 on ink text, both modes
Urgency/price     Ember #B4501F    Ember #E07A45
Support accents   Sage, Clay (badges, charts, tags only)
Status            success/warning/danger/info tuned per mode, ≥4.5:1
Focus ring        Teal #0B4A52     Gold #F2B544 (3px, offset)
```

Depth comes from value steps plus soft shadows in light mode and lighter surfaces plus hairline borders in dark mode (shadows are invisible on dark).

## Build order
1. Tokens: define the palette as semantic tokens (ground, surface-1/2, overlay, text, border, primary, link, focal, urgency, support, status, ring, shadows) for light and dark, scoped to the app shell so public pages are untouched.
2. Theme switching: wrap the app shell in the existing theme library (already installed), add the Appearance control, a pre-paint script to avoid flashes, and a matching status-bar colour.
3. Shell: header, sidebar, bottom dock, loading skeleton and page transitions use the tokens; remove the current always-dark overrides and the special "card redefines colours" workaround.
4. Components: sweep the shared UI building blocks (buttons, inputs, selects, dialogs, sheets, tabs, toasts, tables, badges, charts, calendars) to tokens only; fix icon-only buttons missing labels; 44px tap targets.
5. Screens: replace about 70 hard-coded white/gray/black colours across member, coach and admin screens with tokens; apply the one-gold-action rule.
6. Checks: automated contrast test for every text/surface pair and status token in both modes; browser screenshots of key screens (dashboard, bookings, billing, coach dashboard, admin dashboard) in light and dark, desktop and phone; keyboard focus pass.

## Technical details
- `next-themes` with `attribute="class"`, `storageKey="drake-app-theme"`, provider mounted only inside the app shell layouts; public routes render without the `dark` class.
- Tokens as HSL CSS variables under `.app-shell` and `.app-shell.dark` in `index.css`, exposed in `tailwind.config.ts` (`surface-1`, `surface-2`, `overlay`, `focal`, `urgency`, `link`).
- Palette values sourced from `src/lib/graphics/palette.ts` so app and Promo Studio share one definition; contrast test reuses `contrastRatio`.
- Update memories: color-harmonization (add light/dark roles, palette now allowed on app surfaces) and AGENTS.md rule replacing "card needs text-foreground" with "tokens only, both modes".
- Large-change caution: Studio display screens stay dark-only (projected in the gym).

## Optional ideas
- Save the appearance choice to the member's profile so it follows them across devices.
