import uniqueId from "lodash/uniqueId.js"
import CheckStudentWorker from "./check-student.worker.ts?worker"
import type { ParsedHansonFile } from "@gob/hanson-format"
import type { EvaluationResult } from "@gob/examine-student"
import type { CourseLookupFunc, Student } from "@gob/object-student"
import { getCourse, isCourseNotFound } from "../helpers/get-courses.ts"
import mem from "mem"
import QuickLRU from "quick-lru"

// What the worker sends back: the evaluated area, or a stringified error
type WorkerReply =
  | { id: string; type: "result"; data: EvaluationResult }
  | { id: string; type: "error"; data: { message: string } }

const worker = new CheckStudentWorker()

worker.addEventListener("error", function (event: Event) {
  console.warn("received error from check-student worker:", event)
})

// Checks a student object against an area of study.
async function checkStudentAgainstArea(
  student: Student,
  area: Readonly<ParsedHansonFile>,
): Promise<EvaluationResult> {
  let missedCourse = false
  const lookup: CourseLookupFunc = async (...args) => {
    let course = await getCourse(...args)
    if (course.error && !isCourseNotFound(course)) {
      missedCourse = true
    }
    return course
  }

  return new Promise((resolve) => {
    const sourceId = uniqueId()
    function onMessage({ data: messageData }: MessageEvent<string>) {
      // the worker only sends messages that it built itself
      const reply = JSON.parse(messageData) as WorkerReply
      if (reply.id === sourceId) {
        worker.removeEventListener("message", onMessage)
        switch (reply.type) {
          case "result": {
            resolve(reply.data)
            break
          }
          case "error": {
            resolve({
              $type: "requirement",
              computed: false,
              error: reply.data.message,
              progress: { at: 0, of: 1 },
            })
            break
          }
          default: {
            reply satisfies never
          }
        }
      }
    }
    worker.addEventListener("message", onMessage)
    void student.activeCourses(lookup).then((courses) => {
      if (missedCourse) {
        // this result will lack a course that may load next time
        resultCache.delete(cacheKey([student, area]))
      }

      let { fulfillments, overrides, name } = student
      let msg = JSON.stringify({
        id: sourceId,
        area,
        courses,
        fulfillments,
        overrides,
        name,
      })
      worker.postMessage(msg)
    })
  })
}

// Key on the whole student, not just its id, so that edits to the plan
// get re-checked instead of returning the cached result.
const cacheKey = ([student, area]: ReadonlyArray<unknown>) =>
  JSON.stringify([student, area])

const resultCache = new QuickLRU<
  string,
  { data: Promise<EvaluationResult>; maxAge: number }
>({ maxSize: 8 })

const memoized: typeof checkStudentAgainstArea = mem(checkStudentAgainstArea, {
  cache: resultCache,
  cacheKey,
  maxAge: 60000,
})

export { memoized as checkStudentAgainstArea }
