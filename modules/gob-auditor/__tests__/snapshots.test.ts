import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { type AuditNode, readAudit } from "../index.ts"

const folder = join(import.meta.dirname, "snapshots")
const files = readdirSync(folder).filter((name) => name.endsWith(".json"))

const EXPECTED: Readonly<Record<string, string>> = {
  done: "done",
  waived: "done",
  "pending-current": "in-progress",
  "pending-registered": "registered",
}

function hasMissingData(node: AuditNode): boolean {
  return node.status === "not-checked" || node.children.some(hasMissingData)
}

describe("the auditor's saved results", () => {
  it("has all of them", () => {
    expect(files).toHaveLength(25)
  })

  it.each(files)("agrees with %s", (name) => {
    const json = JSON.parse(readFileSync(join(folder, name), "utf8")) as {
      name: string
      status: string
    }
    const audit = readAudit(json)
    expect(audit.name).toBe(json.name)

    // With nothing missing, our counting must match the auditor's.
    if (audit.status !== "not-checked" && !hasMissingData(audit.result)) {
      expect(audit.status).toBe(EXPECTED[json.status] ?? "not-met")
    }
  })
})
