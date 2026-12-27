import { test, expect } from "./fixtures/test"
import { FALL, FIRST_YEAR, SPRING, course } from "./fixtures/data"
import type { Page } from "@playwright/test"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const label = (name: string, year: number) =>
  `${name} ${year}–${String(year + 1).slice(-2)}`

const FALL_LABEL = label("Fall", FIRST_YEAR)
const SPRING_LABEL = label("Spring", FIRST_YEAR)

const semester = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true })

const sheet = (page: Page) => page.getByRole("dialog", { name: "Course" })

const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Student" })
    .getByRole("button", { name })

test.describe("student plan on a phone", () => {
  test.beforeEach(async ({ app, page }) => {
    await app.loadData()
    await app.seedStudents({
      id: "grace",
      name: "Grace Hopper",
      majors: ["Computer Science"],
      schedules: [
        { year: FIRST_YEAR, semester: FALL, courses: ["CSCI 121"] },
        { year: FIRST_YEAR, semester: SPRING, courses: ["CSCI 241"] },
        { year: FIRST_YEAR + 1, semester: FALL },
        { year: FIRST_YEAR + 1, semester: SPRING },
      ],
    })
    await page.goto("/student/grace")
  })

  test("adds a course by tapping, then undoes it", async ({ page, app }) => {
    await page
      .getByRole("button", { name: `Add a course to ${FALL_LABEL}` })
      .tap()
    await expect(
      page.getByRole("heading", { name: `Add to ${FALL_LABEL}` }),
    ).toBeVisible()

    await page.getByRole("button", { name: /Software Design/ }).tap()
    await sheet(page)
      .getByRole("button", { name: `Add to ${FALL_LABEL}` })
      .tap()

    await expect(sheet(page)).toBeHidden()
    await expect(page.getByRole("status")).toContainText(
      `Added to ${FALL_LABEL}`,
    )
    let { clbid } = course("CSCI 251", FIRST_YEAR)
    let saved = async () =>
      (await app.storedStudent("grace"))?.schedules["grace-schedule-0"]?.clbids
    await expect.poll(saved).toContain(clbid)

    await page.getByRole("status").getByRole("button", { name: "Undo" }).tap()
    await expect.poll(saved).not.toContain(clbid)
  })

  test("moves and removes a planned course", async ({ page }) => {
    let fall = semester(page, FALL_LABEL)
    let spring = semester(page, SPRING_LABEL)

    await fall.getByRole("button", { name: /Principles of Comp/ }).tap()
    await sheet(page)
      .getByRole("combobox", { name: "Semester" })
      .selectOption({ label: SPRING_LABEL })
    await expect(
      spring.getByRole("button", { name: /Principles of Comp/ }),
    ).toBeVisible()

    await spring.getByRole("button", { name: /Hardware Design/ }).tap()
    await sheet(page).getByRole("button", { name: "Remove" }).tap()
    await expect(
      spring.getByRole("button", { name: /Hardware Design/ }),
    ).toBeHidden()
  })

  test("closes the sheet from the area outside it", async ({ page }) => {
    await page.getByRole("button", { name: /Hardware Design/ }).tap()
    await expect(sheet(page)).toBeVisible()
    await page.touchscreen.tap(195, 20)
    await expect(sheet(page)).toBeHidden()
  })

  test("keeps each tab's scroll position", async ({ page }) => {
    // short enough that the plan has somewhere to scroll
    await page.setViewportSize({ width: 390, height: 500 })
    // while courses load, the page grows and the browser moves the scroll
    // position to match, so wait for them all
    await expect(page.getByText("Hardware Design")).toBeVisible()
    await expect(page.getByText("Principles of Computer Science")).toBeVisible()
    await expect(page.getByText("Loading…")).toHaveCount(0)
    await page.evaluate(() => {
      window.scrollTo(0, 200)
    })
    await tab(page, "Requirements").tap()
    await expect(
      page.getByRole("heading", { name: "Computer Science", exact: true }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)

    await tab(page, "Plan").tap()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200)
  })

  test("never scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    for (let name of ["Plan", "Requirements", "Search", "Student"]) {
      await tab(page, name).tap()
      await expect(tab(page, name)).toHaveAttribute("aria-current", "page")
      let extra = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(extra, name).toBeLessThanOrEqual(0)
    }
  })
})

test.describe("other screens on a phone", () => {
  const screens = [
    { path: "/", text: /Sorting by/ },
    { path: "/create", text: "Create Manually" },
    { path: "/create/manual", text: "Manually Create" },
    { path: "/search", text: "Search for something!" },
  ]

  for (let { path, text } of screens) {
    test(`${path} keeps its text off the screen edges`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto(path)

      let box = await page.getByText(text).boundingBox()
      expect(box?.x).toBeGreaterThanOrEqual(15)
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(305)

      let extra = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(extra).toBeLessThanOrEqual(0)
    })
  }
})
