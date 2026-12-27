import type { MissingData } from "./types.ts"
import type { Raw } from "./raw.ts"

/**
 * How data we don't have could change which courses match a rule.
 *
 * This depends on what `input.ts` tells the auditor: finished courses are sent
 * as an A, taken for a grade, with no tags. So knowing the tags could only
 * *add* courses to "tagged X", and knowing the grades could only *remove*
 * courses from "C or higher".
 */
export type Effect = {
  readonly add: readonly MissingData[]
  readonly remove: readonly MissingData[]
}

export const NO_EFFECT: Effect = { add: [], remove: [] }

export function merge(effects: readonly Effect[]): Effect {
  return {
    add: effects.flatMap((e) => e.add),
    remove: effects.flatMap((e) => e.remove),
  }
}

const reverse = ({ add, remove }: Effect): Effect => ({
  add: remove,
  remove: add,
})

const adds = (what: MissingData): Effect => ({ add: [what], remove: [] })
const removes = (what: MissingData): Effect => ({ add: [], remove: [what] })
const either = (what: MissingData): Effect => ({ add: [what], remove: [what] })

/**
 * Everything the auditor can ask about a course, area or performance that we
 * can answer. A new key is an error, so that we never vouch for a rule that
 * uses something we don't send.
 */
const KNOWN_KEYS: ReadonlySet<string> = new Set([
  "ap",
  "clbid",
  "code",
  "course",
  "course_type",
  "credits",
  "crsid",
  "degree",
  "gereqs",
  "institution",
  "is_in_progress",
  "is_stolaf",
  "kind",
  "lab",
  "level",
  "name",
  "number",
  "role",
  "semester",
  "status",
  "subject",
  "term",
  "type",
  "year",
])

/**
 * We send every course as taken for a grade, so real S/U choices could only
 * remove courses from "graded", and only add them to "S/U".
 */
function choiceEffect(rule: Raw): Effect {
  const operator = rule.string("operator")
  switch (operator) {
    case "EqualTo":
      return rule.string("expected") === "grade"
        ? removes("grades")
        : adds("grades")
    case "NotEqualTo":
      return rule.string("expected") === "grade"
        ? adds("grades")
        : removes("grades")
    default:
      return either("grades")
  }
}

function comparisonEffect(rule: Raw): Effect {
  const key = rule.string("key")
  const operator = rule.string("operator")

  switch (key) {
    case "attribute":
    case "attributes":
      switch (operator) {
        case "EqualTo":
        case "In":
          return adds("tags")
        case "NotEqualTo":
        case "NotIn":
          return removes("tags")
        default:
          return either("tags")
      }
    case "grade":
      switch (operator) {
        case "GreaterThan":
        case "GreaterThanOrEqualTo":
          return removes("grades")
        case "LessThan":
        case "LessThanOrEqualTo":
          return adds("grades")
        default:
          return either("grades")
      }
    case "grade_option":
      return choiceEffect(rule)
    case "is_in_gpa":
    case "gpa":
      return either("grades")
    default:
      return KNOWN_KEYS.has(key)
        ? NO_EFFECT
        : rule.fail(`unknown predicate key "${key}"`)
  }
}

/** How missing data could change which courses a `where` clause matches. */
export function whereEffect(where: Raw | null): Effect {
  if (!where) {
    return NO_EFFECT
  }

  const type = where.string("type")
  switch (type) {
    case "predicate":
      return comparisonEffect(where)
    case "pred--and":
    case "pred--or":
      return merge(where.objects("predicates").map(whereEffect))
    case "pred--not":
      return reverse(whereEffect(where.object("predicate")))
    case "pred--if": {
      const { value, missing } = readCondition(where.object("condition"))
      if (value === null) {
        return { add: missing, remove: missing }
      }
      return whereEffect(
        value ? where.object("when_true") : where.optionalObject("when_false"),
      )
    }
    default:
      return where.fail(`unknown predicate type "${type}"`)
  }
}

/** How missing data could change what "at most N of these" lets through. */
export function limitsEffect(limits: readonly Raw[]): Effect {
  // A limit only ever turns courses away, so any doubt about what it applies
  // to is doubt about courses that already matched.
  const { add, remove } = merge(
    limits.map((limit) => whereEffect(limit.object("where"))),
  )
  return { add: [], remove: [...add, ...remove] }
}

/** Null means we can't know; `missing` says why. */
export type Condition = {
  readonly value: boolean | null
  readonly missing: readonly MissingData[]
}

export function readCondition(condition: Raw): Condition {
  const type = condition.string("type")
  switch (type) {
    case "pred-expr--and":
    case "pred-dyn-expr--and":
    case "pred-expr--or":
    case "pred-dyn-expr--or": {
      // One true settles "or"; one false settles "and".
      const settles = type.endsWith("--or")
      const parts = condition.objects("expressions").map(readCondition)
      if (parts.some((p) => p.value === settles)) {
        return { value: settles, missing: [] }
      }
      return parts.some((p) => p.value === null)
        ? { value: null, missing: parts.flatMap((p) => p.missing) }
        : { value: !settles, missing: [] }
    }
    case "pred-expr--not": {
      const { value, missing } = readCondition(condition.object("expression"))
      return { value: value === null ? null : !value, missing }
    }
    case "pred-expr":
    case "pred-dyn-expr": {
      const value = condition.optionalBoolean("result")
      const why = conditionNeeds(condition)
      return value !== true && why
        ? { value: null, missing: [why] }
        : { value, missing: [] }
    }
    default:
      return condition.fail(`unknown condition type "${type}"`)
  }
}

/** What we would need to know before trusting a "no" to this question. */
function conditionNeeds(condition: Raw): MissingData | null {
  const name = condition.string("function")
  switch (name) {
    case "has-ip-course":
    case "has-completed-course":
    case "has-course":
    case "has-declared-area-code":
    case "has-override-exception":
      return null
    case "passed-proficiency-exam":
      return "proficiency"
    case "student-has-course-with-attribute":
    case "query-has-course-with-attribute":
    case "query-has-single-course-with-attribute":
      return "tags"
    default:
      return condition.fail(`unknown condition "${name}"`)
  }
}

/** How missing data could change a measurement, apart from its `where`. */
export function measureEffect(assertion: Raw): Effect {
  const what = assertion.string("key")
  switch (what) {
    case "count(courses)":
    case "count(distinct_courses)":
    case "count(terms_from_most_common_course)":
    case "count(terms_from_most_common_course_by_name)":
    case "count(subjects)":
    case "count(terms)":
    case "count(years)":
    case "count(areas)":
    case "sum(credits)":
    case "sum(credits_from_single_subject)":
    case "average(credits)":
      return NO_EFFECT
    case "count(math_perspectives)":
    case "count(religion_traditions)":
    case "count(intlr_regions)":
      return adds("tags")
    case "average(grades)":
      return either("grades")
    case "count(performances)":
    case "count(seminars)":
    case "count(recitals)":
      return adds("performances")
    default:
      return assertion.fail(`unknown measurement "${what}"`)
  }
}
