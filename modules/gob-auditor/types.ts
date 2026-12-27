import type { Message } from "./message.ts"

/**
 * - `done`: finished courses meet it
 * - `in-progress`: this term's courses are needed to meet it
 * - `registered`: later courses in the plan are needed to meet it
 * - `not-met`: the plan falls short, whatever the missing data turns out to be
 * - `not-checked`: the answer depends on data Gobbldygook doesn't have
 */
export type AuditStatus =
  | "done"
  | "in-progress"
  | "registered"
  | "not-met"
  | "not-checked"

/** What Gobbldygook would need to know to check a rule. */
export type MissingData =
  // tags the college puts on courses, such as `csci_designated_electives`
  | "tags"
  // grades, and whether a course was taken S/U
  | "grades"
  // the department decides
  | "department"
  // proficiency exams
  | "proficiency"
  // music performances and recitals
  | "performances"

export type CourseRef = {
  readonly clbid: string
  readonly crsid: string
}

export type UsedCourse = CourseRef & {
  /** Names of the requirements that used the course instead. */
  readonly usedBy: readonly string[]
}

type NodeBase = {
  /** Where the rule is in the area. Unique among a rule's siblings. */
  readonly path: readonly string[]
  readonly status: AuditStatus
  /** Why it is `not-checked`. Empty for every other status. */
  readonly missing: readonly MissingData[]
  /**
   * False if the auditor's best match left this rule out, such as the other
   * choices in "one of these". Its status then says little.
   */
  readonly tried: boolean
  readonly children: readonly AuditNode[]
}

export type RequirementNode = NodeBase & {
  readonly kind: "requirement"
  readonly name: string
  readonly message: Message
}

/** "At least this many of these" */
export type CountNode = NodeBase & {
  readonly kind: "count"
  readonly needed: number
  /** How many children are done, in progress or registered. */
  readonly have: number
  /** Rules about all the matched courses together. */
  readonly checks: readonly AuditCheck[]
}

/** One named course, or AP or transfer credit. */
export type CourseNode = NodeBase & {
  readonly kind: "course"
  readonly course: string | null
  readonly crsid: string | null
  readonly ap: string | null
  readonly name: string | null
  readonly institution: string | null
  readonly optional: boolean
  readonly courses: readonly CourseRef[]
}

/** Any courses that match a description. */
export type QueryNode = NodeBase & {
  readonly kind: "query"
  readonly checks: readonly AuditCheck[]
  readonly courses: readonly CourseRef[]
  readonly usedElsewhere: readonly UsedCourse[]
}

/** An exam, or the course that can replace it. */
export type ProficiencyNode = NodeBase & {
  readonly kind: "proficiency"
  readonly name: string
}

/** A rule that doesn't apply to this student. */
export type NotRequiredNode = NodeBase & { readonly kind: "not-required" }

export type AuditNode =
  | RequirementNode
  | CountNode
  | CourseNode
  | QueryNode
  | ProficiencyNode
  | NotRequiredNode

/** One measurement of a set of courses, such as "at least 3 courses". */
export type AuditCheck = {
  readonly status: AuditStatus
  readonly missing: readonly MissingData[]
  /** The auditor's name for what is measured, such as `sum(credits)`. */
  readonly what: string
  readonly comparison: Comparison
  readonly needed: number
  /** Null if the auditor didn't get as far as measuring. */
  readonly have: number | null
  /** The courses that were measured. */
  readonly clbids: readonly string[]
}

export type Comparison =
  | "at-least"
  | "more-than"
  | "at-most"
  | "less-than"
  | "exactly"
  | "not"

export type AuditArea = {
  readonly name: string
  readonly kind: string
  readonly code: string
  readonly degree: string | null
  readonly status: AuditStatus
  readonly missing: readonly MissingData[]
  readonly result: AuditNode
}
