# Drake Fitness Video Studio

## What I’m building

Add a **Video** workspace inside the existing Social Graphics portal, using the same brand palette and editing model rather than introducing another design system.

### 1. Authentic footage
- Owner-only Google Drive video browser with thumbnails, duration, dimensions, file size and search.
- Local phone/computer video upload as a fallback.
- Load the selected clip into a reusable object URL; do not copy private Drive credentials into the browser or publish footage automatically.

### 2. Three focused motion recipes
- **Coach Cue:** movement title, concise teaching cues and an animated gold focus marker.
- **Floor Pulse:** bold kinetic headline, subtle push-in and a compact intro call to action.
- **Client Win:** restrained quote/caption treatment with a soft lower-third and closing brand card.
- Reel/Story vertical, square post and wide landscape outputs; vertical remains the default.
- Real footage only—no synthetic people or generated workout footage.

### 3. Full brand colour range, without format fatigue
- Reuse every existing Social Graphics colour story, including white, ink/near-black, charcoal, deep teal, gold, tide, sage, clay and ember.
- Keep one focal colour per composition and preserve readable contrast.
- No new font family, competing template library or separate style rules.

### 4. Practical editing and export
- Editable kicker, headline, supporting line and call to action.
- Trim start/end, playback, mute/volume, fit/fill framing and safe-area preview.
- Canvas-rendered motion overlays, gradients, texture, progress and end card; preview and export share one renderer.
- Browser export through canvas capture and MediaRecorder, including original clip audio when available.
- Download MP4 where the browser supports it, otherwise clearly labelled WebM; real-time export with cancel and progress feedback.
- Save design settings locally, not the private video itself.

### 5. Security and verification
- New owner-only Drive Edge Function using the linked gateway connection; validate IDs and return provider errors accurately.
- Focused tests for timing, trim, copy defaults, output labels and colour/preset coverage.
- Deploy and test list/media authorization, exercise a real Drive clip, inspect exported video, and check phone/desktop layouts.
- No publishing, scheduling, emails, SMS or member communication.

## Technical notes

React + Vite, existing graphics tokens/fonts, HTML video + Canvas 2D + Web Audio + MediaRecorder. Drive listing and media streaming run in a Supabase Edge Function with server-side admin verification.