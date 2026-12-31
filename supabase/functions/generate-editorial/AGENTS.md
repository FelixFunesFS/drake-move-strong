# Editorial studio
- Generate validated plain-text sections and escape them into article HTML; this prevents model output becoming executable markup.
- Render newsletters through the shared email family renderer; generation and download never publish or send, keeping owner approval and delivery consent separate.
- Validate the caller's owner role before generation and never accept a client-specified model; this limits spending to the app's editorial interface.
- Keep facts, research, visual explainers and reader prompts as structured plain text, escaped by the shared article/email renderers; numerical bars require owner-supplied data and a source, while research requires a real HTTPS citation or is omitted.
- Generate supporting images only on a separate owner action, save them to public blog storage, and restrict them to realistic non-people still lifes without logos or embedded text; authentic Drake photography remains the lead image.

- Keep edition reading budgets and shortening in policy.ts; generated HTML carries editorial-body so preview and public posts share token-based styles, while email uses its own literal presentation tokens.

- Keep voice, writing shape and honesty rules only in `_shared/editorialVoice.ts`; write → detect issues → edit, so copy is fixed by an editor instead of cut by the length limiter, and `keepEvidence`/`keepChartData` stop later passes from changing sources or numbers.
- Plan topics through `planWeek`, which stores `source.nextTopic`; "Next up" is a promise the following weekly edition keeps, so it is blank when nothing is planned.
- Revise saved editions through `editorial-approval` (`revise`/`restore`): changed copy revokes the open approval link, keeps one earlier version for Undo, and feeds review notes back as tone preferences.
