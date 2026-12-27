import * as React from "react"
import { List, Map } from "immutable"
import { countCredits } from "@gob/examine-student"
import type { Schedule, Student, WarningType } from "@gob/object-student"
import type { Course, Result } from "@gob/types"
import { getCourse } from "../../helpers/get-courses.ts"
import { loadDataForTerm } from "../../workers/load-data.ts"

type ScheduleCourses = Readonly<{
  courses: List<Result<Course>>
  credits: number
  loading: boolean
  warnings: Map<string, List<WarningType>>
}>

const initial: ScheduleCourses = {
  courses: List(),
  credits: 0,
  loading: true,
  warnings: Map(),
}

/** Loads a schedule's courses, credits, and conflicts as it changes. */
export function useScheduleCourses(
  schedule: Schedule,
  student: Student,
): ScheduleCourses {
  let [state, setState] = React.useState(initial)
  let { fabrications } = student
  let term = schedule.getTerm()

  React.useEffect(() => {
    loadDataForTerm(term).catch((err: unknown) => {
      console.error(err)
    })
  }, [term])

  React.useEffect(() => {
    let current = true

    let load = async () => {
      let courses = await schedule.getCoursesWithErrors(getCourse, fabrications)
      let found = courses.flatMap((r) => (r.error ? [] : [r.result]))
      let { warnings } = await schedule.validate(found)
      if (current) {
        let credits = countCredits([...found])
        setState({ courses, credits, loading: false, warnings })
      }
    }

    load().catch((err: unknown) => {
      console.error(err)
    })

    return () => {
      current = false
    }
  }, [schedule, fabrications])

  return state
}
