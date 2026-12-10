# Clean Queue & Connect Real-Time Lead Alerts

## Outcome
Keep **Needs attention** focused on inquiries David should act on, and email him when a new website or chatbot inquiry arrives. Preserve the original messages, dates, and contact details even if email fails.

## What is confirmed
- Website messages are stored in `contact_submissions`; chatbot inquiries are stored in `leads`. Both currently appear in the owner queue when their status is `new`.
- The contact function contains an email placeholder, and chatbot capture saves without sending an alert.
- The existing Resend connection is linked, and the messaging outbox already sends other studio emails. Reuse it rather than introducing a second email system.
- Current records include explicit test messages and clear sales pitches. A stored message proves a submission occurred, **not** that the sender is authentic. Earlier claims that all remaining inquiries were “100% real” were too strong.

## 1. Clean the existing queue safely
- Recheck all current messages and classify only explicit tests and unmistakable unsolicited vendor pitches.
- Move those exact records out of Needs attention using reversible statuses; do not delete them or mark them as contacted clients.
- Preserve prospective-client inquiries, thank-you notes, and uncertain messages. Do not classify a message as a test just because of its sender’s name or email.
- Keep legitimate partnership inquiries separate from obvious spam; leave ambiguous cases available for David to decide.
- Report how many were removed from the active queue and how many remain, with original submission dates shown in Charleston time.

## 2. Add simple owner controls
- Retain **Mark handled** and add **Spam / Ignore**, with an Undo action restoring the exact previous status.
- Provide a compact way to review excluded messages and restore mistakes without adding another row of filters to the home screen.
- Keep source and submission date visible. Clearly distinguish a new inquiry from an old unresolved one; do not relabel old messages as new arrivals.
- Keep actions admin-only, with pending feedback and recoverable error states on mobile and desktop.

## 3. Connect immediate owner emails
- For each newly saved website or chatbot inquiry, queue one owner-notification event and immediately request processing; retain the scheduled worker as the retry fallback.
- Proposed routing: **david@drake.fitness**, copied to **ddrake311@gmail.com**, matching existing studio-intake routing. Keep recipients server-controlled and editable through owner settings, never supplied by a visitor.
- Include the sender’s name, contact details, interest, source, Charleston submission time, and message, with an **Open inquiry** link to the owner portal. Treat visitor content as untrusted and escape it.
- Keep the email concise and operational, using the existing email family and editable Admin → Messaging template.
- Check the existing sender configuration before enabling sends. A linked connection alone does not prove delivery works.
- Store first: an email failure must not lose a lead or invite a duplicate form submission. Show genuine delivery failures through the existing owner attention/activity views.
- Do not email visitors, add SMS alerts, or start marketing sequences in this pass.

## 4. Handle older inquiries without an email flood
- Do not automatically send individual alerts for historical submissions.
- After cleanup, prepare one clearly labeled backlog summary of retained inquiries for David, including original dates. Send only after the new-email path has been verified.
- Do not claim earlier delivery was impossible everywhere: the current function confirms the missing send path, but mailbox forwarding, older deployments, or external services require separate evidence.

## Technical approach
- Extend the existing `domain_events` → `process-messaging-outbox` path to support owner alerts for submissions without member accounts; keep rendering and policy decisions in the shared messaging modules.
- Insert the submission and its idempotent notification event atomically through a service-only database function, so a saved inquiry cannot silently miss its alert event.
- Derive event and provider idempotency keys from the submission identity; retries must not duplicate alerts. Keep notification delivery separate from inquiry handling status.
- Verify existing status constraints, grants, and RLS before adding reversible dispositions; preserve anonymous write protection and admin-only reads/actions.
- Use narrow authenticated links to an inquiry, not public links exposing personal information.
- Keep copy in `message_templates`, with a dedicated essential owner-alert template; preserve all existing member email categories, consent behavior, and sequences.
- Reuse current shared validation and honeypot behavior. Automated content classification and broader login/spam hardening are outside this scope.
- Record the structural rules in `AGENTS.md` and update the existing roadmap when implementation completes.

## Verification
- Add focused tests for exact-record cleanup, ambiguous-message preservation, status restoration, fixed recipients, atomic event creation, escaping, and retry idempotency.
- Submit one labeled website test and one chatbot test, confirm stored rows and events, and confirm the corresponding provider-accepted sends and delivery evidence where available.
- Use the existing preview destination **envision@mkqconsulting.com** for initial email checks so tests do not fill David’s inbox. Then verify the configured production routing with a clearly labeled owner test.
- Exercise Spam / Ignore and Undo in the owner portal at mobile and desktop widths, checking that restored messages reappear and errors do not leave misleading state.
- Remove only the created test records by ID after verification; retain real messages, delivery history, and unrelated records.
- State explicitly if inbox delivery cannot be confirmed; provider acceptance is not proof David read or received it in his inbox.

## Not included
- Automatic spam scoring, CAPTCHA, or a blanket filter that could hide legitimate clients.
- Bulk outreach to old leads, visitor confirmations, SMS, push notifications, or win-back campaigns.
- Recovering past emails from David’s mailboxes or proving sender identity.
- Permanent deletion of inquiries or unrelated changes to billing, booking, intake, or legal records.