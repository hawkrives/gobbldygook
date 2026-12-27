import type { Student } from "@gob/object-student"
import * as React from "react"
import { getCourse } from "../../helpers/get-courses.ts"
import { type AuditHandle, auditor } from "../../workers/audit.ts"
import { readPlan } from "./request.ts"
import { type AuditState, initialState, reduceAudit } from "./state.ts"
import {
  type Choices,
  loadChoices,
  loadEnabled,
  saveChoices,
  saveEnabled,
} from "./storage.ts"

export type Audit = {
  readonly state: AuditState
  /** Whether the student is trying the new audit. */
  readonly enabled: boolean
  readonly setEnabled: (enabled: boolean) => void
  readonly choices: Choices
  /** Say which area a name stands for. */
  readonly choose: (studyKey: string, code: string) => void
  /** Finish early, keeping the best results so far. */
  readonly stop: () => void
  readonly retry: () => void
}

const AuditContext = React.createContext<Audit | null>(null)

export function useAudit(): Audit {
  const audit = React.useContext(AuditContext)
  if (!audit) {
    throw new Error("useAudit needs an AuditProvider above it")
  }
  return audit
}

type Props = Readonly<{ student: Student; children: React.ReactNode }>

/**
 * Audits a student's plan whenever it changes, once they've chosen to try the
 * new audit. It lives above the student's pages, so an audit carries on while
 * they look at another page. It stops when they leave.
 */
export function AuditProvider({ student, children }: Props) {
  const [state, dispatch] = React.useReducer(reduceAudit, initialState)
  const [enabled, setEnabledState] = React.useState(loadEnabled)
  const [choices, setChoices] = React.useState(() => loadChoices(student.id))
  const [attempt, setAttempt] = React.useState(0)

  const handle = React.useRef<AuditHandle | null>(null)
  /** What the last audit checked, to tell which edits matter. */
  const checked = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (!enabled) {
      return undefined
    }

    let isCurrent = true
    readPlan(student, choices, getCourse)
      .then((plan) => {
        const key = JSON.stringify([attempt, plan.request, plan.missingCourses])
        if (!isCurrent || key === checked.current) {
          return
        }
        checked.current = key
        dispatch({ type: "start", plan })
        handle.current = auditor.run(plan.request, dispatch)
      })
      .catch((error: unknown) => {
        console.error("couldn't start the audit", error)
        if (isCurrent) {
          checked.current = null
          dispatch({ type: "error", reason: "crash", message: String(error) })
        }
      })
    return () => {
      isCurrent = false
    }
  }, [student, enabled, choices, attempt])

  const cancel = React.useCallback(() => {
    handle.current?.cancel()
    handle.current = null
    checked.current = null
  }, [])

  React.useEffect(() => cancel, [cancel])

  const audit = React.useMemo(
    (): Audit => ({
      state,
      enabled,
      setEnabled(value) {
        saveEnabled(value)
        setEnabledState(value)
        if (!value) {
          cancel()
          dispatch({ type: "reset" })
        }
      },
      choices,
      choose(key, code) {
        const changed = { ...choices, [key]: code }
        saveChoices(student.id, changed)
        setChoices(changed)
      },
      stop: () => handle.current?.stop(),
      retry: () => {
        setAttempt((n) => n + 1)
      },
    }),
    [state, enabled, choices, student.id, cancel],
  )

  return <AuditContext.Provider value={audit}>{children}</AuditContext.Provider>
}
