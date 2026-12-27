import { Schedule } from "@gob/object-student"
import type { Student } from "@gob/object-student"
import { expandYear, semesterName } from "@gob/school-st-olaf-college"

export type Term = Readonly<{ year: number; semester: number }>

/** Reads a term like 20241 into its year and semester. */
export function parseTerm(term: string | null): Term | null {
  if (term == null || !/^\d{5}$/.test(term)) {
    return null
  }
  return { year: Number(term.slice(0, 4)), semester: Number(term.slice(4)) }
}

export function formatTerm({ year, semester }: Term): string {
  return `${year}${semester}`
}

/** Names a term for buttons and headings, like "Fall 2024–25". */
export function termLabel({ year, semester }: Term): string {
  return `${semesterName(semester)} ${expandYear(year, true, "–")}`
}

/** The schedule the plan shows for a term, if the plan has that term. */
export function findActiveSchedule(
  student: Student,
  { year, semester }: Term,
): Schedule | undefined {
  return student.schedules.find(
    (s) => s.active && s.isSpecificTerm(year, semester),
  )
}

/** Adds a course to a term, creating the semester if the plan lacks it. */
export function addCourseToTerm(
  student: Student,
  term: Term,
  clbid: string,
): Student {
  let schedule = findActiveSchedule(student, term)
  if (!schedule) {
    schedule = new Schedule({ ...term, index: 1, active: true })
    student = student.addSchedule(schedule)
  }
  return student.addCourseToSchedule(schedule.id, clbid)
}
