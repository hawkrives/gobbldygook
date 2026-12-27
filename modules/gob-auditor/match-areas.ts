import type { AreaIndexEntry, Emphasis } from "./area-index.ts"
import type { DeclaredArea } from "./input.ts"

/** An area as a student's plan stores it. */
export type Study = { readonly type: string; readonly name: string }

export type AreaMatch =
  | {
      readonly kind: "match"
      readonly study: Study
      readonly area: AreaIndexEntry
    }
  /** An emphasis is checked as part of its major. */
  | {
      readonly kind: "emphasis"
      readonly study: Study
      readonly area: AreaIndexEntry
      readonly emphasis: Emphasis
    }
  /** The name covers more than one area, so the student has to say. */
  | {
      readonly kind: "choose"
      readonly study: Study
      readonly options: readonly AreaIndexEntry[]
    }
  /** The oldest rules we have start after the student did. */
  | {
      readonly kind: "not-yet"
      readonly study: Study
      readonly since: number
    }
  | { readonly kind: "unknown"; readonly study: Study }

/** Identifies a study, for remembering which area a student chose. */
export function studyKey({ type, name }: Study): string {
  return `${type}/${name}`.toLowerCase()
}

/** Codes for the names in Gobbldygook's own area files that have changed. */
const ALIASES: ReadonlyMap<string, string> = new Map([
  ["degree/bachelor of arts", "B.A."],
  ["degree/bachelor of music", "B.M."],
  ["major/theatre", "640"],
  ["major/philosophy (contract)", "510-contract"],
  ["concentration/linguistics", "855"],
])

function findCodes(study: Study, index: readonly AreaIndexEntry[]): string[] {
  const key = studyKey(study)
  const alias = ALIASES.get(key)
  if (alias !== undefined) {
    return [alias]
  }
  const named = index.filter((area) => studyKey(area) === key)
  return [...new Set(named.map((area) => area.code))]
}

function matchArea(
  study: Study,
  index: readonly AreaIndexEntry[],
  catalog: number,
  choice: string | undefined,
): AreaMatch {
  const versions = findCodes(study, index).map((code) =>
    index.filter((area) => area.code === code),
  )

  const options = versions.flatMap((areas) => {
    const inTime = areas.filter((area) => area.year <= catalog)
    return inTime.length > 0
      ? [inTime.reduce((a, b) => (b.year > a.year ? b : a))]
      : []
  })

  const chosen = options.find((area) => area.code === choice)
  const area = chosen ?? (options.length === 1 ? options[0] : undefined)
  if (area) {
    return { kind: "match", study, area }
  }
  if (options.length > 1) {
    return { kind: "choose", study, options }
  }

  const years = versions.flat().map((v) => v.year)
  return years.length > 0
    ? { kind: "not-yet", study, since: Math.min(...years) }
    : { kind: "unknown", study }
}

/**
 * Find the rules for each of a student's areas. As in the auditor, those are
 * the newest at or before their first year.
 */
export function matchAreas({
  index,
  studies,
  catalog,
  choices,
}: Readonly<{
  index: readonly AreaIndexEntry[]
  studies: readonly Study[]
  catalog: number
  /** Codes the student chose, by `studyKey`. */
  choices: Readonly<Record<string, string>>
}>): AreaMatch[] {
  const isEmphasis = (study: Study) => study.type.toLowerCase() === "emphasis"
  const matches = new Map(
    studies
      .filter((study) => !isEmphasis(study))
      .map((study) => [
        study,
        matchArea(study, index, catalog, choices[studyKey(study)]),
      ]),
  )

  return studies.map((study): AreaMatch => {
    const found = matches.get(study)
    if (found) {
      return found
    }
    const name = study.name.toLowerCase()
    for (const match of matches.values()) {
      if (match.kind === "match") {
        const { area } = match
        const emphasis = area.emphases.find(
          (e) => e.name.toLowerCase() === name,
        )
        if (emphasis) {
          return { kind: "emphasis", study, area, emphasis }
        }
      }
    }
    return { kind: "unknown", study }
  })
}

/**
 * List the areas a student has declared, for the auditor. Areas we have no
 * rules for are listed too, because degrees require a declared major.
 */
export function declareAreas(matches: readonly AreaMatch[]): DeclaredArea[] {
  const degrees = matches.flatMap((m) =>
    m.kind === "match" && m.area.type === "degree" ? [m.area.code] : [],
  )

  return matches.map((match): DeclaredArea => {
    switch (match.kind) {
      case "match": {
        const { code, type, name, degree } = match.area
        return { code, kind: type, name, degree }
      }
      case "emphasis": {
        const { code, name } = match.emphasis
        return { code, kind: "emphasis", name, degree: match.area.degree }
      }
      case "choose":
      case "not-yet":
      case "unknown":
      default: {
        const { type, name } = match.study
        const kind = type.toLowerCase()
        return {
          // No area has a code like this, so no rules can mistake it for one
          code: studyKey(match.study),
          kind:
            kind === "degree" || kind === "major" || kind === "emphasis"
              ? kind
              : "concentration",
          name,
          degree:
            (match.kind === "choose" ? match.options[0]?.degree : null) ??
            degrees[0] ??
            null,
        }
      }
    }
  })
}
