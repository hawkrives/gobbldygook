# Auditor Worker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the auditor in a web worker, with a time limit, progress and a way to stop.

**Architecture:** Each part of `modules/gob-web/workers/` has one job. `audit-engine.ts` (with `audit-engine.py`) starts Python and runs one audit in steps of 200 ms. `audit-run.ts` decides what to run and for how long, with the clock and engine passed in. `audit-files.ts` checks downloads. `audit.worker.ts` connects them to messages, and `audit.ts` is what the app calls.

**Tech Stack:** Pyodide 314.0.8 from npm, TypeScript 7, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-auditor-in-a-worker-design.md` (step 3 of its "Order of work")

## Global Constraints

- Each area gets one second, then unfinished ones get up to 60 seconds each, once the plan has been unchanged for two seconds.
- One audit at a time. A newer plan replaces the old one without restarting Python.
- Python comes from our own site, never a CDN.
- The build doesn't include the auditor until the results screen uses it.

## Review Focus

- Stopping during the second round, which starts over: must not replace a better result from the first.
- A missing Python file: Pyodide waits forever, so the worker has to notice.
- One area failing must not lose the others.
- A computer going to sleep mid-audit must not look like a stuck worker.
- A major with no rules must still count as a declared major for the degree.

---

- [x] **Task 1:** `declareAreas` in `@gob/auditor`, and Pyodide's files and the download size in `fetch-auditor.ts`
- [x] **Task 2:** `audit-run.ts`, tested with a fake engine and clock: rounds, limit, progress, stop, cancel, errors
- [x] **Task 3:** `audit-files.ts`: byte counts, and `index.html` standing in for a missing file
- [x] **Task 4:** `audit-engine.ts`, tested with the real auditor and rules, including the ASIAN 220 and Creativity cases
- [x] **Task 5:** `audit.worker.ts` and `audit.ts`: replacing, stopping, crashing and silent workers
- [x] **Task 6:** Try the built worker in a browser, with each file missing in turn
