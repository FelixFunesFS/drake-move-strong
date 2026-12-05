# UI primitives
- Hover and selected states use the `highlight` token (gold in `:root`, tide tint in `.app-shell`); `accent` stays the one gold focal action, so shared buttons look unchanged on public pages while the app keeps gold for a single action.
- Explain controls with `InfoTip` (opens on hover, focus and tap) or `WithTip` around an icon-only button; never rely on the `title` attribute alone for instructions a phone user needs.
