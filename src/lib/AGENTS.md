# Import and campaign planning
- Return campaigns stage contacts in admin-only `winback_contacts`; attendance is not consent, current-pass holders are excluded, and loading never enrolls or sends. This keeps migration planning separate from marketing permission.
- Combine imported duplicate packs only when expiry dates match; otherwise retain the conflict for review, so merging cannot erase a purchased expiry.
- PunchPass Studio Pulse uses isolated `pulse_snapshot` CSV fields and database-calculated `admin_report('punchpass', ...)`; never simulate operational accounts, invoices or bookings, because reporting imports must not activate, charge or message clients. Missing prices, capacity and subscription history remain unavailable, not estimates.
- Snapshot periods end on the export date, default to the Monday-start week, and keep current-base counts/history unfiltered; database reports normalize known hybrid names and divide by recorded date/time/class slots only. Attendance exports cannot establish empty scheduled sessions or capacity; never label recorded-session averages as verified held-session fill rates.
- Owner Today receives `studio_baseline` from `admin_report` using the explicit schedule-source cutover switch and the same snapshot metrics as Studio Pulse; never infer cutover from zero memberships or the communication lock, add imported clients to native counts, or estimate missing revenue.

- Coach hybrid slots use `groupHybridClasses` only after staff scope, pairing unambiguous matching Studio/Zoom names, start/end and coach; keep capacity, attendance, cancellations and workout history session-specific so grouping never changes permissions or merges reservations.

- Studio Pulse channel chart averages share the database combined recorded-session denominator; never divide by calendar days or merge channel denominators, so missing classes do not skew comparisons.
