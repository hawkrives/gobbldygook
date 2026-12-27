import {
  type Answer,
  type AreaMatch,
  type AuditCheck,
  type AuditNode,
  answer,
  type AreaIndexEntry,
  type Headline,
  headline,
  isMet,
  type MissingData,
} from "@gob/auditor"
import type { AreaResult, AuditState, Progress } from "./state.ts"

export const ANSWERS: Readonly<Record<Answer, string>> = {
  done: "Done",
  "in-progress": "In progress",
  registered: "In your plan",
  covered: "Covered, if your grades are high enough",
  "not-met": "Still needed",
  "not-checked": "Not checked",
}

const HEADLINES: Readonly<Record<Headline, string>> = {
  "not-yet": "Not yet",
  "not-in-best-match": "Not in the best match so far",
  "on-track": "On track",
  "on-track-with-grades": "On track, if your grades are high enough",
  "on-track-as-far-as-we-can-check": "On track, as far as we can check",
  "cannot-check": "We can’t check this yet",
}

export type Tone = "good" | "missing" | "unsure" | "quiet"

/** The one-line answer for an area. */
export function describeResult({ audit, finished }: AreaResult): {
  readonly text: string
  readonly tone: Tone
} {
  const kind = headline(audit, { finished })
  let tone: Tone = "unsure"
  if (kind === "not-yet" || kind === "not-in-best-match") {
    tone = "missing"
  } else if (kind !== "cannot-check") {
    tone = "good"
  }
  return { text: HEADLINES[kind], tone }
}

export const MISSING: Readonly<Record<MissingData, string>> = {
  tags: "The college marks which courses count, and we don’t have that list yet.",
  grades: "This depends on your grades, or on courses taken S/U.",
  department: "Your department decides this.",
  proficiency: "We don’t know about proficiency exams.",
  performances: "We don’t know about recitals and performances.",
}

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many

/** Numbers without noise like 2.0000001, and with at most two decimals. */
const tidy = (count: number) => String(Math.round(count * 100) / 100)

const UNITS: Readonly<Record<string, readonly [one: string, many: string]>> = {
  "count(courses)": ["course", "courses"],
  "count(distinct_courses)": ["different course", "different courses"],
  "count(terms)": ["term", "terms"],
  "count(subjects)": ["subject", "subjects"],
  "count(areas)": ["declared major", "declared majors"],
  "count(performances)": ["performance", "performances"],
  "count(recitals)": ["recital", "recitals"],
  "count(terms_from_most_common_course)": [
    "term of the same course",
    "terms of the same course",
  ],
  "count(terms_from_most_common_course_by_name)": [
    "term of the same course",
    "terms of the same course",
  ],
  "count(religion_traditions)": ["religious tradition", "religious traditions"],
  "count(math_perspectives)": ["perspective", "perspectives"],
  "sum(credits)": ["credit", "credits"],
  "sum(credits_from_single_subject)": [
    "credit in one subject",
    "credits in one subject",
  ],
}

function amount(count: number, what: string): string {
  // Fall back to the auditor's own name, such as "count(new_thing)"
  const fallback = what.replace(/^\w+\((.*)\)$/, "$1").replaceAll("_", " ")
  const [one, many] = UNITS[what] ?? [fallback, fallback]
  return `${tidy(count)} ${plural(count, one, many)}`
}

/** Describe one measurement, such as "At least 3 courses. You have 2." */
export function describeCheck({
  what,
  comparison,
  needed,
  have,
  missing,
}: AuditCheck): string {
  const isGpa = what === "average(grades)"
  if (isGpa && comparison === "at-least") {
    return `A GPA of at least ${needed.toFixed(2)}.`
  }
  const goal = isGpa ? `a GPA of ${needed.toFixed(2)}` : amount(needed, what)
  const phrases = {
    "at-least": `At least ${goal}`,
    "more-than": `More than ${goal}`,
    "at-most": `At most ${goal}`,
    "less-than": `Less than ${goal}`,
    exactly: `Exactly ${goal}`,
    not: `Anything but ${goal}`,
  }
  // We send every finished course as an A, so our GPA would mean nothing
  if (have === null || isGpa) {
    return `${phrases[comparison]}.`
  }
  // Grades could only take courses away, but we may not have seen them all
  const mayHaveMore =
    missing.some((m) => m !== "grades") ||
    (missing.length > 0 && comparison !== "at-least")
  const seen = mayHaveMore ? "We can see" : "You have"
  return `${phrases[comparison]}. ${seen} ${tidy(have)}.`
}

/** How far along an unmet rule is, such as "1 of 3 courses". */
export function tally(node: AuditNode): string | null {
  switch (node.kind) {
    case "requirement": {
      const [only] = node.children
      return only && node.children.length === 1 ? tally(only) : null
    }
    case "count":
      return node.needed > 1
        ? `${node.children.filter(isMet).length} of ${node.needed}`
        : null
    case "query": {
      const unmet = node.checks.find(
        (c) => c.status === "not-met" && c.comparison === "at-least",
      )
      return unmet && unmet.have !== null
        ? `${tidy(unmet.have)} of ${amount(unmet.needed, unmet.what)}`
        : null
    }
    case "course":
    case "proficiency":
    case "not-required":
    default:
      return null
  }
}

/** Introduce the choices in a count, such as "Two of these". */
export function describeCount(needed: number, of: number): string | null {
  if (of === 1) {
    return null
  }
  if (needed >= of) {
    return "All of these:"
  }
  return needed === 1 ? "One of these:" : `${needed} of these ${of}:`
}

/**
 * Whether the student has to meet a rule:
 *
 * - `needed`: they do
 * - `option`: it's one way to meet a choice that isn't met yet
 * - `spare`: something else already met the choice
 */
export type Need = "needed" | "option" | "spare"

/** Whether the rules inside a count are needed, given that the count is. */
export function needWithin(node: AuditNode, need: Need): Need {
  if (need === "spare" || node.kind !== "count") {
    return need
  }
  if (node.children.filter(isMet).length >= node.needed) {
    return "spare"
  }
  return node.needed < node.children.length ? "option" : need
}

/** The answer for a rule, in words that suit where it is. */
export function describeNode(
  node: AuditNode,
  need: Need,
): { readonly text: string; readonly tone: Tone } {
  const result = answer(node)
  if (result === "not-met") {
    return {
      needed: { text: ANSWERS[result], tone: "missing" as const },
      option: { text: "Not met", tone: "quiet" as const },
      spare: { text: "Not used", tone: "quiet" as const },
    }[need]
  }
  return {
    text: ANSWERS[result],
    tone: result === "not-checked" ? "unsure" : "good",
  }
}

const SPLIT_NAMES: Readonly<Record<string, string>> = {
  "510": "standard major",
  "510-contract": "contract major",
  "510-integrative": "integrative major",
}

/** "2021–22" */
export const schoolYear = (year: number) =>
  `${year}–${String((year + 1) % 100).padStart(2, "0")}`

/** Tell apart areas that share a name. */
export function describeOption({ name, code, year }: AreaIndexEntry): string {
  const kind = SPLIT_NAMES[code] ?? `code ${code}`
  return `${name} (${kind}, rules from ${schoolYear(year)})`
}

/** What to say about an area that can't be checked, or null if it can. */
export function describeProblem(match: AreaMatch): string | null {
  switch (match.kind) {
    case "not-yet":
      return `Our rules for this start in ${schoolYear(match.since)}, after you enrolled, so we can’t check it.`
    case "unknown":
      return "We don’t have rules for this, so we can’t check it."
    case "choose":
      return "There’s more than one set of rules with this name. Which one is yours?"
    case "match":
    case "emphasis":
    default:
      return null
  }
}

/** The name of the area being checked, and where it is in the list. */
function place(state: AuditState, code: string) {
  const areas = state.matches.flatMap((m) =>
    m.kind === "match" ? [m.area] : [],
  )
  const i = areas.findIndex((area) => area.code === code)
  const count = areas.length > 1 ? ` (${i + 1} of ${areas.length})` : ""
  return `${areas[i]?.name ?? "your plan"}${count}`
}

/**
 * How full the bar should be, from 0 to 1. A search that can't finish in time
 * would sit near zero, so that one shows the time it has used.
 */
export function searchProgress({
  estimate,
  tried,
  elapsedMs,
  limitMs,
}: Pick<Progress, "estimate" | "tried" | "elapsedMs" | "limitMs">): number {
  const willFinish = tried > 0 && (elapsedMs / tried) * estimate <= limitMs
  return Math.min(1, willFinish ? tried / estimate : elapsedMs / limitMs)
}

/** What the audit is doing. A null value means there's no telling how far. */
export function describeProgress(state: AuditState): {
  readonly text: string
  readonly value: number | null
} {
  const { phase, loading, progress } = state
  if (phase === "preparing" && loading) {
    const value = loading.loaded / loading.total
    // Python takes a moment to start once it has downloaded
    return { text: "Getting the audit ready", value: value < 1 ? value : null }
  }
  if (phase === "preparing") {
    return { text: "Getting the audit ready", value: null }
  }
  if (!progress) {
    return { text: "Checking your plan", value: null }
  }
  const verb = progress.round === 1 ? "Checking" : "Looking for a better match:"
  return {
    text: `${verb} ${place(state, progress.code)}`,
    value: searchProgress(progress),
  }
}

/** How the audit ended, once it has. */
export function describeEnd(state: AuditState): string | null {
  if (state.phase === "failed") {
    return state.failure?.reason === "download"
      ? "The audit couldn’t download. Check your connection, then try again."
      : "The audit stopped unexpectedly."
  }
  if (state.phase !== "done") {
    return null
  }
  if (state.stopped) {
    return "Stopped. These are the best matches found so far."
  }
  const cutOff = [...state.results.values()].some((r) => !r.finished)
  return cutOff ? "Finished. Some areas ran out of time." : "Finished."
}
