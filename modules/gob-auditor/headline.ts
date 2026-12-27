import type { AuditArea, AuditNode } from "./types.ts"

export type Headline =
  | "not-yet"
  | "not-in-best-match"
  | "on-track"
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
  // Some areas are nothing but rules we can't check. Calling an empty plan
  // "on track" for one of those would be misleading.
  return hasProgress(result)
    ? "on-track-as-far-as-we-can-check"
    : "cannot-check"
}

/** Does any course count toward a rule that we could check? */
function hasProgress(node: AuditNode): boolean {
  if (node.kind === "course" || node.kind === "query") {
    const isMet = node.status !== "not-met" && node.status !== "not-checked"
    const counted =
      node.courses.length > 0 ||
      (node.kind === "query" && node.checks.some((c) => c.clbids.length > 0))
    return isMet && counted
  }
  return node.children.some(hasProgress)
}
