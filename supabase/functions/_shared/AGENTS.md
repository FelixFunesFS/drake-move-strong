# Email presentation
- Render app-owned email frames through `emailDesign.ts` and share `nurtureEmails.ts` definitions across preview, export and delivery; this prevents inbox content drifting from owner previews. Keep literal inline email tokens separate from app UI CSS.
- Derive absolute image URLs in `emailAssets.ts` from committed asset pointers; email clients cannot resolve relative image URLs.

- Select compositions through `emailKindFor` without altering consent categories or timing; visual changes must never turn service notices into marketing.
- Texts are utility only: essential alerts (waitlist spot, class change/weather, billing) plus at most one non-essential text per member per rolling week (`smsFrequencyCapReached`); marketing never goes by text and routine class reminders have no text body, so members are not over-messaged.
