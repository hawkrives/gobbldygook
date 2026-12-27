import { answer, hasCourses, isMet } from "./answer.ts"
import type { AuditArea, AuditNode } from "./types.ts"

export type Headline =
  | "not-yet"
  | "not-in-best-match"
  | "on-track"
  | "on-track-with-grades"
  | "on-track-as-far-as-we-can-check"
  | "cannot-check"

/**
 * The one-line answer for an area. If the auditor ran out of time, a better
 * match may exist, so "not yet" would be too strong.
 */
export function headline(
  { status, result }: Readonly<Pick<AuditArea, "status" | "result">>,
  { finished }: Readonly<{ finished: boolean }>,
): Headline {
  if (status === "not-met") {
    return finished ? "not-yet" : "not-in-best-match"
  }
  if (status !== "not-checked") {
    return "on-track"
  }
  if (answer(result) === "covered") {
    return "on-track-with-grades"
  }
  // Some areas are nothing but rules we can't check. Calling an empty plan
  // "on track" for one of those would be misleading.
  return hasProgress(result)
    ? "on-track-as-far-as-we-can-check"
    : "cannot-check"
}

/** Does any course count toward a rule that we could check? */
function hasProgress(node: AuditNode): boolean {
  return node.children.length > 0
    ? node.children.some(hasProgress)
    : isMet(node) && hasCourses(node)
}
