import {
  type AreaIndexEntry,
  AuditFormatError,
  type AuditorStudent,
  buildStudent,
  declareAreas,
  matchAreas,
  readAudit,
} from "@gob/auditor"
import {
  type AuditEngine,
  AuditFailedError,
  type AuditStep,
  type RunningAudit,
} from "./audit-engine.ts"
import type { AuditEvent, AuditRequest, Round } from "./audit.protocol.ts"

/** How long to spend on each area, by round. */
const LIMITS: Readonly<Record<Round, number>> = { 1: 1_000, 2: 60_000 }

/** How long a plan must stay the same before the long searches start. */
const SETTLE_MS = 2_000

/** How long Python runs before the worker checks its messages. */
const STEP_MS = 200

export type Clock = {
  readonly now: () => number
  /** Lets the worker receive messages, so call it even for no time at all. */
  readonly sleep: (ms: number) => Promise<void>
}

/** Set from outside while an audit runs. */
export type Control = {
  /** Finish early, keeping the best results so far. */
  stopped: boolean
  /** Nobody wants the results any more. */
  cancelled: boolean
}

type Job = {
  readonly area: AreaIndexEntry
  readonly student: AuditorStudent
  readonly spec: unknown
  /** How many combinations an earlier round tried. */
  readonly tried: number
}

type Tools = Readonly<{
  engine: AuditEngine
  clock: Clock
  control: Readonly<Control>
  emit: (event: AuditEvent) => void
}>

/** Run one audit until it's done, out of time or stopped. */
async function search(
  audit: RunningAudit,
  { clock, control }: Tools,
  limitMs: number,
  onProgress: (step: AuditStep) => void,
): Promise<AuditStep | null> {
  for (;;) {
    const step = audit.step(STEP_MS)
    if (step.result !== null) {
      return step
    }
    onProgress(step)
    // oxlint-disable-next-line eslint/no-await-in-loop -- one step at a time, so that messages can arrive between them
    await clock.sleep(0)
    if (control.cancelled) {
      return null
    }
    if (control.stopped || step.elapsedMs >= limitMs) {
      return audit.finish()
    }
  }
}

/** Check one area. Returns the job for the next round, if it needs one. */
async function checkArea(
  job: Job,
  round: Round,
  tools: Tools,
): Promise<Job | null> {
  const { area, student, spec } = job
  const { code } = area
  const limitMs = LIMITS[round]
  let audit: RunningAudit | null = null
  try {
    audit = tools.engine.start(student, spec)
    const step = await search(audit, tools, limitMs, (progress) => {
      const { estimate, tried, elapsedMs } = progress
      tools.emit({
        type: "progress",
        code,
        round,
        estimate,
        tried,
        elapsedMs,
        limitMs,
      })
    })
    if (!step) {
      return null
    }
    const { finished, tried, elapsedMs, result } = step
    // Each round starts from the beginning, in the same order. One that is
    // stopped early may not have got as far as the last.
    if (!finished && tried <= job.tried) {
      return null
    }
    tools.emit({
      type: "result",
      code,
      round,
      audit: readAudit(result),
      finished,
      tried,
      elapsedMs,
    })
    return finished ? null : { ...job, tried }
  } catch (error) {
    // After a crash, no other area can be checked either
    if (
      !(error instanceof AuditFailedError || error instanceof AuditFormatError)
    ) {
      throw error
    }
    console.warn("couldn't check area %s", code, error)
    tools.emit({ type: "area-error", code, message: error.message })
    return null
  } finally {
    audit?.close()
  }
}

/**
 * Check a plan against each of its areas: first a quick look at them all, then
 * a long search of those that need it.
 */
export async function runAudit({
  request,
  index,
  readSpec,
  startedAt,
  ...tools
}: Tools &
  Readonly<{
    request: AuditRequest
    index: readonly AreaIndexEntry[]
    readSpec: (area: AreaIndexEntry) => Promise<unknown>
    /** When the student last changed the plan, by the clock. */
    startedAt: number
  }>): Promise<void> {
  const { clock, control, emit } = tools
  const { matriculation, studies, courses, choices } = request

  const matches = matchAreas({
    index,
    studies,
    choices,
    catalog: matriculation,
  })
  const student = buildStudent({
    matriculation,
    areas: declareAreas(matches),
    courses,
    now: new Date(clock.now()),
  })
  emit({ type: "areas", matches })

  const areas = new Set(
    matches.flatMap((m) => (m.kind === "match" ? [m.area] : [])),
  )
  let jobs = await Promise.all(
    [...areas].map(async (area): Promise<Job> => ({
      area,
      student,
      tried: 0,
      spec: await readSpec(area),
    })),
  )

  const isOver = () => control.stopped || control.cancelled
  const runRound = async (round: Round) => {
    const unfinished: Job[] = []
    for (const job of jobs) {
      if (isOver()) {
        return
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- there is one Python, so areas take turns
      const next = await checkArea(job, round, tools)
      if (next) {
        unfinished.push(next)
      }
    }
    jobs = unfinished
  }

  await clock.sleep(0)
  await runRound(1)

  while (jobs.length > 0 && !isOver()) {
    const remaining = startedAt + SETTLE_MS - clock.now()
    if (remaining <= 0) {
      break
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- waits in short naps, to notice a stop
    await clock.sleep(Math.min(remaining, STEP_MS))
  }

  await runRound(2)

  if (!control.cancelled) {
    emit({ type: "done", stopped: control.stopped })
  }
}
