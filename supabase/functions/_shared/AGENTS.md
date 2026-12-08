# Email presentation
- Render app-owned email frames through `emailDesign.ts` and share `nurtureEmails.ts` definitions across preview, export and delivery; this prevents inbox content drifting from owner previews. Keep literal inline email tokens separate from app UI CSS.
- Derive absolute image URLs in `emailAssets.ts` from committed asset pointers; email clients cannot resolve relative image URLs.
