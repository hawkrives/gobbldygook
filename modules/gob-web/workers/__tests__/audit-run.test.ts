// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { AreaIndexEntry } from "@gob/auditor"
import {
  type AuditEngine,
  AuditFailedError,
  type AuditStep,
} from "../audit-engine.ts"
import { type Clock, type Control, runAudit } from "../audit-run.ts"
import type { AuditEvent } from "../audit.protocol.ts"

const RESULT: unknown = JSON.parse(
  readFileSync(
    join(
      import.meta.dirname,
      "../../../gob-auditor/__tests__/snapshots/t100-complete.T100.json",
    ),
    "utf8",
  ),
)

const area = (code: string, name: string): AreaIndexEntry => ({
  code,
  name,
  type: "major",
  degree: "B.A.",
  year: 2020,
  source: `2020-21/${code}.yaml`,
  file: `2020-${code}.json`,
  emphases: [],
})

const index = [area("1", "One"), area("2", "Two")]

/**
 * Runs an audit against a made-up engine and clock. `needs` is how long each
 * area's search takes, or what goes wrong with it.
 */
function setUp(needs: Readonly<Record<string, number | Error>>) {
  let time = 0
  const events: AuditEvent[] = []
  const control: Control = { stopped: false, cancelled: false }
  const open = new Set<string>()
  let at: { ms: number; run: () => void } | null = null

  const pass = (ms: number) => {
    time += ms
    if (at && time >= at.ms) {
      at.run()
      at = null
    }
  }

  const engine: AuditEngine = {
    start(_, spec) {
      const { code } = spec as { code: string }
      const need = needs[code] ?? 0
      let elapsedMs = 0
      open.add(code)
      const answer = (finished: boolean, result: unknown): AuditStep => ({
        estimate: 1000,
        tried: elapsedMs,
        elapsedMs,
        finished,
        result,
      })
      return {
        step(ms) {
          if (need instanceof Error) {
            throw need
          }
          const worked = Math.min(ms, need - elapsedMs)
          elapsedMs += worked
          pass(worked)
          return answer(true, elapsedMs >= need ? RESULT : null)
        },
        finish: () => answer(false, RESULT),
        close: () => {
          open.delete(code)
        },
      }
    },
  }

  const clock: Clock = {
    now: () => time,
    sleep: async (ms) => {
      pass(ms)
      return Promise.resolve()
    },
  }

  const run = async () =>
    runAudit({
      request: {
        matriculation: 2024,
        studies: [
          { type: "Major", name: "One" },
          { type: "Major", name: "Two" },
        ],
        courses: [],
        choices: {},
      },
      index,
      readSpec: async ({ code }) => Promise.resolve({ code }),
      startedAt: 0,
      engine,
      clock,
      control,
      emit: (event) => {
        events.push(event)
      },
    })

  return {
    run,
    events,
    control,
    open,
    now: () => time,
    /** Do something once the clock gets to a time. */
    after: (ms: number, action: () => void) => {
      at = { ms, run: action }
    },
    /** Each result as "round:code", with "+" if it finished. */
    results: () =>
      events.flatMap((e) =>
        e.type === "result"
          ? [`${e.round}:${e.code}${e.finished ? "+" : ""}`]
          : [],
      ),
  }
}

describe("runAudit", () => {
  it("says which areas it will check, then checks them", async () => {
    const audit = setUp({ 1: 50, 2: 50 })
    await audit.run()

    expect(audit.events.map((e) => e.type)).toEqual([
      "areas",
      "result",
      "result",
      "done",
    ])
    expect(audit.results()).toEqual(["1:1+", "1:2+"])
    // Nothing needed a second round, so it didn't wait for one
    expect(audit.now()).toBe(100)
  })

  it("looks at every area quickly before searching any for longer", async () => {
    const audit = setUp({ 1: 5_000, 2: 100 })
    await audit.run()
    expect(audit.results()).toEqual(["1:1", "1:2+", "2:1+"])
  })

  it("stops searching an area after 60 seconds", async () => {
    const audit = setUp({ 1: Number.POSITIVE_INFINITY })
    await audit.run()

    expect(audit.results()).toEqual(["1:1", "1:2+", "2:1"])
    const last = audit.events.findLast((e) => e.type === "result")
    expect(last).toMatchObject({ round: 2, finished: false, elapsedMs: 60_000 })
    expect(audit.events.at(-1)).toEqual({ type: "done", stopped: false })
  })

  it("reports progress several times a second", async () => {
    const audit = setUp({ 1: 1_500 })
    await audit.run()
    const progress = audit.events.filter((e) => e.type === "progress")
    expect(progress.length).toBeGreaterThan(10)
    expect(progress[0]).toEqual({
      type: "progress",
      code: "1",
      round: 1,
      estimate: 1000,
      tried: 200,
      elapsedMs: 200,
      limitMs: 1000,
    })
    expect(progress.at(-1)).toMatchObject({ round: 2, limitMs: 60_000 })
  })

  it("waits for the plan to settle before the second round", async () => {
    const audit = setUp({ 1: 1_500 })
    await audit.run()
    // 1s of round one, 1s of waiting, then all 1.5s again
    expect(audit.now()).toBe(3_500)
  })

  it("keeps the best result when stopped", async () => {
    const audit = setUp({ 1: 90_000, 2: 90_000 })
    audit.after(10_000, () => {
      audit.control.stopped = true
    })
    await audit.run()

    expect(audit.results()).toEqual(["1:1", "1:2", "2:1"])
    expect(audit.events.at(-1)).toEqual({ type: "done", stopped: true })
    expect(audit.now()).toBeLessThan(10_500)
  })

  it("keeps round one's result if round two hasn't got as far", async () => {
    // Round two starts at two seconds, from the beginning
    const audit = setUp({ 1: 90_000 })
    audit.after(2_500, () => {
      audit.control.stopped = true
    })
    await audit.run()

    expect(audit.results()).toEqual(["1:1", "1:2+"])
    expect(audit.events.at(-1)).toEqual({ type: "done", stopped: true })
  })

  it.each([
    ["searching", 5_000],
    ["waiting for the plan to settle", 1_300],
  ])("goes quiet when cancelled while %s", async (_, ms) => {
    const audit = setUp({ 1: 90_000 })
    let sent = 0
    audit.after(ms, () => {
      audit.control.cancelled = true
      sent = audit.events.length
    })
    await audit.run()

    expect(sent).toBeGreaterThan(0)
    // The step that was under way may still report its progress
    expect(
      audit.events.slice(sent).filter((e) => e.type !== "progress"),
    ).toEqual([])
    expect(audit.now()).toBeLessThan(ms + 500)
    expect(audit.open.size).toBe(0)
  })

  it("carries on when one area fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const audit = setUp({ 1: new AuditFailedError("KeyError: 'result'") })
    await audit.run()

    expect(audit.events).toContainEqual({
      type: "area-error",
      code: "1",
      message: "KeyError: 'result'",
    })
    expect(audit.results()).toEqual(["1:2+"])
    expect(audit.open.size).toBe(0)
  })

  it("gives up when Python crashes", async () => {
    const audit = setUp({ 1: new Error("memory access out of bounds") })
    await expect(audit.run()).rejects.toThrow("memory access out of bounds")
    expect(audit.open.size).toBe(0)
  })
})
