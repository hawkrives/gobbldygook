import { buildIndex } from "../area-index.ts"

const cs = {
  name: "Computer Science",
  type: "major",
  code: "200",
  degree: "B.A.",
  result: { all: [{ requirement: "Core" }] },
}
const file = (path: string, spec: unknown) => ({ path, spec })

describe("buildIndex", () => {
  it("records what is needed to find an area", () => {
    const degree = { name: "B.A.", type: "degree", code: "B.A.", result: {} }
    const history = {
      ...cs,
      name: "History",
      code: 350,
      emphases: { "737": { name: "Public History" } },
    }
    expect(
      buildIndex([
        file("2021-22/B.A..yaml", degree),
        file("2015-16/200.yaml", cs),
        file("2025-26/350.yaml", history),
      ]),
    ).toEqual([
      {
        code: "200",
        name: "Computer Science",
        type: "major",
        degree: "B.A.",
        year: 2015,
        source: "2015-16/200.yaml",
        file: "2015-200.json",
        emphases: [],
      },
      {
        code: "B.A.",
        name: "B.A.",
        type: "degree",
        degree: null,
        year: 2021,
        source: "2021-22/B.A..yaml",
        file: "2021-BA.json",
        emphases: [],
      },
      {
        code: "350",
        name: "History",
        type: "major",
        degree: "B.A.",
        year: 2025,
        source: "2025-26/350.yaml",
        file: "2025-350.json",
        emphases: [{ code: "737", name: "Public History" }],
      },
    ])
  })

  it("trusts the file name over the code inside, as the auditor does", () => {
    const [entry] = buildIndex([file("2026-27/821.yaml", cs)])
    expect(entry?.code).toBe("821")
  })

  it("leaves out areas nobody has written yet", () => {
    const placeholder = { ...cs, name: "Unknown" }
    expect(buildIndex([file("1994-95/200.yaml", placeholder)])).toEqual([])
  })

  it.each([
    ["no name", "2015-16/200.yaml", { ...cs, name: undefined }],
    ["no result", "2015-16/200.yaml", { ...cs, result: undefined }],
    ["an unknown type", "2015-16/200.yaml", { ...cs, type: "minor" }],
    ["no year", "200.yaml", cs],
    ["no contents", "2015-16/200.yaml", null],
  ])("rejects a file with %s", (_, path, spec) => {
    expect(() => buildIndex([file(path, spec)])).toThrow(path)
  })

  it("rejects two areas that would share a file", () => {
    const other = { ...cs, code: "2.00" }
    expect(() =>
      buildIndex([
        file("2015-16/200.yaml", cs),
        file("2015-16/2.00.yaml", other),
      ]),
    ).toThrow("2015-200.json")
  })
})
