import { db } from "./db.ts"
import { HttpError, status, json } from "@gob/lib"
import type { Course as CourseType, Result } from "@gob/types"
import type { List } from "immutable"

declare global {
  // set from the console to skip IndexedDB
  var useNetworkOnly: boolean | undefined
}

const baseUrl = "https://stolaf.dev/course-data"

// Courses in the database also carry their search indexes
type StoredCourse = CourseType &
  Readonly<{
    profWords?: unknown
    words?: unknown
    sourcePath?: unknown
  }>

const networkCache: Map<string, Promise<CourseType>> = new Map()
export function getCourseFromNetwork(clbid: string): Promise<CourseType> {
  let cached = networkCache.get(clbid)
  if (cached) {
    return cached
  }

  const id = clbid
  const dir = (Math.floor(parseInt(clbid, 10) / 1000) * 1000).toString()

  const path = `${baseUrl}/courses/${dir}/${id}.json`

  // the course data is trusted to have the shape of a Course
  let response = fetch(path).then(status).then(json) as Promise<CourseType>

  // only requests in progress are shared; a failed one must not be kept, or the
  // course could never be loaded again
  let request = response.finally(() => networkCache.delete(clbid))

  networkCache.set(clbid, request)

  return request
}

const courseCache: Map<string, Promise<CourseType>> = new Map()
export function getCourseFromDatabase(clbid: string): Promise<CourseType> {
  let cached = courseCache.get(clbid)
  if (cached) {
    return cached
  }

  let dbRequest = db
    .store("courses")
    .index("clbid")
    .get<StoredCourse>(clbid)
    .then((course) => course ?? getCourseFromNetwork(clbid))
    .then((stored: StoredCourse) => {
      let { profWords: _p, words: _w, sourcePath: _s, ...course } = stored
      return course
    })
    .finally(() => courseCache.delete(clbid))

  courseCache.set(clbid, dbRequest)

  return dbRequest
}

// Whether a lookup failed because the course doesn't exist, rather than because
// it couldn't be loaded (such as when offline), which may work if tried again.
export function isCourseNotFound(
  lookup: Readonly<{
    error: boolean
    meta?: Readonly<Record<string, unknown>>
  }>,
): boolean {
  return lookup.error && lookup.meta?.["notFound"] === true
}

// Gets a course from the database.
export async function getCourse(
  clbid: string,
  term?: number | null,
  fabrications: ReadonlyArray<CourseType> | List<CourseType> | null = [],
): Promise<Result<CourseType>> {
  if (fabrications) {
    let fab = fabrications.find((c) => c.clbid === clbid)
    if (fab) {
      return { error: false, result: fab, meta: { fabrication: true } }
    }
  }

  // in network-only mode the course is the parsed JSON, which may be null
  let getCourseFrom: (clbid: string) => Promise<CourseType | null> =
    getCourseFromDatabase
  // set by hand from the devtools console, so it may be any value
  const networkOnly = Boolean(globalThis.useNetworkOnly)
  if (networkOnly) {
    getCourseFrom = getCourseFromNetwork
  }

  try {
    let course = await getCourseFrom(clbid)
    if (!course) {
      return {
        error: true,
        result: new Error(`Could not find ${clbid}`),
        meta: { clbid, term, notFound: true },
      }
    }
    return { error: false, result: course }
  } catch (error) {
    return {
      error: true,
      result: error instanceof Error ? error : new Error(String(error)),
      meta: {
        clbid,
        term,
        notFound: error instanceof HttpError && error.status === 404,
      },
    }
  }
}
