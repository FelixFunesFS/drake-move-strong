# Generated graphics (Social Graphics design studio)
- One renderer per layout in `templates/`, sized only from `Frame` metrics (`frame.ts`) and palette roles; a layout must draw every export size, including the story safe areas.
- Fades are ground-colour gradients and frosted plates are a blurred photo copy (`Glass`); no CSS masks or `backdrop-filter`, because the exporter does not draw them reliably.
- Type comes from `src/lib/graphics/fonts.ts` (own font files under their own family names) so the preview and the exported file wrap identically; the exporter embeds the same files.
- One focal element per graphic: layouts whose number or date is the focal render the badge text as an outline tag.
- Type Interlock uses a rectangular photo with uniform frame-scaled corners, never an arch; preserve its filled/outlined overlapping type.
- Read class times through `carousels.ts` (`fetchPublicSchedule`); rows are already studio time.

- Social package graphics, exports and editor handoff share `packageDesign.ts` and `PromoCanvas`; curated refreshes change presentation only, so captions and real studio photos never drift or require another AI call. ZIP exports render sequentially to bound memory.
- Campaign kits prepare canonical tracked links, public-copy device drafts and sequential export bundles only; they never enqueue messages or publish ads, so preparing marketing cannot bypass consent or cutover.
- Video Studio reuses `videoTypes.ts` recipes and the complete generated-media palette; `videoRenderer.ts` is the only preview/export compositor. Footage stays authentic and owner-only through `drive-video-assets`, design choices persist without Drive IDs or media, and exports never publish or message.

- Video montages keep per-clip trims and a shared global clock; one renderer and recorder compose the sequence, so the closing stays reel-wide; kinetic entrances use cut-local time.
- Reused video sources share one loaded resource but have independent cut IDs; release footage only after its last cut is removed and seek every occurrence before export, preventing skipped repeated moments.
- Workout video imports read immutable published versions or the day's display-session copy, format doses through workoutProgram, and copy public programming only; imported words are editable and never write back to workouts.

- Fresh cut selection excludes session-used windows and reports exhaustion; activity scanning reads bounded low-resolution frame samples locally, never claims semantic recognition, and source browsing remains an explicit manual reuse path.
- Transition and closing options render through the same video compositor for preview and export; avoid strobe effects and keep the Kamikaze wordmark on all closings.
- Per-cut words, palette and motion are explicit overrides resolved by `resolveCutDesign`; entire-reel edits clear that setting’s overrides, and shuffle/reorder preserve them. Addition confirmations are optional and only follow successfully loaded footage or inserted cuts.
- Randomize effects commits per-cut transition, text and overlay choices once, preserving copy, footage and trims; never randomize in the renderer, so exports match previews. Respect selected-cut/entire-reel scope and keep manual controls available.
- Social photo finishes are Natural/Cinematic only, including package and layout defaults; normalize retired draft treatments without removing neutral palette backgrounds.
- Kinetic poses and chapter highlights come from deterministic `videoMotion.ts` media time; chapter progress never represents measured athlete reps. Loop closings use the actual opening composite, not invented footage; optional procedural sound accents mix into the same recorded audio track and respect mute.

- Preflight Drive originals against the protected function’s 200 MB limit via `videoLimits.ts`; local uploads use its separate device cap, and oversized selections show a safe Drive/download/upload recovery without requesting media or clearing the reel.

- Workout detachment restores captured pre-import words per cut with Undo, never footage or source programming; camera drift is bounded per-cut media time and the optional HUD shows real brand/city/cut labels, never fabricated performance telemetry.
