# Editorial share cards

`python3 scripts/render_og.py` renders all non-redirected sitemap pages, three campaign pages, and every active Insight, using the local preview's actual headline and hero photograph. FAQ and legal pages use the home studio photo. `/classes` redirects to `/schedule` and deliberately does not get a second card. No private portal pages or personal data are captured.

Requirements: running local Vite preview, Python Playwright, Pillow, requests. Fonts are embedded for rendering; no premium library or image-model calls are needed.

- Preview one change: `python3 scripts/render_og.py --path /coaching`
- Render everything: `python3 scripts/render_og.py`
- Register reviewed results: run `lovable auth-session --json --self` as its own command, then `python3 scripts/render_og.py --upload --register-only`.
- Render and register a changed card: `python3 scripts/render_og.py --path /coaching --upload`.

Images are 1200×630 JPEGs under 400 KB, captured at 2× before downsampling. Complete headlines shrink only when required to fit; controls and schedules are never part of the card. Immutable content-hashed filenames prevent old image caches being overwritten. The manifest updates page metadata and generates the shared function fallback. Review subject framing after changes to a hero photo; automatic cropping is not face recognition.

Uploads use the existing signed-in admin policies. They do not change the article thumbnail, original photograph, or article copy. A failed upload stops the job; rerunning is safe. The previous manifest stays intact until the whole run succeeds. Old uploads are retained to preserve cached previews, not deleted automatically.

The existing share-link function delivers crawler-readable metadata, with the image registry taking precedence. The build also emits route-specific HTML heads for direct public URLs and concrete portal URLs. Publishing is required for those direct-link changes; deploy `og-redirect` after regenerating its shared fallback. This job is explicit, not silently run on every deployment or article publication.

Portal cards use only curated copy and approved studio photos from `src/data/portal-og.json`, never private page captures. Render with `--path /member --path /coach --path /admin`; registration with those same paths uploads only those selected cards. All pages within a portal share its generic image and description, with noindex. Dynamic record URLs keep the static app fallback, while the share-link function and browser metadata resolve their portal card. Authentication and access rules are unchanged.