import type { Result, Course } from "@gob/types"
import { Schedule, Student } from "@gob/object-student"
import { checkStudentAgainstArea } from "../check-student.ts"

const { getCourse } = vi.hoisted(() => ({
  getCourse: vi.fn<(clbid: string) => Promise<Result<Course>>>(),
}))

vi.mock("../../helpers/get-courses.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../helpers/get-courses.ts")>()),
  getCourse,
}))

// The stand-in worker never answers, so these compare the pending checks.
const area = {} as Parameters<typeof checkStudentAgainstArea>[1]

const studentWith = (clbid: string) => {
  let schedule = new Schedule({
    active: true,
    year: 2017,
    semester: 1,
    clbids: [clbid],
  })
  return new Student({ schedules: { [schedule.id]: schedule } })
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("checkStudentAgainstArea", () => {
  beforeEach(() => {
    getCourse.mockReset()
  })

  it("checks again after a course failed to load", async () => {
    getCourse.mockResolvedValue({ error: true, result: new Error("offline") })
    let student = studentWith("1")

    let first = checkStudentAgainstArea(student, area)
    await settle()

    expect(getCourse).toHaveBeenCalledTimes(1)
    expect(checkStudentAgainstArea(student, area)).not.toBe(first)
  })

  it("reuses the check when a course doesn't exist", async () => {
    getCourse.mockResolvedValue({
      error: true,
      result: new Error("HTTP 404"),
      meta: { notFound: true },
    })
    let student = studentWith("2")

    let first = checkStudentAgainstArea(student, area)
    await settle()

    expect(getCourse).toHaveBeenCalledTimes(1)
    expect(checkStudentAgainstArea(student, area)).toBe(first)
  })
})
