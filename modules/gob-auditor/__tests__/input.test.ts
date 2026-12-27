import type { Course } from "@gob/types"

import { buildStudent, currentTerm } from "../input.ts"

const now = new Date(2026, 9, 15) // October 2026: Fall 2026-27

const base: Course = {
  type: "Research",
  clbid: "0000163311",
  credits: 1,
  crsid: "0000000287",
  description: [],
  department: "CSCI",
  enrolled: 1,
  gereqs: ["AQR"],
  groupid: "1",
  instructors: [],
  level: 100,
  max: 1,
  name: "Principles Comp Sci",
  number: 121,
  pf: false,
  prerequisites: false,
  section: "A",
  status: "O",
  semester: 1,
  year: 2025,
  revisions: [],
}

const build = (...courses: readonly Partial<Course>[]) =>
  buildStudent({
    matriculation: 2025,
    areas: [],
    courses: courses.map((c, i) => ({ ...base, clbid: String(i), ...c })),
    now,
  })

const only = (course: Partial<Course>) => build(course).courses[0]

describe("currentTerm", () => {
  it.each([
    [2026, 9, 1, 2026, 1],
    [2026, 12, 31, 2026, 1],
    [2027, 1, 1, 2026, 2],
    [2027, 2, 1, 2026, 3],
    [2027, 5, 31, 2026, 3],
    [2027, 6, 1, 2026, 4],
    [2027, 7, 1, 2026, 5],
    [2027, 8, 31, 2026, 5],
  ])("%i-%i-%i is in %i, semester %i", (y, month, day, year, semester) => {
    expect(currentTerm(new Date(y, month - 1, day))).toEqual({ year, semester })
  })
})

describe("buildStudent", () => {
  it("describes the student, without their name", () => {
    expect(
      buildStudent({
        matriculation: 2025,
        areas: [
          {
            code: "200",
            kind: "major",
            name: "Computer Science",
            degree: "B.A.",
          },
          { code: "B.A.", kind: "degree", name: "B.A.", degree: null },
        ],
        courses: [],
        now,
      }),
    ).toEqual({
      catalog: 2025,
      matriculation: 2025,
      current_term: "20261",
      areas: [
        {
          code: "200",
          kind: "major",
          name: "Computer Science",
          degree: "B.A.",
          status: "declared",
        },
        {
          code: "B.A.",
          kind: "degree",
          name: "B.A.",
          degree: "",
          status: "declared",
        },
      ],
      courses: [],
      exceptions: [],
    })
  })

  it("sends a finished course as a graded A", () => {
    expect(only({})).toEqual({
      attributes: [],
      clbid: "0",
      course_type: "SE",
      credits: "1",
      crsid: "0000000287",
      flag_gpa: true,
      flag_in_progress: false,
      flag_incomplete: false,
      flag_repeat: false,
      flag_stolaf: true,
      gereqs: ["AQR"],
      grade_code: "A",
      grade_option: "grade",
      grade_points: "4.00",
      institution_short: "STOLAF",
      level: 100,
      name: "Principles Comp Sci",
      number: "121",
      section: "A",
      sub_type: "",
      subject: "CSCI",
      term: "1",
      transcript_code: "",
      year: 2025,
    })
  })

  it.each([
    ["last year", { year: 2025, semester: 5 }, false],
    ["this term", { year: 2026, semester: 1 }, true],
    ["next term", { year: 2026, semester: 3 }, true],
    ["abroad last year", { year: 2025, semester: 0 }, false],
    ["abroad this year", { year: 2026, semester: 0 }, true],
    ["transferred this year", { year: 2026, semester: 9 }, false],
    ["to be transferred", { year: 2027, semester: 9 }, true],
  ])("knows whether %s is still in progress", (_, when, inProgress) => {
    expect(only(when)).toMatchObject({
      flag_in_progress: inProgress,
      flag_gpa: !inProgress,
      grade_code: inProgress ? "IP" : "A",
    })
  })

  it.each([
    ["Research", ""], // what the course data calls every ordinary course
    ["Lab", "lab"],
    ["Topic", "topic"],
    ["Discussion", "discussion"],
    ["Seminar", "seminar"],
    ["FLAC", "flac"],
    ["Ensemble", "ensemble"],
    ["Something New", ""],
  ])("sends type %s as %j", (type, sub_type) => {
    expect(only({ type })?.sub_type).toBe(sub_type)
  })

  it.each([
    [0, "OC", true],
    [1, "SE", true],
    [2, "IN", true],
    [3, "SE", true],
    [4, "SM", true],
    [5, "SM", true],
    [9, "TR", false],
  ])("sends semester %i as %s", (semester, course_type, flag_stolaf) => {
    expect(only({ semester })).toMatchObject({ course_type, flag_stolaf })
    expect(only({ semester })?.institution_short === "STOLAF").toBe(flag_stolaf)
  })

  it("fills in what course data leaves out", () => {
    // Real courses omit these, whatever the type says
    const { credits, gereqs, section, ...rest } = base
    const student = buildStudent({
      matriculation: 2025,
      areas: [],
      courses: [
        {
          ...rest,
          level: Number.NaN,
          number: "298",
        } as Partial<Course> as Course,
      ],
      now,
    })
    expect([credits, gereqs, section]).not.toContain(undefined)
    expect(student.courses[0]).toMatchObject({
      credits: "0",
      gereqs: [],
      section: "",
      level: 200,
    })
    expect(JSON.parse(JSON.stringify(student))).toEqual(student)
  })

  it("copes with a made-up course that has almost nothing", () => {
    const student = buildStudent({
      matriculation: 2025,
      areas: [],
      courses: [{ clbid: "mine", year: 2025, semester: 9 }],
      now,
    })
    expect(student.courses[0]).toMatchObject({
      clbid: "mine",
      crsid: "mine",
      subject: "",
      number: "",
      level: 0,
      name: "",
    })
    expect(JSON.parse(JSON.stringify(student))).toEqual(student)
  })

  it("sends a course once, however many schedules it is in", () => {
    const { courses } = build({ clbid: "7" }, { clbid: "8" }, { clbid: "7" })
    expect(courses.map((c) => c.clbid)).toEqual(["7", "8"])
  })
})
