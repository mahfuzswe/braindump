# 0009. Rename the app to BrainDump; stored identifiers keep "ebb"

Date: 2026-12-10

## Status

Accepted

## Context

The app was built as Ebb, after Ebbinghaus and the ebb of memory. Its owner has renamed it
BrainDump. The name appears in two kinds of place:

- **Words people read:** the page title, the header, the install manifest, copy on the screens,
  the README and the backup file's download name.
- **Identifiers baked into data that already exists:**
  - the IndexedDB database name, `ebb`
  - the `"app": "ebb"` marker inside every backup file
  - the service worker's cache-name prefix, `ebb-`

Renaming an identifier is not free. A new database name opens a new, empty database: every card
already stored would vanish from the app, still on disk but unreachable. A new backup marker makes
every backup downloaded before the rename fail validation ("not a backup"). A new cache prefix
leaves the old caches behind, because the worker only cleans up names with its own prefix.

## Decision

**Rename everything people read. Keep the three stored identifiers as `ebb`.**

Each kept identifier has a comment at its definition that points here. Nobody sees them, so the
inconsistency costs nothing but a sentence of explanation, and keeping them costs no data.

The earlier ADRs say "Ebb" because that was the name when they were written. They are records of
those decisions and are left as they are.

## Consequences

- Existing libraries, backups and offline caches carry on working after the rename, with no
  migration.
- A reader of the code meets `ebb` in three places and finds the reason next to each one.
- If the identifiers ever must change, that needs a real migration: a Dexie copy from the old
  database to the new one, and an import that accepts both backup markers. That is a separate
  decision.
- The GitHub repository and its Pages URL (`/ebb/`) are named separately. The build runs from any
  path, so renaming the repository needs no code change. GitHub redirects the repository's old URL
  but not the Pages one.
