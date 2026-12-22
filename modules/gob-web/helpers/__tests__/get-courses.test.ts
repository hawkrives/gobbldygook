import type { Mock } from "vitest"

import {
  getCourse,
  getCourseFromDatabase,
  getCourseFromNetwork,
} from "../get-courses.ts"

const { databaseGet } = vi.hoisted(() => ({
  databaseGet: vi.fn<(clbid: string) => Promise<unknown>>(),
}))

vi.mock("../db.ts", () => ({
  db: { store: () => ({ index: () => ({ get: databaseGet }) }) },
}))

const course = (clbid: string) => ({ clbid, name: "Test Course" })

describe("retrying after a failed request", () => {
  let fetchMock: Mock<typeof fetch>

  beforeEach(() => {
    databaseGet.mockReset()
    fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // Each test uses its own clbid, because the caches live as long as the module.

  it("getCourseFromNetwork makes a new request", async () => {
    const clbid = "0000001001"
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(Response.json(course(clbid)))

    await expect(getCourseFromNetwork(clbid)).rejects.toThrow("Failed to fetch")

    await expect(getCourseFromNetwork(clbid)).resolves.toEqual(course(clbid))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("getCourseFromDatabase reads the database again", async () => {
    const clbid = "0000001002"
    databaseGet
      .mockRejectedValueOnce(new Error("database unavailable"))
      .mockResolvedValueOnce(course(clbid))

    await expect(getCourseFromDatabase(clbid)).rejects.toThrow(
      "database unavailable",
    )

    await expect(getCourseFromDatabase(clbid)).resolves.toEqual(course(clbid))
    expect(databaseGet).toHaveBeenCalledTimes(2)
  })

  it("getCourse finds a course that was added to the database after the network failed", async () => {
    const clbid = "0000001003"
    databaseGet
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(course(clbid))
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))

    expect(await getCourse(clbid)).toMatchObject({ error: true })

    expect(await getCourse(clbid)).toEqual({
      error: false,
      result: course(clbid),
    })
  })
})
