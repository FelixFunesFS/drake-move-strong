# Import and campaign planning
- Return campaigns stage contacts in admin-only `winback_contacts`; attendance is not consent, current-pass holders are excluded, and loading never enrolls or sends. This keeps migration planning separate from marketing permission.
- Combine imported duplicate packs only when expiry dates match; otherwise retain the conflict for review, so merging cannot erase a purchased expiry.
