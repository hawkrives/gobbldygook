import type { AuditCheck, AuditNode } from "@gob/auditor"
import { initialState } from "../state.ts"
import {
  describeCheck,
  describeCount,
  describeNode,
  describeOption,
  describeProgress,
  needWithin,
  schoolYear,
  searchProgress,
  tally,
} from "../wording.ts"

const check: AuditCheck = {
  status: "not-met",
  missing: [],
  what: "count(courses)",
  comparison: "at-least",
  needed: 3,
  have: 2,
  clbids: [],
}

const query: AuditNode = {
  kind: "query",
  path: [],
  status: "not-met",
  missing: [],
  tried: true,
  children: [],
  checks: [check],
  courses: [],
  usedElsewhere: [],
}

describe("describeCheck", () => {
  it.each<[string, Partial<AuditCheck>]>([
    ["At least 3 courses. You have 2.", {}],
    ["At least 1 course. You have 0.", { needed: 1, have: 0 }],
    ["At least 3 courses. We can see 2.", { missing: ["tags"] }],
    ["At least 3 courses. You have 3.", { missing: ["grades"], have: 3 }],
    ["At least 3 courses.", { have: null }],
    [
      "At most 4 credits. You have 1.25.",
      { what: "sum(credits)", comparison: "at-most", needed: 4, have: 1.25 },
    ],
    [
      "At least 3 new thing. You have 2.",
      { what: "count(new_thing)" }, // Better than hiding a rule we don't know
    ],
  ])("says %j", (text, change) => {
    expect(describeCheck({ ...check, ...change })).toBe(text)
  })

  it("never shows a GPA, because the grades aren't real", () => {
    expect(
      describeCheck({
        ...check,
        what: "average(grades)",
        needed: 2,
        have: 4,
        missing: ["grades"],
      }),
    ).toBe("A GPA of at least 2.00.")
  })
})

describe("tally", () => {
  it("looks inside a requirement with one rule", () => {
    const requirement: AuditNode = {
      ...query,
      kind: "requirement",
      name: "Electives",
      message: [],
      children: [query],
    }
    expect(tally(requirement)).toBe("2 of 3 courses")
    expect(tally({ ...requirement, children: [query, query] })).toBeNull()
  })
})

describe("describeNode", () => {
  const met: AuditNode = { ...query, status: "done" }
  const count = (needed: number, ...children: readonly AuditNode[]) =>
    ({
      kind: "count",
      path: [],
      status: "not-met",
      missing: [],
      tried: true,
      needed,
      have: 0,
      checks: [],
      children,
    }) as const

  it.each([
    ["Still needed", count(2, query, met)],
    ["Not met", count(1, query, query)],
    ["Not used", count(1, query, met)],
  ])("says %j", (text, parent) => {
    expect(describeNode(query, needWithin(parent, "needed")).text).toBe(text)
  })

  it("keeps saying so further in", () => {
    const all = count(2, query, query)
    expect(needWithin(all, "option")).toBe("option")
    expect(needWithin(all, "spare")).toBe("spare")
  })
})

describe("searchProgress", () => {
  it("shows combinations tried when the search can finish", () => {
    expect(
      searchProgress({
        estimate: 100,
        tried: 25,
        elapsedMs: 1_000,
        limitMs: 60_000,
      }),
    ).toBe(0.25)
  })

  it("shows time when it can't", () => {
    expect(
      searchProgress({
        estimate: 1e12,
        tried: 500,
        elapsedMs: 15_000,
        limitMs: 60_000,
      }),
    ).toBe(0.25)
  })
})

describe("describeProgress", () => {
  it("doesn't sit at 100% while Python starts", () => {
    const loading = { loaded: 10, total: 10 }
    expect(
      describeProgress({ ...initialState, phase: "preparing", loading }),
    ).toEqual({ text: "Getting the audit ready", value: null })
  })
})

it("writes school years, counts and options", () => {
  expect(schoolYear(2021)).toBe("2021–22")
  expect(schoolYear(1999)).toBe("1999–00")
  expect(describeCount(1, 1)).toBeNull()
  expect(describeCount(2, 2)).toBe("All of these:")
  expect(describeCount(1, 3)).toBe("One of these:")
  expect(describeCount(2, 3)).toBe("2 of these 3:")
  expect(
    describeOption({
      name: "Philosophy",
      code: "510-contract",
      year: 2015,
      type: "major",
      degree: "B.A.",
      source: "",
      file: "",
      emphases: [],
    }),
  ).toBe("Philosophy (contract major, rules from 2015–16)")
})
