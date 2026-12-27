import type { Course } from "@gob/types"

import type { AreaType } from "./area-index.ts"

/** `year` is when the school year starts, so Spring 2027 is in 2026. */
export type Term = { readonly year: number; readonly semester: number }

const ABROAD = 0
const NOT_ST_OLAF = 9

/** An area the student has declared. */
export type DeclaredArea = {
  readonly code: string
  readonly kind: AreaType | "emphasis"
  readonly name: string
  readonly degree: string | null
}

/** One course, as `load_course` in the auditor reads it. */
export type AuditorCourse = {
  readonly attributes: readonly string[]
  readonly clbid: string
  readonly course_type: string
  readonly credits: string
  readonly crsid: string
  readonly flag_gpa: boolean
  readonly flag_in_progress: boolean
  readonly flag_incomplete: boolean
  readonly flag_repeat: boolean
  readonly flag_stolaf: boolean
  readonly gereqs: readonly string[]
  readonly grade_code: string
  readonly grade_option: string
  readonly grade_points: string
  readonly institution_short: string
  readonly level: number
  readonly name: string
  readonly number: string
  readonly section: string
  readonly sub_type: string
  readonly subject: string
  readonly term: string
  readonly transcript_code: string
  readonly year: number
}

/** A student, as `Student.load` in the auditor reads it. */
export type AuditorStudent = {
  readonly catalog: number
  readonly matriculation: number
  readonly current_term: string
  readonly areas: readonly {
    readonly code: string
    readonly kind: string
    readonly name: string
    readonly degree: string
    readonly status: "declared"
  }[]
  readonly courses: readonly AuditorCourse[]
  readonly exceptions: readonly never[]
}

/** The term under way on a date, going by month. */
export function currentTerm(now: Readonly<Date>): Term {
  const month = now.getMonth() + 1
  if (month >= 9) {
    return { year: now.getFullYear(), semester: 1 }
  }
  const year = now.getFullYear() - 1
  if (month === 1) {
    return { year, semester: 2 }
  }
  if (month <= 5) {
    return { year, semester: 3 }
  }
  return { year, semester: month === 6 ? 4 : 5 }
}

function isFinished({ year, semester }: Term, now: Term): boolean {
  if (year !== now.year) {
    return year < now.year
  }
  // Transfer and AP credit is already earned when it's filed under this year.
  // We can't tell when a term abroad ends, so it lasts all year.
  if (semester === NOT_ST_OLAF) {
    return true
  }
  return semester !== ABROAD && semester < now.semester
}

/**
 * The auditor's name for each type of course. The course data calls ordinary
 * courses "Research", so that isn't listed.
 */
const SUB_TYPES: ReadonlyMap<string, string> = new Map([
  ["discussion", "discussion"],
  ["ensemble", "ensemble"],
  ["flac", "flac"],
  ["lab", "lab"],
  ["seminar", "seminar"],
  ["topic", "topic"],
])

function courseType(semester: number): string {
  switch (semester) {
    case ABROAD:
      return "OC" // off-campus
    case 2:
      return "IN" // interim
    case 4:
    case 5:
      return "SM" // summer
    case NOT_ST_OLAF:
      return "TR" // transfer
    default:
      return "SE" // semester
  }
}

/**
 * Real course data leaves out fields that don't apply, such as lab credits.
 * Courses that a student made up may leave out almost anything.
 */
type RequiredField = "clbid" | "semester" | "year"
export type StoredCourse = Pick<Course, RequiredField> &
  Partial<Omit<Course, RequiredField>>

function buildCourse(course: StoredCourse, now: Term): AuditorCourse {
  const {
    clbid,
    credits = 0,
    crsid = clbid,
    department = "",
    gereqs = [],
    level: storedLevel,
    name = "",
    number = "",
    section,
    semester,
    type = "",
    year,
  } = course
  const finished = isFinished({ year, semester }, now)
  const isStOlaf = semester !== NOT_ST_OLAF
  const level =
    storedLevel !== undefined && Number.isFinite(storedLevel)
      ? storedLevel
      : Math.floor((Number.parseInt(String(number), 10) || 0) / 100) * 100

  return {
    attributes: [],
    clbid,
    course_type: courseType(semester),
    credits: String(credits),
    crsid,
    // Gobbldygook has no grades. `missing.ts` relies on finished courses being
    // sent as an A, taken for a grade.
    flag_gpa: finished,
    flag_in_progress: !finished,
    flag_incomplete: false,
    flag_repeat: false,
    flag_stolaf: isStOlaf,
    gereqs,
    grade_code: finished ? "A" : "IP",
    grade_option: "grade",
    grade_points: finished ? "4.00" : "0.00",
    institution_short: isStOlaf ? "STOLAF" : "",
    level,
    name,
    number: String(number),
    section: section ?? "",
    sub_type: SUB_TYPES.get(type.toLowerCase()) ?? "",
    subject: department,
    term: String(semester),
    transcript_code: "",
    year,
  }
}

/** Describe a student's plan to the auditor. */
export function buildStudent({
  matriculation,
  areas,
  courses,
  now,
}: Readonly<{
  matriculation: number
  areas: readonly DeclaredArea[]
  courses: readonly StoredCourse[]
  now: Readonly<Date>
}>): AuditorStudent {
  const term = currentTerm(now)
  // The auditor crashes if a clbid appears twice.
  const unique = new Map(courses.map((c) => [c.clbid, c]))

  return {
    catalog: matriculation,
    matriculation,
    current_term: `${term.year}${term.semester}`,
    areas: areas.map(({ code, kind, name, degree }) => ({
      code,
      kind,
      name,
      degree: degree ?? "",
      status: "declared",
    })),
    courses: [...unique.values()].map((course) => buildCourse(course, term)),
    exceptions: [],
  }
}
