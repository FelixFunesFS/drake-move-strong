# Email presentation
- Render app-owned email frames through `emailDesign.ts` and share `nurtureEmails.ts` definitions across preview, export and delivery; this prevents inbox content drifting from owner previews. Keep literal inline email tokens separate from app UI CSS.
- Derive absolute image URLs in `emailAssets.ts` from committed asset pointers; email clients cannot resolve relative image URLs.

- Select compositions through `emailKindFor` without altering consent categories or timing; visual changes must never turn service notices into marketing.
- Texts are utility only: essential alerts (waitlist spot, class change/weather, billing) plus at most one non-essential text per member per rolling week (`smsFrequencyCapReached`); marketing never goes by text and routine class reminders have no text body, so members are not over-messaged.

- David's launch checklist items live only in `ownerChecklist.ts`; the private link saves through the `owner-checklist` function, which derives "done" and sends the single completion notice, and the browser only reads those tables as an admin, so a link holder cannot forge progress.
