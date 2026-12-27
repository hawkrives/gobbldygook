import type { CourseLookupFunc, Student } from "@gob/object-student"
import type { Course } from "@gob/types"
import type { AuditRequest } from "../../workers/audit.protocol.ts"
import type { Choices } from "./storage.ts"

export type Plan = {
  readonly request: AuditRequest
  /** The plan's courses, by clbid. */
  readonly courses: ReadonlyMap<string, Course>
  /** How many courses we couldn't look up, and so left out. */
  readonly missingCourses: number
}

/** Collect what the audit needs to know about a student. */
export async function readPlan(
  student: Student,
  choices: Choices,
  getCourse: CourseLookupFunc,
): Promise<Plan> {
  const found = await student.activeCourses(getCourse)
  const courses = new Map(found.map((course) => [course.clbid, course]))
  const wanted = new Set(
    [...student.schedules.values()]
      .filter((schedule) => schedule.active)
      .flatMap((schedule) => [...schedule.clbids]),
  )

  return {
    request: {
      matriculation: student.matriculation,
      studies: [...student.studies].map(({ type, name }) => ({ type, name })),
      courses: [...courses.values()],
      choices,
    },
    courses,
    missingCourses: [...wanted].filter((clbid) => !courses.has(clbid)).length,
  }
}
