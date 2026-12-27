import type { AreaMatch, AuditArea, StoredCourse, Study } from "@gob/auditor"

/** A plan to check. */
export type AuditRequest = {
  readonly matriculation: number
  readonly studies: readonly Study[]
  readonly courses: readonly StoredCourse[]
  /** The areas the student chose where a name covers several, by `studyKey`. */
  readonly choices: Readonly<Record<string, string>>
}

/** The quick first look at every area, or the long search that follows. */
export type Round = 1 | 2

export type AuditEvent =
  /** Bytes downloaded, before the first audit. */
  | {
      readonly type: "loading"
      readonly loaded: number
      readonly total: number
    }
  /** Which rules apply to the student. Sent before any results. */
  | { readonly type: "areas"; readonly matches: readonly AreaMatch[] }
  | {
      readonly type: "progress"
      readonly code: string
      readonly round: Round
      /** Roughly how many combinations of courses there are to try. */
      readonly estimate: number
      readonly tried: number
      readonly elapsedMs: number
      readonly limitMs: number
    }
  | {
      readonly type: "result"
      readonly code: string
      readonly round: Round
      readonly audit: AuditArea
      /** If false, there were combinations left to try. */
      readonly finished: boolean
      readonly tried: number
      readonly elapsedMs: number
    }
  /** One area couldn't be checked. The others still are. */
  | {
      readonly type: "area-error"
      readonly code: string
      readonly message: string
    }
  /** Nothing more is coming. */
  | { readonly type: "done"; readonly stopped: boolean }
  /** The audit can't go on. Running it again starts from scratch. */
  | {
      readonly type: "error"
      readonly reason: "download" | "crash"
      readonly message: string
    }

export type ToWorker =
  | {
      readonly type: "start"
      readonly id: number
      readonly request: AuditRequest
    }
  /** Finish early, keeping the best results so far. */
  | { readonly type: "stop"; readonly id: number }
  /** Nobody wants the results any more. */
  | { readonly type: "cancel"; readonly id: number }

export type FromWorker = { readonly id: number; readonly event: AuditEvent }
