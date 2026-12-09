# Share image generation
- Render public share cards through `render_og.py`, using the live public page's hero photo and headline; this preserves authentic content without capturing controls or private portal data.
- Upload only with an explicitly supplied staff session and the existing storage/table policies; never place credentials or browser sessions in source or generated files.
- Generate the public inventory, app data copy and Edge Function fallback together; the app must import its data copy rather than JSON in public, which Vite serves as a static MIME type.
- Emit direct-URL social previews at build time via `staticOgPages` in `vite.config.ts`; concrete portal URLs use curated generic cards with noindex, while dynamic URLs retain the app fallback.
- Render portal cards only from `src/data/portal-og.json` and approved studio photos, never private page captures; this prevents public previews leaking account or workout data.
- Keep the expanded graphics palette (`src/lib/graphics/palette.ts` and `scripts/graphics-palette.json`) scoped to generated promo cards, email banners and OG cards; never leak it into app UI tokens.- Share cards use seven harmonised styles in `og-card.html` (kinetic, split, frame, spec-style, grit, blueprint, identity), assigned per page family by `STYLES`/`style_for` in `render_og.py`; new pages join a family rather than adding one-off layouts.
