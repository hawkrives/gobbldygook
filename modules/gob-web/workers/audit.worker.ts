import type { AreaIndexEntry } from "@gob/auditor"
import { loadEngine } from "./audit-engine.ts"
import { DownloadError, watchDownloads } from "./audit-files.ts"
import { type Clock, type Control, runAudit } from "./audit-run.ts"
import type { AuditEvent, FromWorker, ToWorker } from "./audit.protocol.ts"
import { IS_WORKER, WorkerStandIn } from "./lib.ts"

/** What scripts/fetch-auditor.ts writes. */
type Index = {
  readonly wheel: string
  readonly downloadSize: number
  readonly areas: readonly AreaIndexEntry[]
}

const clock: Clock = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    }),
}

let current: (Control & { id: number }) | null = null
let loaded = 0

function send(id: number, event: AuditEvent) {
  self.postMessage({ id, event } satisfies FromWorker)
}

// Pyodide downloads its own files with the global fetch, so replace that to
// see them too. Nothing else runs in this worker.
let reportDownload = () => {}
let failDownload = (_: Readonly<DownloadError>) => {}

function watchFetch() {
  const watched = watchDownloads(self.fetch.bind(self), (count) => {
    loaded += count
    reportDownload()
  })
  self.fetch = async (input, init) => {
    try {
      return await watched(input, init)
    } catch (error) {
      if (error instanceof DownloadError) {
        failDownload(error)
      }
      throw error
    }
  }
}

const urlFor = (path: string) =>
  new URL(`${APP_BASE}auditor/${path}`, self.location.origin).href

async function readJson(path: string): Promise<unknown> {
  const response = await fetch(urlFor(path))
  try {
    return await response.json()
  } catch (error) {
    throw new DownloadError(`${path} isn't JSON`, { cause: error })
  }
}

async function load() {
  const index = (await readJson("index.json")) as Index
  loaded = 0

  let reportedAt = 0
  reportDownload = () => {
    if (current && clock.now() - reportedAt > 100) {
      reportedAt = clock.now()
      const total = index.downloadSize
      send(current.id, {
        type: "loading",
        loaded: Math.min(loaded, total),
        total,
      })
    }
  }

  try {
    const engine = await Promise.race([
      loadEngine({
        pyodideUrl: urlFor("pyodide/"),
        wheel: index.wheel,
        readFile: async (path) => (await fetch(urlFor(path))).arrayBuffer(),
      }),
      // Pyodide waits forever if some of its files are missing
      new Promise<never>((_, reject) => {
        failDownload = reject
      }),
    ])
    return { index, engine }
  } finally {
    reportDownload = () => {}
    failDownload = () => {}
  }
}

let ready: ReturnType<typeof load> | null = null

async function start({ id, request }: Extract<ToWorker, { type: "start" }>) {
  const control = { id, stopped: false, cancelled: false }
  if (current) {
    current.cancelled = true
  }
  current = control

  const startedAt = clock.now()
  try {
    ready ??= load()
    const { index, engine } = await ready
    await runAudit({
      request,
      index: index.areas,
      readSpec: (area) => readJson(`areas/${area.file}`),
      startedAt,
      engine,
      clock,
      control,
      emit: (event) => {
        if (!control.cancelled) {
          send(id, event)
        }
      },
    })
  } catch (error) {
    console.error("the audit failed", error)
    if (!control.cancelled) {
      send(id, {
        type: "error",
        reason: error instanceof DownloadError ? "download" : "crash",
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
}

function main({ data }: MessageEvent<ToWorker>) {
  switch (data.type) {
    case "start": {
      void start(data)
      break
    }
    case "stop": {
      if (current?.id === data.id) {
        current.stopped = true
      }
      break
    }
    case "cancel": {
      if (current?.id === data.id) {
        current.cancelled = true
      }
      break
    }
    default: {
      data satisfies never
    }
  }
}

if (IS_WORKER) {
  watchFetch()
  self.addEventListener("message", main)
}

export default WorkerStandIn
