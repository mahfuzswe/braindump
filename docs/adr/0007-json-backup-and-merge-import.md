# 0007. JSON backup, and import by merge

Date: 2026-12-10

## Status

Accepted

## Context

The user's library lives only in their browser (ADR 0003). Clearing site data, a browser reset or
a new laptop loses it for good. The brief requires export and import, surfaced where a person
would actually find them.

Import into a library that already has cards needs a rule. The options:

- **Replace everything.** Simple to explain, but one wrong file wipes months of history, and the
  confirmation dialog is the only thing standing between the user and that loss.
- **Only into an empty library.** Safe, but useless for the common case of combining an old
  backup with a library that has kept growing.
- **Merge.** Add what is new and leave what exists alone.

## Decision

**Export** writes one JSON file:

    { "app": "ebb", "format": 1, "exportedAt": "<UTC ISO>", "sources": [...], "cards": [...] }

Records are stored exactly as in the database, including every card's full `history`. `format`
is a version number for the file itself, separate from the Dexie schema version, and changes only
when the file's shape does.

**Import merges, and never overwrites.**

- The file is validated in full before anything is written. The checks cover the shape, every
  timestamp being a canonical UTC instant, grades, steps within the ladder, and every card pointing
  at a source that is either in the file or already stored. One bad record refuses the whole file.
  The user is told what was wrong; nothing is half-imported.
- A source or card whose id already exists is **skipped**, even if its contents differ. Existing
  history is append-only (CLAUDE.md) and an import must not be a way around that.
- Everything new is written in one transaction.
- The user is told how many sources and cards were added and how many were already there.

Format-1 files written before a future change to the schema will be upgraded in the domain on the
way in, the way the Dexie migrations upgrade stored data.

Export and import sit at the foot of the Library screen, where the cards are, under a heading that
says plainly why it matters: the data lives only in this browser.

## Consequences

- Importing the same backup twice is harmless: the second import adds nothing.
- A card edited in one copy and not the other cannot be reconciled. Ebb has no card editing, so
  today this only arises from two divergent histories of the same card. The stored version wins
  and the user is told how many were skipped. If sync arrives (out of scope for v1), it will need
  a real merge of histories. This rule is deliberately not that.
- Ids are UUIDv7-style and globally unique, so cards from two different libraries never collide.
- There is no "restore and replace". A user who wants that clears site data first, which is a
  deliberate act outside the app.
