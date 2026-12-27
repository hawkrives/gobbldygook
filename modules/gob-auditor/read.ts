import { parseMessage } from "./message.ts"
import {
  type Effect,
  limitsEffect,
  measureEffect,
  merge,
  NO_EFFECT,
  readCondition,
  whereEffect,
} from "./missing.ts"
import {
  all,
  atLeast,
  certain,
  isUnsure,
  type Level,
  type Outcome,
  passes,
  unsure,
  verdict,
} from "./outcome.ts"
import { Raw } from "./raw.ts"
import type {
  AuditArea,
  AuditCheck,
  AuditNode,
  Comparison,
  CourseRef,
  UsedCourse,
} from "./types.ts"

/** A node, and the two-way judgement behind its status. */
type Read<T> = { readonly node: T; readonly outcome: Outcome }

type Context = {
  /** Requirement names, by the clbid of each course they used. */
  readonly usedBy: ReadonlyMap<string, readonly string[]>
  /** What the rules over already claimed courses are missing. */
  readonly claimed: Effect
}

/**
 * Read the auditor's result.
 *
 * @throws {AuditFormatError} if anything in it is unfamiliar
 */
export function readAudit(json: unknown): AuditArea {
  const raw = new Raw(json, "the result")
  if (raw.string("type") !== "area") {
    raw.fail("expected an area")
  }
  const root = raw.object("result")
  const usedBy = collectClaims(root)

  let result = readRule(root, { usedBy, claimed: NO_EFFECT })
  if (hasUncheckedTags(result.node)) {
    // A tag rule that found too little also claimed too little, so the rules
    // that count claimed courses came up short as well.
    result = readRule(root, { usedBy, claimed: { add: ["tags"], remove: [] } })
  }

  const limits = limitsEffect(raw.objects("limit"))
  const outcome = raw.boolean("overridden")
    ? certain("done")
    : withDoubt(result.outcome, limits)

  return {
    name: raw.string("name"),
    kind: raw.string("kind"),
    code: raw.string("code"),
    degree: raw.optionalString("degree"),
    ...verdict(outcome),
    result: result.node,
  }
}

function readLevel(raw: Raw, key = "status"): Level {
  const status = raw.string(key)
  switch (status) {
    case "done":
    case "waived":
      return "done"
    case "pending-current":
      return "in-progress"
    case "pending-registered":
      return "registered"
    case "empty":
    case "needs-more-items":
    case "pending-approval":
      return "unmet"
    case "failed-invariant":
      return "broken"
    default:
      return raw.fail(`unknown status "${status}"`)
  }
}

/** Judge an "at least" rule, given how missing data could change its courses. */
function withDoubt(outcome: Outcome, { add, remove }: Effect): Outcome {
  return {
    worst: remove.length > 0 && passes(outcome.worst) ? "unmet" : outcome.worst,
    best: add.length > 0 && !passes(outcome.best) ? "done" : outcome.best,
    missing: [...outcome.missing, ...add, ...remove],
  }
}

function readRule(raw: Raw, context: Context): Read<AuditNode> {
  const path = raw.strings("path")
  const tried = raw.string("state") === "result"
  const type = raw.string("type")

  if (type === "conditional") {
    return readConditional(raw, context)
  }

  const level = readLevel(raw)
  const overridden = raw.boolean("overridden")
  const finish = <const T extends object>(
    outcome: Outcome,
    children: readonly AuditNode[],
    rest: Readonly<T>,
  ) => {
    const final = overridden ? certain("done") : outcome
    return {
      node: { path, tried, children, ...verdict(final), ...rest },
      outcome: final,
    }
  }

  switch (type) {
    case "requirement": {
      const child = raw.optionalObject("result")
      const result = child && readRule(child, context)
      const outcome = raw.boolean("is_audited")
        ? unsure("unmet", "done", ["department"])
        : (result?.outcome ?? certain(level))
      return finish(outcome, result ? [result.node] : [], {
        kind: "requirement",
        name: raw.string("name"),
        message: parseMessage(raw.optionalString("message") ?? ""),
      })
    }

    case "count": {
      const items = raw.objects("items").map((item) => readRule(item, context))
      // These measure the courses the items matched, so they inherit any
      // doubt about the items.
      const unsureItems = items.map((i) => i.outcome).filter(isUnsure)
      const doubt = {
        add: unsureItems.flatMap((o) => o.missing),
        remove: [],
      }
      const checks = raw
        .objects("audit")
        .map((assertion) => readCheck(assertion, doubt))
      const needed = raw.number("count")
      return finish(
        atLeast(
          needed,
          items.map((i) => i.outcome),
          checks.map((c) => c.outcome),
        ),
        items.map((i) => i.node),
        {
          kind: "count",
          needed,
          have: items.filter((i) => passes(i.outcome.worst)).length,
          checks: checks.map((c) => c.node),
        },
      )
    }

    case "course": {
      const wantsGrade =
        raw.optionalString("grade") !== null ||
        raw.optionalString("grade_option") !== null
      return finish(
        withDoubt(certain(level), {
          add: [],
          remove: wantsGrade ? ["grades"] : [],
        }),
        [],
        {
          kind: "course",
          course: raw.optionalString("course"),
          crsid: raw.optionalString("crsid"),
          ap: raw.optionalString("ap"),
          name: raw.optionalString("name"),
          institution: raw.optionalString("institution"),
          optional: raw.boolean("optional"),
          courses: raw.objects("claims").map(readCourseRef),
        },
      )
    }

    case "query": {
      const effect = merge([
        whereEffect(raw.optionalObject("where")),
        limitsEffect(raw.objects("limit")),
        raw.string("source") === "claimed" ? context.claimed : NO_EFFECT,
      ])
      const checks = raw
        .objects("assertions")
        .map((assertion) => readCheck(assertion, effect))
      return finish(all(checks.map((c) => c.outcome)), [], {
        kind: "query",
        checks: checks.map((c) => c.node),
        courses: raw.objects("claims").map(readCourseRef),
        usedElsewhere: raw
          .objects("failures")
          .map((claim) => readUsedCourse(claim, context)),
      })
    }

    case "proficiency": {
      const child = raw.optionalObject("course")
      const course = child && readRule(child, context)
      const passedExam = passes(readLevel(raw, "proficiency_status"))
      const outcome = passedExam
        ? certain("done")
        : withDoubt(course?.outcome ?? certain("unmet"), {
            add: ["proficiency"],
            remove: [],
          })
      return finish(outcome, course ? [course.node] : [], {
        kind: "proficiency",
        name: raw.string("proficiency"),
      })
    }

    default:
      return raw.fail(`unknown rule type "${type}"`)
  }
}

/** Replace "if" with the branch that applies to this student. */
function readConditional(raw: Raw, context: Context): Read<AuditNode> {
  const { value, missing } = readCondition(raw.object("condition"))
  const whenTrue = raw.object("when_true")

  if (value === null) {
    const outcome = unsure("unmet", "done", missing)
    const { node } = readRule(whenTrue, context)
    return { node: { ...node, ...verdict(outcome) }, outcome }
  }

  const branch = value ? whenTrue : raw.optionalObject("when_false")
  if (branch) {
    return readRule(branch, context)
  }

  const outcome = certain("done")
  return {
    node: {
      kind: "not-required",
      path: raw.strings("path"),
      tried: true,
      children: [],
      ...verdict(outcome),
    },
    outcome,
  }
}

function readComparison(raw: Raw): Comparison {
  const operator = raw.string("operator")
  switch (operator) {
    case "GreaterThanOrEqualTo":
      return "at-least"
    case "GreaterThan":
      return "more-than"
    case "LessThanOrEqualTo":
      return "at-most"
    case "LessThan":
      return "less-than"
    case "EqualTo":
      return "exactly"
    case "NotEqualTo":
      return "not"
    default:
      return raw.fail(`unknown comparison "${operator}"`)
  }
}

function readCheck(raw: Raw, inherited: Effect): Read<AuditCheck> {
  const type = raw.string("type")

  if (type === "assertion--if" || type === "assertion--when") {
    const { value, missing } = readCondition(raw.object("condition"))
    const whenTrue = readCheck(raw.object("when_true"), inherited)
    if (value === true) {
      return whenTrue
    }
    const otherwise =
      value === false && type === "assertion--if"
        ? raw.optionalObject("when_false")
        : null
    if (otherwise) {
      return readCheck(otherwise, inherited)
    }
    const outcome =
      value === null ? unsure("unmet", "done", missing) : certain("unmet")
    return { node: { ...whenTrue.node, ...verdict(outcome) }, outcome }
  }

  if (type !== "assertion") {
    raw.fail(`unknown check type "${type}"`)
  }

  const comparison = readComparison(raw)
  const effect = merge([
    inherited,
    whereEffect(raw.optionalObject("where")),
    measureEffect(raw),
  ])
  const outcome = judge(certain(readLevel(raw)), comparison, effect)

  return {
    node: {
      ...verdict(outcome),
      what: raw.string("key"),
      comparison,
      needed: raw.number("expected"),
      have: raw.optionalNumber("resolved"),
      clbids: raw.strings("resolved_clbids"),
    },
    outcome,
  }
}

function judge(
  outcome: Outcome,
  comparison: Comparison,
  effect: Effect,
): Outcome {
  const missing = [...effect.add, ...effect.remove]
  if (missing.length === 0) {
    return outcome
  }
  if (comparison === "at-least" || comparison === "more-than") {
    return withDoubt(outcome, effect)
  }
  const isMaximum = comparison === "at-most" || comparison === "less-than"
  return unsure(isMaximum ? "broken" : "unmet", "done", missing)
}

function readCourseRef(claim: Raw): CourseRef {
  return { clbid: claim.string("clbid"), crsid: claim.string("crsid") }
}

function readUsedCourse(claim: Raw, { usedBy }: Context): UsedCourse {
  const course = readCourseRef(claim)
  return { ...course, usedBy: [...(usedBy.get(course.clbid) ?? [])] }
}

/** The name of the innermost requirement in a path. */
function requirementName(path: readonly string[]): string | null {
  return path.findLast((part) => part.startsWith("%"))?.slice(1) ?? null
}

/** Find which requirements used each course, anywhere in the result. */
function collectClaims(root: Raw): Map<string, string[]> {
  const found = new Map<string, string[]>()

  const visit = (raw: Raw) => {
    switch (raw.string("type")) {
      case "count":
        raw.objects("items").forEach(visit)
        break
      case "requirement": {
        const result = raw.optionalObject("result")
        if (result) {
          visit(result)
        }
        break
      }
      case "conditional": {
        visit(raw.object("when_true"))
        const otherwise = raw.optionalObject("when_false")
        if (otherwise) {
          visit(otherwise)
        }
        break
      }
      case "proficiency": {
        const course = raw.optionalObject("course")
        if (course) {
          visit(course)
        }
        break
      }
      case "course":
      case "query":
        for (const claim of raw.objects("claims")) {
          const name = requirementName(claim.strings("claimed_by"))
          const clbid = claim.string("clbid")
          const names = found.get(clbid) ?? []
          if (name !== null && !names.includes(name)) {
            found.set(clbid, [...names, name])
          }
        }
        break
      default:
        // `readRule` reports unknown types.
        break
    }
  }

  visit(root)
  return found
}

function hasUncheckedTags(node: AuditNode): boolean {
  return node.missing.includes("tags") || node.children.some(hasUncheckedTags)
}
