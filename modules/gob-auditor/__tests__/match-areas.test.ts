import type { AreaIndexEntry, AreaType } from "../area-index.ts"
import { declareAreas, matchAreas } from "../match-areas.ts"

const entry = (
  type: AreaType,
  name: string,
  code: string,
  year: number,
  rest: Partial<AreaIndexEntry> = {},
): AreaIndexEntry => ({
  type,
  name,
  code,
  year,
  degree: type === "degree" ? null : "B.A.",
  source: `${year}/${code}.yaml`,
  file: `${year}-${code}.json`,
  emphases: [],
  ...rest,
})

const index = [
  entry("degree", "B.A.", "B.A.", 2012),
  entry("degree", "B.A.", "B.A.", 2021),
  entry("major", "Philosophy", "510", 2015),
  entry("major", "Philosophy", "510-contract", 2015),
  entry("major", "Theater", "640", 2014),
  entry("major", "History", "350", 2014),
  entry("major", "History", "350", 2025, {
    emphases: [{ code: "737", name: "Public History" }],
  }),
  entry("major", "Asian Studies", "150", 2012),
  entry("concentration", "Asian Studies", "810", 2014),
  entry("concentration", "Media Studies", "865", 2015),
  entry("concentration", "Film and Media", "865", 2024),
]

const match = (
  catalog: number,
  studies: readonly (readonly [type: string, name: string])[],
  choices: Readonly<Record<string, string>> = {},
) =>
  matchAreas({
    index,
    catalog,
    choices,
    studies: studies.map(([type, name]) => ({
      type,
      name,
      revision: "latest",
    })),
  })

const fileFor = (catalog: number, type: string, name: string) => {
  const [found] = match(catalog, [[type, name]])
  return found?.kind === "match" ? found.area.file : found?.kind
}

describe("matchAreas", () => {
  it("uses the newest rules from the student's first year or before", () => {
    expect(fileFor(2012, "degree", "Bachelor of Arts")).toBe("2012-B.A..json")
    expect(fileFor(2020, "degree", "Bachelor of Arts")).toBe("2012-B.A..json")
    expect(fileFor(2021, "degree", "Bachelor of Arts")).toBe("2021-B.A..json")
    expect(fileFor(2030, "degree", "B.A.")).toBe("2021-B.A..json")
  })

  it("keeps majors and concentrations apart, ignoring capitals", () => {
    expect(fileFor(2020, "Major", "Asian Studies")).toBe("2012-150.json")
    expect(fileFor(2020, "concentration", "asian studies")).toBe(
      "2014-810.json",
    )
  })

  it("knows the app's older names", () => {
    expect(fileFor(2020, "major", "Theatre")).toBe("2014-640.json")
    expect(fileFor(2020, "major", "Philosophy (Contract)")).toBe(
      "2015-510-contract.json",
    )
  })

  it("follows an area through a change of name", () => {
    const old = "Media Studies"
    expect(fileFor(2026, "concentration", old)).toBe("2024-865.json")
    expect(fileFor(2020, "concentration", "Film and Media")).toBe(
      "2015-865.json",
    )
  })

  it("does not guess", () => {
    expect(fileFor(2020, "major", "Asian Studies (No Language)")).toBe(
      "unknown",
    )
    expect(fileFor(2020, "major", "constructor")).toBe("unknown")
    expect(fileFor(2020, "minor", "History")).toBe("unknown")
  })

  it("says when the rules start after the student did", () => {
    expect(match(2012, [["major", "Theatre"]])).toMatchObject([
      { kind: "not-yet", since: 2014 },
    ])
  })

  it("asks when a name covers more than one area", () => {
    const [found] = match(2020, [["major", "Philosophy"]])
    expect(found).toMatchObject({
      kind: "choose",
      options: [{ code: "510" }, { code: "510-contract" }],
    })
  })

  it("remembers the student's choice, unless it no longer fits", () => {
    const studies = [["major", "Philosophy"]] as const
    expect(
      match(2020, studies, { "major/philosophy": "510-contract" }),
    ).toMatchObject([{ kind: "match", area: { code: "510-contract" } }])
    expect(match(2020, studies, { "major/philosophy": "999" })).toMatchObject([
      { kind: "choose" },
    ])
  })

  it("finds emphases inside the student's own majors", () => {
    const both = [
      ["emphasis", "Public History"],
      ["major", "History"],
    ] as const
    expect(match(2026, both)).toMatchObject([
      { kind: "emphasis", emphasis: { code: "737" }, area: { code: "350" } },
      { kind: "match", area: { code: "350" } },
    ])
    expect(match(2020, both)[0]?.kind).toBe("unknown")
    expect(match(2026, [["emphasis", "Public History"]])[0]?.kind).toBe(
      "unknown",
    )
  })
})

describe("declareAreas", () => {
  it("lists matched areas and emphases by code", () => {
    const matches = match(2026, [
      ["degree", "Bachelor of Arts"],
      ["major", "History"],
      ["emphasis", "Public History"],
    ])
    expect(declareAreas(matches)).toEqual([
      { code: "B.A.", kind: "degree", name: "B.A.", degree: null },
      { code: "350", kind: "major", name: "History", degree: "B.A." },
      { code: "737", kind: "emphasis", name: "Public History", degree: "B.A." },
    ])
  })

  it("still lists a major we can't check, so the degree sees one", () => {
    const matches = match(2020, [
      ["degree", "Bachelor of Arts"],
      ["major", "Biomedical Studies"],
      ["major", "Philosophy"],
      ["Something", "Else"],
    ])
    expect(declareAreas(matches).slice(1)).toEqual([
      {
        code: "major/biomedical studies",
        kind: "major",
        name: "Biomedical Studies",
        degree: "B.A.",
      },
      {
        code: "major/philosophy",
        kind: "major",
        name: "Philosophy",
        degree: "B.A.",
      },
      {
        code: "something/else",
        kind: "concentration",
        name: "Else",
        degree: "B.A.",
      },
    ])
  })
})
