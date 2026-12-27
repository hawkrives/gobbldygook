import type {
  AuditEvent,
  AuditRequest,
  FromWorker,
  ToWorker,
} from "./audit.protocol.ts"
import AuditWorker from "./audit.worker.ts?worker"

/** Seconds of silence before we decide that the worker is stuck. */
const STUCK_AFTER = 45
/** The same, once the student has asked it to stop. */
const STOP_WITHIN = 3

export type AuditHandle = {
  /** Finish early, keeping the best results so far. */
  readonly stop: () => void
  /** Stop without sending any more events. */
  readonly cancel: () => void
}

type Active = {
  readonly id: number
  readonly onEvent: (event: AuditEvent) => void
  readonly timer: ReturnType<typeof setInterval>
  stopping: boolean
  /** Seconds since the worker last said something. */
  quiet: number
}

/**
 * Runs audits in a worker, one at a time. Starting one replaces the last. The
 * worker is started when it's first needed, and kept, because starting Python
 * is slow.
 */
export function createAuditor(
  makeWorker: () => Worker = () => new AuditWorker(),
) {
  let worker: Worker | null = null
  let active: Active | null = null
  let lastId = 0

  const release = () => {
    if (active) {
      clearInterval(active.timer)
    }
    active = null
  }

  const endWorker = () => {
    worker?.terminate()
    worker = null
  }

  /** Give up on the worker. The next audit starts a new one. */
  const fail = (message: string) => {
    const failed = active
    release()
    endWorker()
    failed?.onEvent(
      failed.stopping
        ? { type: "done", stopped: true }
        : { type: "error", reason: "crash", message },
    )
  }

  const onMessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.id !== active?.id) {
      return
    }
    const { onEvent } = active
    active.quiet = 0
    if (data.event.type === "done") {
      release()
    } else if (data.event.type === "error") {
      release()
      endWorker()
    }
    onEvent(data.event)
  }

  const getWorker = () => {
    if (!worker) {
      const created = makeWorker()
      created.addEventListener("message", onMessage)
      created.addEventListener("error", (event) => {
        console.warn("the audit worker failed:", event)
        if (worker === created) {
          fail("The audit stopped unexpectedly")
        }
      })
      worker = created
    }
    return worker
  }

  const post = (message: ToWorker) => {
    getWorker().postMessage(message)
  }

  return {
    run(
      request: AuditRequest,
      onEvent: (event: AuditEvent) => void,
    ): AuditHandle {
      release()
      lastId += 1
      const id = lastId

      // Counting ticks, unlike comparing times, ignores a computer's sleep
      const timer = setInterval(() => {
        if (active) {
          active.quiet += 1
          if (active.quiet >= (active.stopping ? STOP_WITHIN : STUCK_AFTER)) {
            fail("The audit stopped responding")
          }
        }
      }, 1000)

      active = { id, onEvent, timer, stopping: false, quiet: 0 }
      post({ type: "start", id, request })

      return {
        stop() {
          if (active?.id === id && !active.stopping) {
            active.stopping = true
            active.quiet = 0
            post({ type: "stop", id })
          }
        },
        cancel() {
          if (active?.id === id) {
            release()
            post({ type: "cancel", id })
          }
        },
      }
    },
  }
}

export const auditor = createAuditor()
