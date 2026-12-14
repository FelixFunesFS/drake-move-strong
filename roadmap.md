# Current request: multi-cut video stories and workout showcases
- [x] Select independent cuts from one source, mix/reorder them, and retain shared footage until its final cut is removed.
- [x] Add clean cuts, ink dips, quick pushes, staggered graphic entrances/exits and editable workout cards.
- [x] Import today's planned class workout or a saved published workout without changing programming; use the class-session copy when available and retrieve older linked workouts outside the recent library.
- [x] Verify real playback/export, independent trimming, saved-workout import, tests and responsive layouts.
- [!] Safari MP4 output needs a Safari check; Chromium exports WebM. No automatic publishing or messaging.

17 focused tests and targeted lint passed. Real repeated-source/mixed-footage playback and a 1080×1920 VP9/Opus download passed. Actual saved-workout import passed; today's session precedence and older planned-workout lookup passed with simulated network data, without writing any live rows. 320/390/768/1280px checks passed without page errors. Latest application build passed.
