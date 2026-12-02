# Legacy data migration source

`legacy-toko-sakala-snapshot.json` is a preserved import snapshot that was previously stored at the repository root.

- It is retained as a migration source, not loaded automatically by the application.
- Do not use this snapshot as production seed data or overwrite Neon.
- Any import must be explicitly reviewed, transformed with a versioned migration script, and tested on a disposable Neon branch first.
- Treat its contents as business data. Do not paste records into logs, prompts, public documentation or screenshots.
