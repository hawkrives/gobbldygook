import type { AuditorStudent } from "@gob/auditor"
import { loadPyodide } from "pyodide"
import setup from "./audit-engine.py?raw"

/** How an audit is going. It is over when there's a result. */
export type AuditStep = {
  readonly estimate: number
  readonly tried: number
  readonly elapsedMs: number
  /** False if it was told to finish before trying everything. */
  readonly finished: boolean
  /** The auditor's JSON, for `readAudit`. */
  readonly result: unknown
}

export type RunningAudit = {
  /** Work for about this long. */
  readonly step: (ms: number) => AuditStep
  /** Stop looking, and return the best result so far. */
  readonly finish: () => AuditStep
  readonly close: () => void
}

export type AuditEngine = {
  readonly start: (student: AuditorStudent, spec: unknown) => RunningAudit
}

/** One area's audit failed. Python is still fine. */
export class AuditFailedError extends Error {
  override name = "AuditFailedError"
}

type FileSystem = {
  mkdirTree: (path: string) => void
  writeFile: (path: string, text: string) => void
}

/** The Python class in audit-engine.py */
type PythonAudit = {
  step: (ms: number) => string
  finish: () => string
  destroy: () => void
}

/** Tell the auditor's own errors from ones that mean Python has crashed. */
function call<T>(run: () => T): T {
  try {
    return run()
  } catch (error) {
    if (error instanceof Error && error.name === "PythonError") {
      // The last line of a traceback says what went wrong
      const message = error.message.trim().split("\n").at(-1)
      throw new AuditFailedError(message, { cause: error })
    }
    throw error
  }
}

/** Start Python and load the auditor into it. */
export async function loadEngine({
  pyodideUrl,
  wheel,
  readFile,
}: Readonly<{
  pyodideUrl: string
  /** The name of the package that the auditor needs. */
  wheel: string
  readFile: (path: string) => Promise<ArrayBuffer>
}>): Promise<AuditEngine> {
  const [python, attrs, source] = await Promise.all([
    loadPyodide({ indexURL: pyodideUrl }),
    readFile(wheel),
    readFile("dp.json"),
  ])

  python.unpackArchive(attrs, "wheel")
  // Its own type comes from a package that isn't installed
  const fs = python.FS as FileSystem
  const files = JSON.parse(new TextDecoder().decode(source)) as Record<
    string,
    string
  >
  for (const [path, text] of Object.entries(files)) {
    const file = `/auditor/dp/${path}`
    fs.mkdirTree(file.slice(0, file.lastIndexOf("/")))
    fs.writeFile(file, text)
  }

  const Audit = python.runPython(setup) as (
    student: string,
    spec: string,
  ) => PythonAudit

  return {
    start(student, spec) {
      const audit = call(() =>
        Audit(JSON.stringify(student), JSON.stringify(spec)),
      )
      const read = (run: () => string) => JSON.parse(call(run)) as AuditStep
      return {
        step: (ms) => read(() => audit.step(ms)),
        finish: () => read(() => audit.finish()),
        close: () => {
          audit.destroy()
        },
      }
    },
  }
}
