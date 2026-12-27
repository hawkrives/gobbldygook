import { answer, headline, readAudit, requiredParts } from "../index.ts"
import {
  area,
  assertion,
  cOrHigher,
  count,
  course,
  passFail,
  query,
  requirement,
  taggedAs,
} from "./build.support.ts"

type Rule = Readonly<Record<string, unknown>>
const read = (rule: Rule) => readAudit(area(String(rule["status"]), rule))
const answerTo = (rule: Rule) => answer(read(rule).result)

const claims = [{ clbid: "1", crsid: "10", claimed_by: [] }]
const graded = (have: string) =>
  query("done", {
    where: cOrHigher,
    assertions: [assertion("done", { resolved: have })],
    claims,
  })

describe("answer", () => {
  it("is covered when only grades could undo it", () => {
    expect(answerTo(graded("2"))).toBe("covered")
    expect(answerTo(requirement("done", "Core", graded("2")))).toBe("covered")
    expect(
      answerTo(count("done", 2, [graded("2"), course("done", "CSCI 121")])),
    ).toBe("covered")
  })

  it("is not covered when the numbers fall short", () => {
    expect(answerTo(graded("1"))).toBe("not-checked")
  })

  it("is not covered when there is nothing to show for it", () => {
    const limit = query("done", {
      where: passFail,
      assertions: [
        assertion("done", { operator: "LessThanOrEqualTo", resolved: "0" }),
      ],
    })
    expect(answerTo(limit)).toBe("not-checked")
  })

  it("is not covered when something else is missing too", () => {
    const tagged = query("empty", { where: taggedAs })
    expect(answerTo(count("done", 2, [graded("2"), tagged]))).toBe(
      "not-checked",
    )
  })

  it("mentions grades in the headline", () => {
    expect(headline(read(graded("2")), { finished: true })).toBe(
      "on-track-with-grades",
    )
  })
})

describe("requiredParts", () => {
  const a = course("done", "A 1")
  const b = course("empty", "B 1")

  it("takes 'all of these' apart, but not a choice", () => {
    const choice = count("needs-more-items", 1, [b, b])
    const { result } = read(
      count("needs-more-items", 2, [count("done", 1, [a]), choice]),
    )
    expect(requiredParts(result).map((part) => part.kind)).toEqual([
      "course",
      "count",
    ])
  })

  it("keeps rules about the whole group", () => {
    const { result } = read(
      count("done", 1, [a], { audit: [assertion("done")] }),
    )
    expect(requiredParts(result)).toEqual([result])
  })
})
