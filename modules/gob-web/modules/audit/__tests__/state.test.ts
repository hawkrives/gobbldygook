import type { AreaMatch, AuditArea } from "@gob/auditor"
import type { AuditEvent } from "../../../workers/audit.protocol.ts"
import type { Plan } from "../request.ts"
import {
  type AuditAction,
  type AuditState,
  initialState,
  isRunning,
  reduceAudit,
} from "../state.ts"

const plan: Plan = {
  request: { matriculation: 2024, studies: [], courses: [], choices: {} },
  courses: new Map(),
  missingCourses: 0,
}

const match = (code: string): AreaMatch => ({
  kind: "match",
  study: { type: "major", name: code },
  area: {
    code,
    name: code,
    type: "major",
    degree: null,
    year: 2020,
    source: "",
    file: "",
    emphases: [],
  },
})

const audit = {} as AuditArea
const result = (code: string, finished = true): AuditEvent => ({
  type: "result",
  code,
  round: 1,
  audit,
  finished,
  tried: 1,
  elapsedMs: 1,
})
const start: AuditAction = { type: "start", plan }
const areas = (...codes: readonly string[]): AuditEvent => ({
  type: "areas",
  matches: codes.map(match),
})

const run = (...actions: readonly AuditAction[]): AuditState =>
  actions.reduce(reduceAudit, initialState)

describe("reduceAudit", () => {
  it("runs from start to finish", () => {
    expect(isRunning(run(start))).toBe(true)
    const state = run(start, areas("1"), result("1"), {
      type: "done",
      stopped: false,
    })
    expect(isRunning(state)).toBe(false)
    expect(state.results.get("1")).toMatchObject({ audit, stale: false })
  })

  it("keeps old results, marked as such, until new ones arrive", () => {
    const before = run(start, areas("1", "2"), result("1"), result("2"))
    const restarted = [start, areas("1", "2"), result("1")].reduce(
      reduceAudit,
      before,
    )
    expect(restarted.results.get("1")?.stale).toBe(false)
    expect(restarted.results.get("2")?.stale).toBe(true)
  })

  it("forgets an area that was dropped", () => {
    const state = run(start, areas("1"), result("1"), start, areas("2"))
    expect([...state.results.keys()]).toEqual([])
  })

  it("replaces a result with an error, not both", () => {
    const state = run(start, areas("1"), result("1"), start, areas("1"), {
      type: "area-error",
      code: "1",
      message: "KeyError",
    })
    expect(state.results.size).toBe(0)
    expect(state.errors.get("1")).toBe("KeyError")
  })

  it("clears a failure when it starts again", () => {
    const failed = run(start, {
      type: "error",
      reason: "download",
      message: "offline",
    })
    expect(failed.phase).toBe("failed")
    expect(reduceAudit(failed, start).failure).toBeNull()
  })
})
