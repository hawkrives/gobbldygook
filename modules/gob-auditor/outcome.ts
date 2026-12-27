import type { AuditStatus, MissingData } from "./types.ts"

/**
 * How far along a rule is, from finished to beyond repair. `broken` is a
 * maximum that has been passed: it fails everything above it, even in "one of
 * these".
 */
export type Level = "done" | "in-progress" | "registered" | "unmet" | "broken"

const ORDER: readonly Level[] = [
  "done",
  "in-progress",
  "registered",
  "unmet",
  "broken",
]

export function passes(level: Level): boolean {
  return level !== "unmet" && level !== "broken"
}

/** The level furthest from finished, or `done` for none at all. */
export function furthest(levels: readonly Level[]): Level {
  return ORDER[Math.max(0, ...levels.map((l) => ORDER.indexOf(l)))] ?? "broken"
}

/**
 * A rule judged twice: as if everything we don't know goes against the
 * student, and as if it all goes their way. If only the second passes, we
 * can't say.
 */
export type Outcome = {
  readonly worst: Level
  readonly best: Level
  /** What could make the difference. */
  readonly missing: readonly MissingData[]
}

export function certain(level: Level): Outcome {
  return { worst: level, best: level, missing: [] }
}

export function unsure(
  worst: Level,
  best: Level,
  missing: readonly MissingData[],
): Outcome {
  return { worst, best, missing }
}

export function isUnsure(outcome: Outcome): boolean {
  return !passes(outcome.worst) && passes(outcome.best)
}

/** What a student should see. */
export function verdict(outcome: Outcome): {
  status: AuditStatus
  missing: MissingData[]
} {
  const { worst, best } = outcome
  if (isUnsure(outcome)) {
    return { status: "not-checked", missing: [...new Set(outcome.missing)] }
  }
  const known = passes(worst) ? worst : best
  return {
    status: known === "unmet" || known === "broken" ? "not-met" : known,
    missing: [],
  }
}

function combine(
  outcomes: readonly Outcome[],
  rule: (pick: (outcome: Outcome) => Level) => Level,
): Outcome {
  return {
    worst: rule((o) => o.worst),
    best: rule((o) => o.best),
    missing: outcomes.filter(isUnsure).flatMap((o) => o.missing),
  }
}

/** Every one must pass. */
export function all(outcomes: readonly Outcome[]): Outcome {
  return combine(outcomes, (pick) => furthest(outcomes.map(pick)))
}

/**
 * At least `needed` of the items must pass, and every check. This follows
 * `BaseCountRule.status` in the auditor.
 */
export function atLeast(
  needed: number,
  items: readonly Outcome[],
  checks: readonly Outcome[],
): Outcome {
  return combine([...items, ...checks], (pick) => {
    const itemLevels = items.map(pick)
    const checkLevels = checks.map(pick)
    if ([...itemLevels, ...checkLevels].includes("broken")) {
      return "broken"
    }
    const passing = itemLevels.filter(passes)
    if (passing.length === 0 || passing.length < needed) {
      return "unmet"
    }
    return furthest([...passing, ...checkLevels])
  })
}
