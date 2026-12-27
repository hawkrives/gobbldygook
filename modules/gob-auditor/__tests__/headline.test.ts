import { headline, readAudit } from "../index.ts"
import {
  area,
  assertion,
  count,
  course,
  query,
  taggedAs,
} from "./build.support.ts"

const read = (rule: Readonly<Record<string, unknown>>) =>
  readAudit(area(String(rule["status"]), rule))

describe("headline", () => {
  it("says 'not yet' only when the search finished", () => {
    const audit = read(course("empty", "CSCI 121"))
    expect(headline(audit, { finished: true })).toBe("not-yet")
    expect(headline(audit, { finished: false })).toBe("not-in-best-match")
  })

  it.each(["done", "pending-current", "pending-registered"])(
    "is on track when everything is %s, finished or not",
    (status) => {
      const audit = read(course(status, "CSCI 121"))
      expect(headline(audit, { finished: true })).toBe("on-track")
      expect(headline(audit, { finished: false })).toBe("on-track")
    },
  )

  it("admits what it could not check", () => {
    const audit = read(
      count("needs-more-items", 2, [
        course("done", "CSCI 121", {
          claims: [{ clbid: "1", crsid: "10", claimed_by: [] }],
        }),
        query("empty", { where: taggedAs }),
      ]),
    )
    expect(headline(audit, { finished: true })).toBe(
      "on-track-as-far-as-we-can-check",
    )
  })

  it("does not say 'on track' when no course counts toward anything", () => {
    const tagged = query("empty", { where: taggedAs })
    const limit = query("done", {
      assertions: [assertion("done", { operator: "LessThanOrEqualTo" })],
    })
    const audit = read(count("needs-more-items", 2, [tagged, limit]))
    expect(headline(audit, { finished: true })).toBe("cannot-check")
  })
})
