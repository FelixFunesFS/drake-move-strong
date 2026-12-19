# Email presentation
- Render app-owned email frames through `emailDesign.ts` and share `nurtureEmails.ts` definitions across preview, export and delivery; this prevents inbox content drifting from owner previews. Keep literal inline email tokens separate from app UI CSS.
- Derive absolute image URLs in `emailAssets.ts` from committed asset pointers; email clients cannot resolve relative image URLs.

- Select compositions through `emailKindFor` without altering consent categories or timing; visual changes must never turn service notices into marketing.
- Texts are utility only: essential alerts (waitlist spot, class change/weather, billing) plus at most one non-essential text per member per rolling week (`smsFrequencyCapReached`); marketing never goes by text and routine class reminders have no text body, so members are not over-messaged.

- David's launch checklist items live only in `ownerChecklist.ts`; the `owner-checklist` function derives "done", opens each step only after the one before it (`phaseStates`), fills listing copy from his confirmed answers (`studioFacts`) and message previews from the live `message_templates` rows, and emails one notice per finished step. The browser never decides progress, so a link holder cannot answer ahead, and a fact or message is never retyped in two places.
- A member's text reply is filed in `contact_submissions` with the `TEXT_REPLY` topic by `twilio-inbound-sms`, so it reaches the owner through the same alert and Needs Attention queue as a website inquiry; only numbers on a member's text preferences are kept.
