// @vitest-environment node
//
// Runs the real auditor, with the real rules, in Python. `mise run test`
// downloads them first.

import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type {
  AreaIndexEntry,
  AuditNode,
  StoredCourse,
  Study,
} from "@gob/auditor"
import {
  type AuditEngine,
  AuditFailedError,
  loadEngine,
} from "../audit-engine.ts"
import { type Control, runAudit } from "../audit-run.ts"
import type { AuditEvent } from "../audit.protocol.ts"

const folder = join(import.meta.dirname, "../../static/auditor")

const read = async (path: string) => {
  try {
    return await readFile(join(folder, path))
  } catch (error) {
    throw new Error("Run `mise run fetch-auditor` first", { cause: error })
  }
}
const readJson = async (path: string): Promise<unknown> =>
  JSON.parse((await read(path)).toString())

let engine: AuditEngine
let index: readonly AreaIndexEntry[]

beforeAll(async () => {
  const file = (await readJson("index.json")) as {
    wheel: string
    areas: AreaIndexEntry[]
  }
  index = file.areas
  engine = await loadEngine({
    pyodideUrl: fileURLToPath(new URL(".", import.meta.resolve("pyodide"))),
    wheel: file.wheel,
    readFile: async (path) => new Uint8Array(await read(path)).buffer,
  })
}, 60_000)

let nextId = 1000

/** A finished course with these general education credits. */
const makeCourse = (
  name: string,
  gereqs: readonly string[],
  year: number,
): StoredCourse => {
  const [department = "", number = "0"] = name.split(" ")
  nextId += 1
  return {
    type: "Research",
    clbid: String(nextId),
    crsid: `c${nextId}`,
    credits: 1,
    department,
    description: [],
    enrolled: 1,
    gereqs,
    groupid: "",
    instructors: [],
    level: Math.floor(Number(number) / 100) * 100,
    max: 1,
    name,
    number: Number(number),
    pf: false,
    prerequisites: false,
    section: "A",
    status: "O",
    semester: 1,
    year,
    revisions: [],
  }
}

async function check(
  matriculation: number,
  studies: readonly Study[],
  courses: readonly StoredCourse[],
  control: Readonly<Control> = { stopped: false, cancelled: false },
  onEvent: (event: AuditEvent) => void = () => {},
) {
  const events: AuditEvent[] = []
  await runAudit({
    request: { matriculation, studies, courses, choices: {} },
    index,
    engine,
    readSpec: async ({ file }) => readJson(`areas/${file}`),
    startedAt: 0,
    clock: {
      now: () => Date.now(),
      sleep: async () => Promise.resolve(),
    },
    control,
    emit: (event) => {
      events.push(event)
      onEvent(event)
    },
  })
  return events
}

/** The names of the requirements that a course counts toward. */
function countsFor(node: AuditNode, { clbid }: StoredCourse): string[] {
  const inside = node.children.flatMap((child) =>
    countsFor(child, { clbid } as StoredCourse),
  )
  const isUsed =
    inside.length > 0 ||
    ((node.kind === "query" || node.kind === "course") &&
      node.courses.some((c) => c.clbid === clbid))
  if (!isUsed) {
    return []
  }
  if (node.kind === "requirement") {
    return [node.name]
  }
  return inside.length > 0 ? inside : [""]
}

const DEGREE: Study = { type: "Degree", name: "Bachelor of Arts" }

/** What the degree says about gen-eds, leaving out the totals. */
async function genEds(
  matriculation: number,
  courses: readonly StoredCourse[],
  course: StoredCourse,
) {
  const events = await check(matriculation, [DEGREE], courses)
  const result = events.findLast((e) => e.type === "result")
  if (!result) {
    throw new Error(`No result: ${JSON.stringify(events)}`)
  }
  return countsFor(result.audit.result, course).filter(
    (name) => !/credit|grade point/i.test(name),
  )
}

describe("the real auditor", () => {
  it("counts a course for all six of its gen-eds under the 2012 rules", async () => {
    const asian220 = makeCourse(
      "ASIAN 220",
      ["ALS-A", "ALS-L", "HBS", "MCG", "ORC", "WRI"],
      2012,
    )
    expect(await genEds(2012, [asian220], asian220)).toEqual([
      "Writing in Context",
      "Oral Communication",
      "Multicultural Studies",
      "Artistic Studies",
      "Literary Studies",
      "Studies in Human Behavior and Society",
    ])
  })

  it("follows the 2021 rules on which gen-eds can share a course", async () => {
    const four = makeCourse("DANCE 150", ["CRE", "GHS", "WAC", "PAR"], 2021)
    const shared = [
      "Global Histories and Societies",
      "Power and Race",
      "Writing Across the Curriculum",
    ]
    expect((await genEds(2021, [four], four)).sort()).toEqual(shared)

    // Another course for GHS frees this one for CRE
    const other = makeCourse("HIST 120", ["GHS"], 2021)
    expect((await genEds(2021, [four, other], four)).sort()).toEqual([
      "Creativity",
      ...shared.slice(1),
    ])
  })

  it("stops when told to, with the best result so far", async () => {
    // Enough choices that trying them all would take years
    const codes = ["CRE", "GHS", "WAC", "PAR", "NTS", "SCS", "QCR", "ERC"]
    const courses = codes.flatMap((code, i) =>
      codes.map((other, j) =>
        makeCourse(`DEPT ${100 + i * 10 + j}`, [code, other], 2021),
      ),
    )
    const control = { stopped: false, cancelled: false }
    const events = await check(2021, [DEGREE], courses, control, (event) => {
      control.stopped = event.type === "progress" && event.elapsedMs > 300
    })

    const progress = events.find((e) => e.type === "progress")
    expect(progress?.estimate).toBeGreaterThan(1e6)
    const result = events.find((e) => e.type === "result")
    expect(result).toMatchObject({ code: "B.A.", finished: false })
    expect(result?.tried).toBeGreaterThan(1)
    expect(result?.elapsedMs).toBeLessThan(5_000)
  })

  it("lets the degree see a major we have no rules for", async () => {
    const major: Study = { type: "Major", name: "Something New" }
    const declared = async (studies: readonly Study[]) => {
      const events = await check(2021, studies, [])
      const result = events.find((e) => e.type === "result")
      return result?.audit.result.children.find(
        (c) => c.kind === "requirement" && c.name === "Declared Major",
      )?.status
    }
    expect(await declared([DEGREE])).toBe("not-met")
    expect(await declared([DEGREE, major])).toBe("done")
  })

  it("survives an error in the auditor", async () => {
    const student = {
      catalog: 2021,
      matriculation: 2021,
      current_term: "20211",
      areas: [],
      courses: [],
      exceptions: [],
    }
    const spec = { code: "1", name: "Broken", type: "major", result: {} }
    const attempt = () => {
      const audit = engine.start(student, spec)
      try {
        audit.finish()
      } finally {
        audit.close()
      }
    }
    expect(attempt).toThrow(AuditFailedError)
    expect(await check(2021, [DEGREE], [])).toContainEqual({
      type: "done",
      stopped: false,
    })
  })
})
