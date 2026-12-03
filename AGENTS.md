# Member platform architecture
- Use the existing lazy authentication provider and separate role table for private portal access; this avoids duplicate providers and privilege escalation.
- Route payment calls through the shared gateway Stripe client; managed payment keys are connection identifiers, not provider secrets.
- Keep test and live billing rows explicitly environment-scoped and leave legacy manually assigned memberships untouched until migration; previews share the production database.
- Apply payment event records, invoice reconciliation and credit grants in one locked database transaction; failed work must roll back and retries must not duplicate credits.
- Treat credit ledger entries as immutable financial history and route adjustments through the audited admin RPC; never trust a client-provided balance.
- Keep the public PunchPass schedule and purchase links until the native booking cutover is verified; Phase 1 billing alone is not the replacement schedule.
- Bridge PunchPass occurrences by their source class URL, convert times in the studio timezone, preserve native reservations, and keep unknown-capacity sessions pending; this avoids duplicate imports and guessed booking limits.
- Preserve source instructor names separately from staff account assignments; imported names must never create accounts or grant coach privileges.
- Validate payment return origins through the shared pure app-origin allowlist, including this project's hosted preview; this prevents preview failures without allowing arbitrary redirects.
