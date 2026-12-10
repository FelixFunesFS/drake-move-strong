# Import and campaign planning
- Return campaigns stage contacts in admin-only `winback_contacts`; attendance is not consent, current-pass holders are excluded, and loading never enrolls or sends. This keeps migration planning separate from marketing permission.
- Combine imported duplicate packs only when expiry dates match; otherwise retain the conflict for review, so merging cannot erase a purchased expiry.
- PunchPass Studio Pulse uses isolated `pulse_snapshot` CSV fields and database-calculated `admin_report('punchpass', ...)`; never simulate operational accounts, invoices or bookings, because reporting imports must not activate, charge or message clients. Missing prices, capacity and subscription history remain unavailable, not estimates.
- Snapshot periods end on the export date; default to twelve calendar months, keep current-base counts and lifetime history unfiltered, and calculate outcome rates against filtered source rows in the database so overlapping flags cannot inflate the denominator.

- Coach hybrid slots use `groupHybridClasses` only after staff scope, pairing unambiguous matching Studio/Zoom names, start/end and coach; keep capacity, attendance, cancellations and workout history session-specific so grouping never changes permissions or merges reservations.
