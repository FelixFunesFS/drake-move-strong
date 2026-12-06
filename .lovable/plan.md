# Login light-mode accessibility + AI workout drafting

## 1. Login screen — Light and System mode review

What is already in place: axe WCAG A/AA passed on both forms in Light and Dark at 390px and 1440px, labelled inputs, 44px+ password toggles, and the dark-backed statement text on desktop.

What has not been checked yet, and gets checked first:
- System mode switching live (phone changes theme while the login is open) and the first paint before the theme is known.
- In-between sizes in Light: 768, 1024 (where the photo switches from top to side) and 844x390 landscape, where form text can sit over the faded photo.
- Things automated checks miss: placeholder text contrast (placeholders currently look like real entries), the focus ring on the white inputs and gold button (needs 3:1 against both), the selected Sign in / Create account tab shown by more than colour, error messages announced to screen readers, 200% text zoom, Windows high-contrast mode, and reduced motion.

Fixes to make where checks fail:
- Lighter-weight but compliant placeholders with real example hints moved into the labels' help text.
- A two-ring focus style (white gap + deep teal) so focus shows on photo, white field and gold button alike.
- Selected tab gets a weight change and underline, not only tide colour.
- Sign-in errors placed under the form in a live region and tied to the field.
- In Light, the photo fade stops before the form column so text never sits on the image; high-contrast mode drops the photo wash.
- Re-run axe in Light, Dark and System at all sizes above, plus a keyboard-only pass.

## 2. AI workout builder — type it, get a clean workout

Current state: the Coach workout builder has no AI drafting; workouts are entered step by step.

How it should work for the coach/owner:
```text
"Descending circuit 10 min cap: swings 10/8/6, step ups 10/8/6, squats 5/3/1, warm up and cooldown"
        |
   [Draft with AI]  -> preview of the steps -> [Add to workout] or [Replace workout]
        |
   normal builder, still a draft, publish as today
```
- One text box at the top of the builder: "Describe the workout". Works for new and existing drafts.
- Result is shown as a preview first; nothing is saved until the coach accepts it. Accept adds it as editable steps, never publishes.
- It understands the formats the studio already uses: timed blocks, EMOMs, coach-led and self-paced ladders/pyramids, multi-movement rounds, and flow complexes.

No duplicate movements — handled in code, not trusted to the AI:
- Movement names are tidied and matched ("KB swing", "kettlebell swings", "Swings" become one "Kettlebell swing"), using the studio's existing movement names first.
- Within a step, repeated movements are merged. A movement already in the workout is not added again when choosing "Add"; the preview flags it ("Already in step 2 — skipped") so the coach can keep it on purpose (e.g. swings in warm-up and in the main set).
- Every result goes through the same rules the builder and Publish already use, so an AI draft can never be something that fails at Publish or Present.
- If the description is unclear (no reps, no time), the preview asks the coach to fill it rather than guessing.

Access: coaches and owners only; members cannot use it.

## Technical details
- New edge function `draft-workout` (JWT, coach/admin role check via `has_role`), Lovable AI Gateway with default model, structured tool-call output matching `WorkoutProgram` step schema including `roundMatrix`.
- Server and client run output through `sanitize`/validation in `workoutProgram.ts`; add `dedupeMovements()` (normalise case, plurals, KB/kettlebell aliases) there, unit-tested: same-step merge, cross-step skip on Add, intentional keep.
- `TemplateBuilder.tsx`: "Describe the workout" panel + preview + Add/Replace; writes only to the draft `content` via the existing save path.
- Rate-limit per user; handle 402/429 with plain messages.
- Login: changes limited to `Auth.tsx` and the `.auth-arrival` block in `index.css`; extend existing contrast tests and axe script.

## Optional ideas
- Save frequently used movements as a studio movement list to improve matching.
- "Make this harder/easier" follow-up on an existing draft.
