# Auditor Input Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collect the auditor and the St. Olaf rules at pinned versions, and turn a student's plan into what the auditor reads.

**Architecture:** Pure functions in `@gob/auditor` do the thinking: which rules fit a student (`match-areas.ts`), what the student looks like to the auditor (`input.ts`), and what goes in the index (`area-index.ts`). `gob-web/scripts/fetch-auditor.ts` only downloads, converts and writes.

**Tech Stack:** TypeScript 7 (strict, type-stripped by Node), Vitest, js-yaml, the system `tar`.

**Spec:** `docs/superpowers/specs/2026-12-27-auditor-in-a-worker-design.md` (step 2 of its "Order of work")

## Global Constraints

- Pinned commits live in one JSON file, `modules/gob-web/scripts/auditor-sources.json`. Downloads that aren't pinned by commit carry a checksum.
- The output goes to `modules/gob-web/static/auditor/` and is not committed.
- Finished courses are sent as an A taken for a grade, with no tags. `missing.ts` depends on this.
- The student's name is never part of the input.
- An area without a match says so. It never falls back to a similar name.
- Nothing downloads during `mise run build` yet, because nothing uses it yet. The worker step adds that.

## Review Focus

- The same course in two active schedules: the auditor crashes on a repeated `clbid`. Send it once.
- "Research" is the course data's type for every ordinary course. Must not become the auditor's `research`.
- Labs have no credits, and most courses have no gen-eds or section. Must not send `undefined`.
- Transfer and AP credit filed under this year must read as done, not as registered for later.
- YAML that JavaScript and Python read differently (`no`, dates, `010`) would quietly change a rule. Compare every file against PyYAML.

---

### Task 1: Student input

**Files:** `modules/gob-auditor/input.ts`, test `__tests__/input.test.ts`

**Produces:** `currentTerm(now: Date): Term`, `buildStudent({matriculation, areas, courses, now}): AuditorStudent`

- [x] Test finished, current and later terms, transfer and abroad terms, each month, course types, missing fields, repeated courses
- [x] Watch it fail, implement, watch it pass, commit

### Task 2: Matching areas

**Files:** `modules/gob-auditor/{area-index,match-areas}.ts`, tests `__tests__/{area-index,match-areas}.test.ts`

**Produces:**

- `buildIndex(files: AreaFile[]): AreaIndexEntry[]`, which leaves out placeholders and rejects malformed files
- `matchAreas({index, studies, catalog, choices}): AreaMatch[]`, each `match`, `choose`, `not-yet` or `unknown`

- [x] Test newest-at-or-before, aliases, renamed areas, ambiguous areas and the student's choice, emphases, areas newer than the student
- [x] Watch it fail, implement, watch it pass, commit

### Task 3: Fetch script

**Files:** `modules/gob-web/scripts/{fetch-auditor.ts,auditor-sources.json}`, `mise.toml`, `.gitignore`

**Produces:** `static/auditor/index.json` (`{sources, areas}`), `areas/*.json`, `dp.json` (path to Python source), the `attrs` wheel, `LICENSE.txt`

- [x] Write it, run it, and run it again to see that it skips
- [x] Compare every converted area with PyYAML
- [x] Run the fetched auditor in Pyodide on a plan built by Task 1, for every area
- [x] Run all checks, commit
