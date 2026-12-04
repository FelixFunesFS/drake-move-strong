# Per-page social images on direct links

Goal: pasting any public page link (for example www.drake.fitness/coaching or an Insights article) into iMessage, Facebook, LinkedIn or Slack shows that page's own editorial card, not the home image.

## Approach
At build time, write a small static HTML file for each of the 30 public pages and articles that already have a card. Each file is the normal app page with that page's title, description, canonical link and social image baked into the head. Visitors still get the same app; only link previews change.

```text
build
  └─ index.html (home, site default)
  └─ coaching/index.html   ← coaching title + coaching card
  └─ insights/<slug>/index.html ← article title + article card
  ... 30 files
```

## Steps
1. Proof first: generate files for two pages, publish, and fetch them as Facebook's and Twitter's crawlers. Confirm the hosting serves the page file (not the home file) and does not overwrite the image with the project-wide one. If it does overwrite, remove the project-wide social image in settings so the per-page tag wins, and re-check.
2. Add a build step that reads the existing card list and writes one head-patched HTML file per path, escaping all text.
3. Keep the home page and every other route on the current default.
4. Add a test that the build output contains a unique image, title and canonical per card path.
5. Publish (with your approval) and verify all 30 links with crawler fetches and the Facebook sharing debugger style check.

## Technical details
- Vite `closeBundle` plugin in `vite.config.ts` reads `src/data/editorial-og.json` and `dist/index.html`, replaces `<title>`, description, `og:*`, `twitter:*`, canonical, and adds `og:image:width/height/alt`; writes `dist/<path>/index.html`.
- Article titles/descriptions come from the manifest (already includes the 11 Insights posts); new posts get the home card until the render script is re-run, then appear on next publish.
- `og-redirect` share links stay as they are as a fallback.
- Record the rule in AGENTS.md: direct-URL previews come from build-time head files generated from the editorial manifest.

## Limits
- New blog posts need a re-render + publish to get their own direct-link card.
- Social networks cache old previews; already-shared links may need a re-scrape.
