# Challenges (free member perk)

- Members read through `challenge_overview` / `challenge_detail` and write only through `join_challenge`, `log_challenge_progress`, `remove_challenge_log`, `set_challenge_board` and `leave_challenge`; totals and finishes are derived from entries in those functions, never sent by the browser, so the board cannot be faked.
- Keep `src/lib/challenges.ts` (3 grace days, daily limit, log window, pace) in step with those functions; the database is the authority and the browser copy only explains a refusal before sending.
- Board names are first name + last initial, shown only for members who opted in and only to members and staff; studio totals count everyone.
- Owners edit `challenges` rows directly (admin-only policy); the `challenges_guard` / `challenges_retarget` triggers keep dates and finishes consistent with logged entries.
- New challenge notifications go through the `domain_events` outbox like every other member message.
