# Qualify an archived Arcade corpus

Use an archived JSONL manifest and its associated project file maps.
Each row supplies a unique `id`, a relative `filesPath`, and the
`filesSha256` of the JSON file map sorted by filename. The file map
includes `pxt.json` and the source and assets declared by that project.
The original corpus and its reasons for exclusions can remain private.

```sh
node cli.mjs setup
node scripts/audit-corpus.mjs audit /path/to/corpus.jsonl /path/to/report.jsonl
```

Compiler and SDL prerequisites are the same as the Linux exporter. Set
`BW_ARCADE_EXTENSION_CACHE` to the verified offline cache for extensions
outside the bundled set. The optional fourth and fifth arguments are a
zero-based starting index and a positive count, so a replay can cover a
specific range. Keep reports from different compiler revisions separate.

The first line records the manifest digest, compiler revision, optimization
and controller sequence. Each later line identifies the game and reports
PXT, translation, link, startup, or a six-frame smoke pass. A timeout is a
recorded failure. A smoke pass proves startup and the scripted inputs.
Use longer PXT reference traces for gameplay that depends on later scenes,
timers, saves, and resets. Mark a template, library, or original PXT failure
in the source manifest's eligibility review, rather than counting it as a
standalone game.
