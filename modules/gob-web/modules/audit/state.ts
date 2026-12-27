import type { AreaMatch, AuditArea } from "@gob/auditor"
import type { AuditEvent } from "../../workers/audit.protocol.ts"
import type { Plan } from "./request.ts"

export type Progress = Extract<AuditEvent, { type: "progress" }>
export type Failure = Extract<AuditEvent, { type: "error" }>

export type AreaResult = {
  readonly audit: AuditArea
  /** False if there were combinations left to try. */
  readonly finished: boolean
  readonly elapsedMs: number
  /** The plan has changed since. */
  readonly stale: boolean
}

export type AuditState = {
  readonly phase: "idle" | "preparing" | "checking" | "done" | "failed"
  /** Bytes downloaded so far, while preparing. */
  readonly loading: { readonly loaded: number; readonly total: number } | null
  readonly progress: Progress | null
  readonly matches: readonly AreaMatch[]
  readonly results: ReadonlyMap<string, AreaResult>
  /** Areas that couldn't be checked, with the auditor's message. */
  readonly errors: ReadonlyMap<string, string>
  readonly stopped: boolean
  readonly failure: Failure | null
  readonly courses: Plan["courses"]
  readonly missingCourses: number
}

export type AuditAction =
  | AuditEvent
  | { readonly type: "start"; readonly plan: Plan }
  | { readonly type: "reset" }

export const initialState: AuditState = {
  phase: "idle",
  loading: null,
  progress: null,
  matches: [],
  results: new Map(),
  errors: new Map(),
  stopped: false,
  failure: null,
  courses: new Map(),
  missingCourses: 0,
}

export function reduceAudit(
  state: AuditState,
  action: AuditAction,
): AuditState {
  switch (action.type) {
    case "reset":
      return initialState

    case "start":
      return {
        ...state,
        phase: "preparing",
        loading: null,
        progress: null,
        stopped: false,
        failure: null,
        missingCourses: action.plan.missingCourses,
        // Older results stay up until new ones arrive, so keep their courses
        courses: new Map([...state.courses, ...action.plan.courses]),
        results: new Map(
          [...state.results].map(([code, r]) => [code, { ...r, stale: true }]),
        ),
      }

    case "loading": {
      const { loaded, total } = action
      return { ...state, loading: { loaded, total } }
    }

    case "areas": {
      const { matches } = action
      const codes = new Set(
        matches.flatMap((m) => (m.kind === "match" ? [m.area.code] : [])),
      )
      return {
        ...state,
        phase: "checking",
        loading: null,
        matches,
        errors: new Map(),
        results: new Map(
          [...state.results].filter(([code]) => codes.has(code)),
        ),
      }
    }

    case "progress":
      return { ...state, progress: action }

    case "result": {
      const { code, audit, finished, elapsedMs } = action
      return {
        ...state,
        progress: null,
        results: new Map(state.results).set(code, {
          audit,
          finished,
          elapsedMs,
          stale: false,
        }),
      }
    }

    case "area-error": {
      const results = new Map(state.results)
      results.delete(action.code)
      return {
        ...state,
        progress: null,
        results,
        errors: new Map(state.errors).set(action.code, action.message),
      }
    }

    case "done":
      return {
        ...state,
        phase: "done",
        progress: null,
        stopped: action.stopped,
      }

    case "error":
      return {
        ...state,
        phase: "failed",
        progress: null,
        loading: null,
        failure: action,
      }

    default:
      action satisfies never
      return state
  }
}

export function isRunning({ phase }: Pick<AuditState, "phase">): boolean {
  return phase === "preparing" || phase === "checking"
}
