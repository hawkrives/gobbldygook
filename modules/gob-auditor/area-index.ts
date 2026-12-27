export type AreaType = "degree" | "major" | "concentration"

export type Emphasis = { readonly code: string; readonly name: string }

/** One area's rules, starting in one year. */
export type AreaIndexEntry = {
  readonly code: string
  readonly name: string
  readonly type: AreaType
  readonly degree: string | null
  /** The first school year these rules apply to. */
  readonly year: number
  /** The path of the rules in `stolaf-areas`. */
  readonly source: string
  /** Where the rules are saved for the app, within the areas folder. */
  readonly file: string
  readonly emphases: readonly Emphasis[]
}

/** A parsed file from `stolaf-areas`, such as `2021-22/B.A..yaml`. */
export type AreaFile = { readonly path: string; readonly spec: unknown }

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readFile({ path, spec }: AreaFile): AreaIndexEntry {
  const fail = (problem: string): never => {
    throw new Error(`${path}: ${problem}`)
  }

  const match = /^(\d{4})-\d{2}\/(.+)\.yaml$/.exec(path)
  // The auditor finds areas by file name, so that has the real code, even if
  // the file says something else.
  const [, year, code] = match ?? fail("expected a path like 2021-22/200")
  if (year === undefined || code === undefined || !isRecord(spec)) {
    return fail("expected an area")
  }

  const { name, type, degree = null, result, emphases = {} } = spec
  if (typeof name !== "string" || !isRecord(result)) {
    return fail("expected a name and a result")
  }
  if (type !== "degree" && type !== "major" && type !== "concentration") {
    return fail(`unknown type "${String(type)}"`)
  }
  if (degree !== null && typeof degree !== "string") {
    return fail("expected the degree to be text")
  }
  if (!isRecord(emphases)) {
    return fail("expected emphases by code")
  }

  return {
    code,
    name,
    type,
    degree,
    year: Number(year),
    source: path,
    // Some servers refuse a path with two dots in a row, as in "B.A..json"
    file: `${year}-${code.replace(/[^\w-]/g, "")}.json`,
    emphases: Object.entries(emphases).map(([emphasisCode, emphasis]) =>
      isRecord(emphasis) && typeof emphasis["name"] === "string"
        ? { code: emphasisCode, name: emphasis["name"] }
        : fail(`emphasis ${emphasisCode} has no name`),
    ),
  }
}

/**
 * List the areas, oldest first. Files that only say "This major has not yet
 * been specified" are left out. They are all named "Unknown".
 */
export function buildIndex(files: readonly AreaFile[]): AreaIndexEntry[] {
  const entries = files
    .map(readFile)
    .filter((entry) => entry.name !== "Unknown")
    .sort((a, b) => a.year - b.year || (a.code < b.code ? -1 : 1))

  const seen = new Set<string>()
  for (const { file } of entries) {
    if (seen.has(file)) {
      throw new Error(`Two areas would both be saved as ${file}`)
    }
    seen.add(file)
  }
  return entries
}
