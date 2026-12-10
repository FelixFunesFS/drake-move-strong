# Editorial studio
- Generate validated plain-text sections and escape them into article HTML; this prevents model output becoming executable markup.
- Render newsletters through the shared email family renderer; generation and download never publish or send, keeping owner approval and delivery consent separate.
- Validate the caller's owner role before generation and never accept a client-specified model; this limits spending to the app's editorial interface.
