import { createAuditor } from "../audit.ts"
import type {
  AuditEvent,
  AuditRequest,
  FromWorker,
  ToWorker,
} from "../audit.protocol.ts"

const request: AuditRequest = {
  matriculation: 2024,
  studies: [],
  courses: [],
  choices: {},
}

class FakeWorker extends EventTarget {
  readonly sent: ToWorker[] = []
  terminated = false

  postMessage(message: ToWorker) {
    this.sent.push(message)
  }
  terminate() {
    this.terminated = true
  }
  say(id: number, event: AuditEvent) {
    const data: FromWorker = { id, event }
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
}

const done: AuditEvent = { type: "done", stopped: false }
const loading: AuditEvent = { type: "loading", loaded: 1, total: 2 }

function setUp() {
  const workers: FakeWorker[] = []
  const auditor = createAuditor(() => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker as unknown as Worker
  })
  const start = () => {
    const events: AuditEvent[] = []
    const handle = auditor.run(request, (event) => {
      events.push(event)
    })
    return { ...handle, events }
  }
  /** The worker at an index, which must have been started. */
  const worker = (i: number) => {
    const found = workers[i]
    if (!found) {
      throw new Error(`Only ${workers.length} workers were started`)
    }
    return found
  }
  return { workers, worker, start }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("createAuditor", () => {
  it("starts the worker on first use, and keeps it", () => {
    const { workers, worker, start } = setUp()
    expect(workers).toHaveLength(0)

    const first = start()
    worker(0).say(1, done)
    start()

    expect(first.events).toEqual([done])
    expect(workers).toHaveLength(1)
    expect(worker(0).sent).toEqual([
      { type: "start", id: 1, request },
      { type: "start", id: 2, request },
    ])
  })

  it("ignores an older plan's results", () => {
    const { worker, start } = setUp()
    const first = start()
    const second = start()
    worker(0).say(1, loading)
    worker(0).say(2, loading)

    expect(first.events).toEqual([])
    expect(second.events).toEqual([loading])

    first.stop()
    first.cancel()
    expect(worker(0).sent.map((m) => m.type)).toEqual(["start", "start"])
  })

  it("passes on stop and cancel", () => {
    const { worker, start } = setUp()
    const audit = start()
    audit.stop()
    audit.stop()
    audit.cancel()
    worker(0).say(1, done)

    expect(worker(0).sent.slice(1)).toEqual([
      { type: "stop", id: 1 },
      { type: "cancel", id: 1 },
    ])
    expect(audit.events).toEqual([])
  })

  it("starts over with a new worker after an error", () => {
    const { workers, worker, start } = setUp()
    const audit = start()
    const error: AuditEvent = { type: "error", reason: "download", message: "" }
    worker(0).say(1, error)

    expect(audit.events).toEqual([error])
    expect(worker(0).terminated).toBe(true)

    start()
    expect(workers).toHaveLength(2)
  })

  it("reports a worker that crashes", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const { worker, start } = setUp()
    const audit = start()
    worker(0).dispatchEvent(new Event("error"))

    expect(audit.events).toMatchObject([{ type: "error", reason: "crash" }])
    expect(worker(0).terminated).toBe(true)
  })

  it("gives up on a worker that goes silent, but not on a slow one", () => {
    const { worker, start } = setUp()
    const audit = start()
    vi.advanceTimersByTime(40_000)
    worker(0).say(1, loading)
    vi.advanceTimersByTime(40_000)
    expect(audit.events).toEqual([loading])

    vi.advanceTimersByTime(10_000)
    expect(audit.events.at(-1)).toMatchObject({ type: "error" })
    expect(worker(0).terminated).toBe(true)
  })

  it("stops even if the worker doesn't answer", () => {
    const { worker, start } = setUp()
    const audit = start()
    audit.stop()
    vi.advanceTimersByTime(3_000)

    expect(audit.events).toEqual([{ type: "done", stopped: true }])
    expect(worker(0).terminated).toBe(true)
  })

  it("leaves an idle worker alone", () => {
    const { worker, start } = setUp()
    start()
    worker(0).say(1, done)
    vi.advanceTimersByTime(600_000)
    expect(worker(0).terminated).toBe(false)
  })
})
