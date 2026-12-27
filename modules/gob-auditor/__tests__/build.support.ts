// Small builders for the auditor's result JSON. Each returns what the auditor
// writes, with only the interesting fields to fill in.

type Json = Readonly<Record<string, unknown>>

function rule(type: string, status: string, rest: Json): Json {
  return {
    type,
    status,
    path: ["$", `.${type}`],
    state: "result",
    rank: "0",
    max_rank: "1",
    overridden: false,
    ...rest,
  }
}

export function predicate(
  key: string,
  operator: string,
  expected: unknown,
): Json {
  return { type: "predicate", key, operator, expected }
}

export const taggedAs = predicate("attributes", "EqualTo", "csci_elective")
export const notTaggedAs = predicate("attributes", "NotEqualTo", "csci_basic")
export const cOrHigher = predicate("grade", "GreaterThanOrEqualTo", "C")
export const passFail = predicate("grade_option", "EqualTo", "s/u")
export const notPassFail = predicate("grade_option", "NotEqualTo", "s/u")
export const forGrade = predicate("grade_option", "EqualTo", "grade")
export const inCsci = predicate("subject", "EqualTo", "CSCI")

export function assertion(status: string, rest: Json = {}): Json {
  return {
    type: "assertion",
    path: ["$", ".query", ".assertions", "[0]"],
    status,
    rank: "0",
    max_rank: "1",
    where: null,
    key: "count(courses)",
    operator: "GreaterThanOrEqualTo",
    expected: "2",
    "data-type": "course",
    evaluated: true,
    resolved: "1",
    resolved_items: [],
    resolved_clbids: [],
    inserted_clbids: [],
    ...rest,
  }
}

export function query(status: string, rest: Json = {}): Json {
  return rule("query", status, {
    source: "courses",
    "data-type": "course",
    limit: [],
    assertions: [assertion(status)],
    where: inCsci,
    claims: [],
    failures: [],
    inserted: [],
    include_failed: false,
    allow_claimed: false,
    output: [],
    ...rest,
  })
}

export function course(status: string, name: string, rest: Json = {}): Json {
  return rule("course", status, {
    course: name,
    clbid: null,
    crsid: null,
    ap: null,
    institution: null,
    name: null,
    grade: null,
    grade_option: null,
    optional: false,
    hidden: false,
    claims: [],
    ...rest,
  })
}

export function count(
  status: string,
  needed: number,
  items: readonly Json[],
  rest: Json = {},
): Json {
  return rule("count", status, {
    count: needed,
    at_most: false,
    items,
    audit: [],
    audit_status: "waived",
    ...rest,
  })
}

export function requirement(
  status: string,
  name: string,
  result: Json | null,
  rest: Json = {},
): Json {
  return rule("requirement", status, {
    name,
    result,
    message: null,
    is_audited: false,
    is_contract: false,
    is_disjoint: null,
    in_gpa: true,
    ...rest,
  })
}

export function area(status: string, result: Json, rest: Json = {}): Json {
  return rule("area", status, {
    path: ["$"],
    name: "Computer Science",
    kind: "major",
    code: "130",
    degree: "B.A.",
    result,
    gpa: "4.00",
    limit: [],
    ok: false,
    version: 3,
    ...rest,
  })
}
