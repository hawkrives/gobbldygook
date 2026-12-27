import { AuditFormatError, readAudit } from "../index.ts"
import {
  area,
  assertion,
  cOrHigher,
  count,
  course,
  inCsci,
  notTaggedAs,
  forGrade,
  notPassFail,
  passFail,
  predicate,
  query,
  requirement,
  taggedAs,
} from "./build.support.ts"

type Json = Readonly<Record<string, unknown>>

/** Read one rule by itself, as the whole of an area. */
function read(rule: Json) {
  return readAudit(area(String(rule["status"]), rule)).result
}

function status(rule: Json) {
  const { status, missing } = read(rule)
  return missing.length > 0 ? `${status}: ${missing.join(", ")}` : status
}

const atLeast = (state: string, where: Json) => query(state, { where })
const atMost = (state: string, where: Json) =>
  query(state, {
    where,
    assertions: [assertion(state, { operator: "LessThanOrEqualTo" })],
  })
const exactly = (state: string, where: Json) =>
  query(state, {
    where,
    assertions: [assertion(state, { operator: "EqualTo" })],
  })

describe("statuses", () => {
  it.each([
    ["done", "done"],
    ["waived", "done"],
    ["pending-current", "in-progress"],
    ["pending-registered", "registered"],
    ["needs-more-items", "not-met"],
    ["empty", "not-met"],
    ["failed-invariant", "not-met"],
  ])("reads %s as %s", (from, to) => {
    expect(status(query(from))).toBe(to)
  })

  it("reads an overridden rule as done", () => {
    expect(status(count("waived", 1, [], { overridden: true }))).toBe("done")
    expect(status(requirement("waived", "A", null, { overridden: true }))).toBe(
      "done",
    )
  })
})

describe("rules that depend on missing data", () => {
  it("lets a met tag rule stand, but does not check an unmet one", () => {
    expect(status(atLeast("done", taggedAs))).toBe("done")
    expect(status(atLeast("pending-registered", taggedAs))).toBe("registered")
    expect(status(atLeast("empty", taggedAs))).toBe("not-checked: tags")
  })

  it("does not check a met rule that excludes tags", () => {
    expect(status(atLeast("done", notTaggedAs))).toBe("not-checked: tags")
    expect(status(atLeast("empty", notTaggedAs))).toBe("not-met")
  })

  it("does not check a met grade rule, but trusts one unmet with all As", () => {
    expect(status(atLeast("done", cOrHigher))).toBe("not-checked: grades")
    expect(status(atLeast("empty", cOrHigher))).toBe("not-met")
  })

  it.each([forGrade, notPassFail])(
    "knows S/U courses could only take away from graded ones (%#)",
    (where) => {
      expect(status(atLeast("done", where))).toBe("not-checked: grades")
      expect(status(atLeast("needs-more-items", where))).toBe("not-met")
    },
  )

  it.each([
    ["at most", atMost, "tags", taggedAs],
    ["at most", atMost, "grades", passFail],
    ["exactly", exactly, "tags", taggedAs],
    ["exactly", exactly, "grades", passFail],
  ])("never checks '%s' rules (%#)", (_, build, why, where) => {
    expect(status(build("done", where))).toBe(`not-checked: ${why}`)
    expect(status(build("failed-invariant", where))).toBe(`not-checked: ${why}`)
  })

  it("never checks a GPA rule", () => {
    const gpa = (state: string) =>
      query(state, {
        assertions: [assertion(state, { key: "average(grades)" })],
      })
    expect(status(gpa("done"))).toBe("not-checked: grades")
    expect(status(gpa("empty"))).toBe("not-checked: grades")
  })

  it("trusts limits that use nothing hidden", () => {
    expect(status(atMost("done", inCsci))).toBe("done")
    expect(status(atMost("failed-invariant", inCsci))).toBe("not-met")
  })

  it("finds tags inside other conditions, assertions and limits", () => {
    const nested = {
      type: "pred--and",
      predicates: [inCsci, { type: "pred--or", predicates: [taggedAs] }],
    }
    expect(status(atLeast("empty", nested))).toBe("not-checked: tags")
    expect(
      status(
        query("empty", {
          assertions: [assertion("empty", { where: taggedAs })],
        }),
      ),
    ).toBe("not-checked: tags")
    const limit = [
      { type: "limit", at_most: "1", at_most_what: "Courses", where: taggedAs },
    ]
    expect(status(query("done", { limit }))).toBe("not-checked: tags")
    expect(status(query("empty", { limit }))).toBe("not-met")
  })

  it("reverses direction inside 'not'", () => {
    const not = { type: "pred--not", predicate: taggedAs }
    expect(status(atLeast("done", not))).toBe("not-checked: tags")
    expect(status(atLeast("empty", not))).toBe("not-met")
  })

  it("follows the branch a condition chose", () => {
    const branch = (result: boolean) => ({
      type: "pred--if",
      condition: {
        type: "pred-expr",
        function: "has-declared-area-code",
        argument: "130",
        result,
      },
      when_true: taggedAs,
      when_false: inCsci,
      hide_branching: false,
    })
    expect(status(atLeast("empty", branch(true)))).toBe("not-checked: tags")
    expect(status(atLeast("empty", branch(false)))).toBe("not-met")
  })

  it("does not check tag-based counts, performances or recitals", () => {
    const counting = (key: string, type: string) =>
      query("empty", {
        assertions: [assertion("empty", { key, "data-type": type })],
      })
    expect(status(counting("count(math_perspectives)", "course"))).toBe(
      "not-checked: tags",
    )
    expect(status(counting("count(recitals)", "recital"))).toBe(
      "not-checked: performances",
    )
    expect(status(counting("count(performances)", "music-performance"))).toBe(
      "not-checked: performances",
    )
  })

  it("does not check a course's grade, but notices a missing course", () => {
    const needsC = { grade: "2.00" }
    expect(status(course("done", "CSCI 121", needsC))).toBe(
      "not-checked: grades",
    )
    expect(status(course("empty", "CSCI 121", needsC))).toBe("not-met")
    expect(
      status(course("done", "CSCI 121", { grade_option: "GradeOption.Grade" })),
    ).toBe("not-checked: grades")
  })

  it("leaves approvals to the department", () => {
    const audited = requirement("pending-approval", "Portfolio", null, {
      is_audited: true,
    })
    expect(status(audited)).toBe("not-checked: department")
  })

  it("does not check a proficiency unless a course meets it", () => {
    const exam = (state: string) => ({
      ...course(state, ""),
      type: "proficiency",
      proficiency: "Keyboard Level I",
      proficiency_status: "empty",
      course: course(state, "MUSIC 161"),
    })
    expect(status(exam("done"))).toBe("done")
    expect(status(exam("empty"))).toBe("not-checked: proficiency")
  })
})

describe("moving up the tree", () => {
  const done = () => course("done", "CSCI 121")
  const unmet = () => course("empty", "CSCI 251")
  const unknown = () => atLeast("empty", taggedAs)

  it("is not checked only when missing data could change the answer", () => {
    expect(
      status(count("needs-more-items", 2, [done(), unknown(), unmet()])),
    ).toBe("not-checked: tags")
    expect(status(count("empty", 2, [unmet(), unknown(), unmet()]))).toBe(
      "not-met",
    )
    expect(status(count("done", 1, [done(), unknown()]))).toBe("done")
    expect(status(count("empty", 1, [unmet(), unknown()]))).toBe(
      "not-checked: tags",
    )
  })

  it("reports the least finished course among those that count", () => {
    const registered = course("pending-registered", "CSCI 251")
    expect(status(count("pending-registered", 2, [done(), registered]))).toBe(
      "registered",
    )
  })

  it("fails when any part breaks a maximum", () => {
    const broken = atMost("failed-invariant", inCsci)
    expect(status(count("failed-invariant", 1, [done(), broken]))).toBe(
      "not-met",
    )
  })

  it("does not check a rule across items when an item was not checked", () => {
    const audit = [assertion("needs-more-items")]
    expect(
      status(count("needs-more-items", 1, [done(), unknown()], { audit })),
    ).toBe("not-checked: tags")
    expect(status(count("needs-more-items", 1, [done()], { audit }))).toBe(
      "not-met",
    )
  })

  it("does not check a rule over claimed courses when tags are missing", () => {
    const upperLevel = query("needs-more-items", { source: "claimed" })
    const both = (other: Json) =>
      read(count("needs-more-items", 2, [other, upperLevel])).children[1]
    expect(both(unknown())?.status).toBe("not-checked")
    expect(both(unmet())?.status).toBe("not-met")
  })

  it("does not check an area whose own limit uses missing data", () => {
    const limit = [
      { type: "limit", at_most: "1", at_most_what: "Courses", where: passFail },
    ]
    const result = readAudit(area("done", done(), { limit }))
    expect(result.status).toBe("not-checked")
    expect(result.missing).toEqual(["grades"])
    expect(result.result.status).toBe("done")
  })
})

describe("conditions", () => {
  const condition = (fn: string, result: boolean | null) => ({
    type: "pred-expr",
    function: fn,
    argument: "x",
    result,
  })
  const conditional = (test: Json, state: string, otherwise: Json | null) => ({
    ...course(state, ""),
    type: "conditional",
    condition: test,
    when_true: course(state, "CSCI 121"),
    when_false: otherwise,
  })

  it("shows the branch that applies", () => {
    const declared = condition("has-declared-area-code", true)
    expect(read(conditional(declared, "done", null))).toMatchObject({
      kind: "course",
      course: "CSCI 121",
      status: "done",
    })
  })

  it("says when nothing is required", () => {
    const declared = condition("has-declared-area-code", false)
    expect(read(conditional(declared, "done", null))).toMatchObject({
      kind: "not-required",
      status: "done",
    })
  })

  it("does not check when we cannot know the condition", () => {
    const passed = condition("passed-proficiency-exam", false)
    const tagged = condition("student-has-course-with-attribute", false)
    expect(status(conditional(passed, "done", null))).toBe(
      "not-checked: proficiency",
    )
    expect(status(conditional(tagged, "done", null))).toBe("not-checked: tags")
    const eitherWay = {
      type: "pred-expr--or",
      expressions: [passed, condition("has-ip-course", true)],
      result: true,
    }
    expect(status(conditional(eitherWay, "done", null))).toBe("done")
  })
})

describe("details", () => {
  it("reports what is needed, what is there, and which courses count", () => {
    const claim = {
      clbid: "1",
      crsid: "10",
      claimed_by: ["$", ".count", "[0]", "%Core", ".query"],
    }
    const node = read(
      query("needs-more-items", {
        claims: [claim],
        assertions: [assertion("needs-more-items", { resolved_clbids: ["1"] })],
      }),
    )
    expect(node).toMatchObject({
      kind: "query",
      courses: [{ clbid: "1", crsid: "10" }],
      checks: [
        {
          what: "count(courses)",
          comparison: "at-least",
          needed: 2,
          have: 1,
          clbids: ["1"],
          status: "not-met",
        },
      ],
    })
  })

  it("names the requirement that already used a course", () => {
    const by = (name: string) => ["$", ".count", "[0]", `%${name}`, ".query"]
    const core = query("done", {
      claims: [{ clbid: "1", crsid: "10", claimed_by: by("Core") }],
    })
    const electives = query("empty", {
      failures: [{ clbid: "1", crsid: "10", claimed_by: by("Electives") }],
    })
    const node = read(count("needs-more-items", 2, [core, electives]))
    expect(node.children[1]).toMatchObject({
      usedElsewhere: [{ clbid: "1", crsid: "10", usedBy: ["Core"] }],
    })
  })

  it("marks rules the auditor did not try in its best match", () => {
    const skipped = course("empty", "CSCI 251", { state: "rule" })
    const node = read(count("done", 1, [course("done", "CSCI 121"), skipped]))
    expect(node.children.map((c) => c.tried)).toEqual([true, false])
  })

  it("keeps a requirement's name and message", () => {
    const node = read(
      requirement("done", "Core", course("done", "CSCI 121"), {
        message: "<p>Take <em>one</em>.</p>",
      }),
    )
    expect(node).toMatchObject({
      kind: "requirement",
      name: "Core",
      message: [{ type: "text", content: ["Take one."] }],
    })
  })
})

describe("results it does not understand", () => {
  it.each([
    ["a rule type", { ...course("done", "X"), type: "mystery" }],
    ["a status", course("finished", "X")],
    ["a predicate key", atLeast("done", predicate("mood", "EqualTo", "x"))],
    ["a predicate type", atLeast("done", { type: "pred--xor" })],
    [
      "an operator",
      query("done", { assertions: [assertion("done", { operator: "Near" })] }),
    ],
    [
      "a count",
      query("done", { assertions: [assertion("done", { key: "sum(x)" })] }),
    ],
    [
      "a number",
      query("done", { assertions: [assertion("done", { expected: "lots" })] }),
    ],
    ["a missing field", { ...count("done", 1, []), items: undefined }],
  ])("rejects %s, saying where", (_, rule) => {
    expect(() => read(rule)).toThrow(AuditFormatError)
    expect(() => read(rule)).toThrow(/result/)
  })

  it.each([null, "", "<!doctype html>", [], {}, { type: "count" }])(
    "rejects %j",
    (value) => {
      expect(() => readAudit(value)).toThrow(AuditFormatError)
    },
  )
})
