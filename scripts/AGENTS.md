# Share image generation
- Render public share cards through `render_og.py`, using the live public page's hero photo and headline; this preserves authentic content without capturing controls or private portal data.
- Upload only with an explicitly supplied staff session and the existing storage/table policies; never place credentials or browser sessions in source or generated files.
- Generate the public inventory, app data copy and Edge Function fallback together; the app must import its data copy rather than JSON in public, which Vite serves as a static MIME type.
- Emit direct-URL social previews at build time via `staticOgPages` in `vite.config.ts` from `src/data/editorial-og.json`; keep `dist/index.html` as the default fallback for the home page and private routes.