import { Student, Schedule } from "@gob/object-student"
import { addCourseToTerm, findActiveSchedule } from "../add-to-term.ts"

const FALL = { year: 2024, semester: 1 }

function studentWith(...schedules: ReadonlyArray<Schedule>): Student {
  let empty = new Student({ name: "Test", matriculation: 2024 })
  for (let schedule of empty.schedules.values()) {
    empty = empty.destroySchedule(schedule.id)
  }
  return schedules.reduce((s, schedule) => s.addSchedule(schedule), empty)
}

describe("addCourseToTerm", () => {
  test("adds the course to the term's active schedule", () => {
    let plan = new Schedule({ ...FALL, id: "a", active: true })
    let draft = new Schedule({ ...FALL, id: "b", active: false })

    let actual = addCourseToTerm(studentWith(draft, plan), FALL, "0000000001")

    expect(actual.hasCourseInSchedule("a", "0000000001")).toBe(true)
    expect(actual.hasCourseInSchedule("b", "0000000001")).toBe(false)
  })

  test("creates the semester when the plan doesn't have it yet", () => {
    let actual = addCourseToTerm(studentWith(), FALL, "0000000001")

    let schedule = findActiveSchedule(actual, FALL)
    expect(schedule?.clbids.toArray()).toEqual(["0000000001"])
  })

  test("leaves a course that is already there alone", () => {
    let plan = new Schedule({
      ...FALL,
      id: "a",
      active: true,
      clbids: ["0000000001"],
    })
    let student = studentWith(plan)

    expect(addCourseToTerm(student, FALL, "0000000001")).toBe(student)
  })
})
