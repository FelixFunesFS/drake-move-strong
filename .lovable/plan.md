# Promo Graphics Studio with an expanded graphics palette

## How to think about it
Three colours fail because one hue is doing three jobs: brand, emphasis and background. Hierarchy needs separate roles: a ground, a focal accent, a supporting accent, and neutrals stepped in value. Keep teal and gold as the brand anchor, and add a graphics-only palette built around them. It must not leak into the app UI, where the colour-harmonization rule (brand + 4 status tokens, one gold action per view) still applies.

Eye-path rule for every card: 1 focal (gold or ember, one element only) → 2 headline (bone white) → 3 support (sage/clay text) → 4 ground (ink/teal values). Value contrast drives the order, hue comes second.

## Graphics palette (promo cards, email banners, OG cards only)
```text
Ground     Ink #0F1414   Charcoal #1A1A1A   Deep Teal #0B4A52   Teal #10757E
Neutrals   Bone #F4EFE6  Stone #CFC7B8      Slate #5E6B6B
Focal      Gold #F2B544  Ember #D9622B (urgency/price only)
Support    Sage #8FA89A  Clay #B7896A       Tide #4FA3A5
```
Each preset picks one focal, at most one support hue, and uses neutrals for the rest. Contrast for text against its ground is checked automatically (WCAG AA minimum).

## What gets built
1. A graphics token file shared by the admin studio, `render_og.py` and email banners, so all three use the same palette.
2. An upgraded Admin → Social Graphics "Promo Studio": choose a template (Intro offer, Class highlight, Announcement, Price/offer, Quote/testimonial, Event), a studio photo, a palette preset, and edit the copy, with a live preview.
3. Photo treatments: duotone (ink→teal, ink→clay), cinematic grade (contrast curve, vignette, film grain), and directional gradient masks. All done in CSS/SVG on real studio photos, with no AI imagery.
4. Export sizes: Email 600×(300/400) @2×, OG 1200×630, IG post 1080×1350, Story 1080×1920. PNG or WebP, auto-compressed under 200 KB for email. Optional upload to the public bucket with a copyable URL for message templates.
5. Palette presets: "Studio Night" (ink + gold), "Tide" (teal + bone + gold), "Ember Offer" (charcoal + ember + bone), "Field" (sage + clay + ink), "Classic Brand".

## Libraries
- `modern-screenshot`: accurate DOM→PNG/WebP with font embedding. It handles fonts and filters better than html-to-image.
- `culori`: colour maths (OKLCH ramps, contrast checks).
- `browser-image-compression`: keeps exports under the size budget.
- Already installed and reused: framer-motion, Radix/shadcn, Tailwind.
- Not added: Satori/resvg. The Playwright script already covers server-side rendering, and Satori can't handle filters or blend modes.

## Technical details
- `src/lib/graphics/palette.ts`: palette + presets + `contrastRatio` (culori), exported to `scripts/graphics-palette.json` for `render_og.py`/`og-card.html`.
- `src/components/admin/promo/`: `PromoCanvas` (fixed pixel stage scaled to fit), `templates/*`, `PhotoTreatment` (SVG feColorMatrix duotone + grain), `ExportBar`.
- Export uses `modern-screenshot` `domToBlob` at scale 2 after `document.fonts.ready`, then compression, then optional upload to the existing `og-images`/email-assets bucket via the admin session (current storage policies).
- Photos: only the existing approved studio images list (authentic photography rule).
- Tests: palette contrast (every preset's headline/ground ≥ 4.5:1, focal/ground ≥ 3:1) and export size-budget selection.
- Record in AGENTS.md: graphics palette is scoped to generated media, not UI tokens. Save a memory for the expanded graphics palette.
