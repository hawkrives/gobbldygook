import type { AuditCheck, AuditNode, AuditStatus } from "./types.ts"

/**
 * What to tell the student about a rule. `covered` is a rule that only their
 * grades could undo, which would otherwise be `not-checked`.
 */
export type Answer = AuditStatus | "covered"

/** Do any of the student's courses count toward this? */
export function hasCourses(node: AuditNode): boolean {
  if (node.kind === "course" || node.kind === "query") {
    return (
      node.courses.length > 0 ||
      (node.kind === "query" && node.checks.some((c) => c.clbids.length > 0))
    )
  }
  return node.children.some(hasCourses)
}

/** Does the measurement come out right, going by the courses we can see? */
function addsUp({ comparison, needed, have }: AuditCheck): boolean {
  if (have === null) {
    return false
  }
  switch (comparison) {
    case "at-least":
      return have >= needed
    case "more-than":
      return have > needed
    case "at-most":
      return have <= needed
    case "less-than":
      return have < needed
    case "exactly":
      return have === needed
    case "not":
      return have !== needed
    default:
      comparison satisfies never
      return false
  }
}

/** Would this be met if every grade were high enough? */
function isCovered(node: AuditNode): boolean {
  switch (node.kind) {
    case "course":
      return node.courses.length > 0
    case "query":
      // A limit on S/U courses has nothing in the plan to show for it
      return hasCourses(node) && node.checks.every(addsUp)
    case "count":
      return (
        node.children.filter(isMet).length >= node.needed &&
        node.checks.every(addsUp)
      )
    case "requirement":
    case "proficiency":
      return node.children.length > 0 && node.children.every(isMet)
    case "not-required":
      return true
    default:
      node satisfies never
      return false
  }
}

export function answer(node: AuditNode): Answer {
  const onlyGrades =
    node.status === "not-checked" &&
    node.missing.length > 0 &&
    node.missing.every((m) => m === "grades")
  return onlyGrades && isCovered(node) ? "covered" : node.status
}

/** Is this settled, as far as we can tell? */
export function isMet(node: AuditNode): boolean {
  const result = answer(node)
  return result !== "not-met" && result !== "not-checked"
}

/**
 * The parts of an area that all have to be met. "All of these" is taken apart,
 * but "two of these" stays whole, because an unmet choice may not matter.
 */
export function requiredParts(root: AuditNode): readonly AuditNode[] {
  if (
    root.kind === "count" &&
    root.needed === root.children.length &&
    root.checks.length === 0
  ) {
    return root.children.flatMap(requiredParts)
  }
  return root.kind === "not-required" ? [] : [root]
}
