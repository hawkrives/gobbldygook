import type { Course } from "@gob/types"
import { List } from "immutable"
import { sortAndGroup } from "../lib.ts"

const course = (
  name: string,
  department: string,
  number: number,
  section: string,
): Course => ({
  clbid: `${name}-${section}`,
  credits: 1,
  crsid: name,
  department,
  description: [],
  enrolled: 0,
  gereqs: [],
  groupid: "",
  instructors: [],
  level: Math.floor(number / 100) * 100,
  max: 0,
  name,
  number,
  pf: false,
  prerequisites: false,
  revisions: [],
  section,
  semester: 1,
  status: "Open",
  type: "Research",
  year: 2017,
})

const zoology = course("Zoology", "BIO", 300, "A")
const algebra = course("Algebra", "MATH", 100, "B")
const botany = course("Botany", "BIO", 200, "A")
const courses = List([zoology, algebra, botany])

const run = (
  results: List<Course>,
  args: Readonly<Partial<Parameters<typeof sortAndGroup>[1]>> = {},
) =>
  sortAndGroup(results, {
    sorting: "title",
    grouping: "none",
    filtering: "",
    limiting: "",
    ...args,
  })

describe("sortAndGroup", () => {
  it("supports not grouping the results", () => {
    let { results, keys } = run(courses)
    expect(results.toArray()).toEqual([algebra, botany, zoology])
    expect(keys).toEqual([])
  })

  it("includes a header for each group", () => {
    let { results, keys } = run(courses, { grouping: "department" })
    expect(results.toArray()).toEqual(["BIO", botany, zoology, "MATH", algebra])
    expect(keys).toEqual(["BIO", "MATH"])
  })

  it("sorts by the most-significant key first", () => {
    let { results } = run(courses, { sorting: "department" })
    expect(results.toArray()).toEqual([botany, zoology, algebra])
  })

  it("breaks ties with the less-significant keys", () => {
    let sectionA = course("Algebra", "MATH", 100, "A")
    let { results } = run(List([algebra, sectionA]))
    expect(results.toArray()).toEqual([sectionA, algebra])
  })

  it("sorts course numbers numerically", () => {
    let high = course("High", "BIO", 1000, "A")
    let low = course("Low", "BIO", 200, "A")
    let { results } = run(List([high, low]), { sorting: "department" })
    expect(results.toArray()).toEqual([low, high])
  })
})
