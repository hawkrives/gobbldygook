# Auditor Results Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let students try the new audit, and show what it found.

**Architecture:** Everything is in `modules/gob-web/modules/audit/`. `state.ts` turns the worker's events into state, and `wording.ts` turns state into words; both are plain functions. `provider.tsx` runs the audit above a student's pages, so it carries on while they move between them. `audit-panel.tsx` is the sidebar's summary, `audit-screen.tsx` is the page at `/student/:id/audit`, and `rule.tsx` draws one rule. `@gob/auditor` decides what counts as "covered".

**Tech Stack:** React 18, styled-components 5, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-auditor-in-a-worker-design.md` (step 4 of its "Order of work")

## Global Constraints

- Nothing downloads until the student opens "Try the new audit". The current checker stays the default.
- The choice to use it, and which area a name stands for, stay on the device.
- Never say "you will graduate", and never say "Not yet" unless the search finished.
- Works at 320 pixels wide. Buttons and rows are at least 44 pixels tall.

## Review Focus

- "Covered" must not appear when the numbers fall short, whatever the reason for the doubt.
- An unmet requirement must say "Still needed", even if the auditor gave up before trying it. Only a choice that something else met is "Not used".
- Changing the student's name must not start the audit again. Changing a course must.
- Old results stay up while new ones are found, and say that they are old.
- A failed download must be easy to retry.

---

- [x] **Task 1:** `answer.ts` in `@gob/auditor`: covered by grades, and the parts of an area that all have to be met
- [x] **Task 2:** `state.ts`, `wording.ts` and `storage.ts`, with tests
- [x] **Task 3:** `provider.tsx`, tested with a stand-in for the worker: opting in, changed plans, stopping, leaving, retrying
- [x] **Task 4:** The panel, page and rules, at phone and desktop sizes
- [x] **Task 5:** Fetch the auditor before building, and test the real thing in Playwright
