# Auditor Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Degreepath auditor's result JSON into a small, typed tree that says "not checked" whenever the answer depends on data Gobbldygook doesn't have.

**Architecture:** A new package, `@gob/auditor`, with no React, DOM or worker code. Each rule is judged twice: once as if missing data goes against the student (`worst`), once as if it goes their way (`best`). Equal answers give a real status. Different answers mean "not checked". Counting up the tree repeats the auditor's own logic for both.

**Tech Stack:** TypeScript 7 (strict, type-stripped by Node), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-auditor-in-a-worker-design.md`

This plan is step 1 of the spec's "Order of work". Input and the fetch script, the worker, and the results screen get their own plans once this has shown what they need.

## Global Constraints

- No new dependencies.
- An unknown node type, status, operator, predicate key or assertion key is an error naming where it is, never a blank.
- Do not convert to the current `EvaluationResult`.
- Statuses: done, in progress, registered, not met, not checked.
- "Waived" reads as done. "Pending approval" reads as not checked.
- Messages keep only text, lists and `https` links.
- Nothing ever says "you will graduate".
- The reader assumes the input described in the spec: finished courses are sent as a graded A, with no tags, performances or proficiencies.

## Review Focus

- A hidden tag rule inside "one of these": the student could be told "not met" when tags could rescue it. Must be not checked.
- A maximum on S/U courses, which reads as met because we send none as S/U. Must be not checked.
- A rule over already claimed courses ("6 of these at level 300") is short because a tag rule elsewhere claimed nothing. Must be not checked.
- A new kind of predicate in a later auditor version. Must fail loudly, or we could vouch for a rule we can't check.
- A message with a `javascript:` link, a script, or a stray `>` ("SIS > Forms & Links"). Must lose the danger and keep the text.

---

### Task 1: Messages

**Files:** `modules/gob-auditor/{package.json,message.ts}`, test `__tests__/message.test.ts`

**Produces:** `parseMessage(html: string): Message`, where `Message = MessageBlock[]`, a block is `{type: "text", content: Inline[]}` or `{type: "list", ordered: boolean, items: Inline[][]}`, and `Inline = string | {text: string, href: string}`.

- [x] Test paragraphs, lists, `https` links, unsafe links and scripts, entities, stray `<`, `>` and `&`
- [x] Watch it fail, write a small tokenizer (there is no DOM in a worker), watch it pass, commit

### Task 2: Reader

**Files:** `modules/gob-auditor/{types,raw,missing,outcome,read,headline,index}.ts`, tests `__tests__/{read,snapshots,headline}.test.ts`, `__tests__/snapshots/*.json`

**Produces:**

- `readAudit(json: unknown): AuditArea`, throwing `AuditFormatError`
- `headline(area: AuditArea, options: {finished: boolean}): Headline`, one of `"not-yet" | "not-in-best-match" | "on-track" | "on-track-as-far-as-we-can-check" | "cannot-check"`

| File          | Job                                                             |
| ------------- | --------------------------------------------------------------- |
| `types.ts`    | What the reader returns                                         |
| `raw.ts`      | Checks fields of untrusted JSON                                 |
| `missing.ts`  | Which rules depend on missing data, and in which direction      |
| `outcome.ts`  | Combines worst and best cases, following the auditor's counting |
| `read.ts`     | Walks the result                                                |
| `headline.ts` | The one-line answer                                             |

Missing data either could **add** matching courses (tags) or **remove** them (a real grade below our assumed A):

| Rule                   | Could add               | Could remove             |
| ---------------------- | ----------------------- | ------------------------ |
| At least N, met        | stands                  | not checked              |
| At least N, not met    | not checked             | stands: not even with As |
| At most, exactly, mean | not checked, met or not | not checked, met or not  |

- [x] Test each row of the table, counting, claimed courses, conditions, pending approval, unknown types, and courses used elsewhere
- [x] Test all 25 saved results: no errors, and wherever nothing is missing, the reader's status equals the auditor's
- [x] Watch them fail, implement, watch them pass
- [x] Run the same comparison over real `stolaf-areas` results locally (not committed: those rules have no license)
- [x] `mise run lint`, `typecheck`, `test`, `format-check`, then commit
