// Runs the real auditor, on the real rules, against the fixture courses.

import type { Page } from "@playwright/test"
import { FALL, FIRST_YEAR, SPRING } from "./fixtures/data"
import { expect, test } from "./fixtures/test"

const area = (page: Page, name: string) => page.getByRole("region", { name })

test.describe("the new audit", () => {
  test.beforeEach(async ({ app, page }) => {
    // Python has to start, which is slow on a busy machine
    test.slow()
    await app.loadData()
    await app.seedStudents({
      id: "grace",
      name: "Grace Hopper",
      majors: ["Computer Science", "Philosophy"],
      schedules: [
        { year: FIRST_YEAR, semester: FALL, courses: ["CSCI 121"] },
        { year: FIRST_YEAR, semester: SPRING, courses: ["CSCI 241"] },
      ],
    })
    await page.goto("/student/grace")
  })

  test("checks the plan, and keeps going between pages", async ({ page }) => {
    await page.getByRole("link", { name: "Try the new audit" }).click()

    const major = area(page, "Computer Science")
    await expect(major.getByText("Not yet", { exact: true })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByRole("status")).toContainText("Finished", {
      timeout: 60_000,
    })

    await major.getByText("Required Computer Science").click()
    const course = major.getByRole("listitem").filter({
      has: page.getByText("CSCI 241", { exact: true }),
    })
    await expect(course.last()).toContainText("Done")

    await page.goBack()
    const panel = area(page, "New audit")
    await expect(panel.getByText("Not yet", { exact: true })).toBeVisible()
    await expect(panel.getByText("Tell us which one is yours")).toBeVisible()

    // It's still on after a reload, without being asked for again
    await page.reload()
    await expect(panel.getByText("Not yet", { exact: true })).toBeVisible({
      timeout: 60_000,
    })
  })

  test("asks which Philosophy major, on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.getByRole("link", { name: "Try the new audit" }).click()

    const major = area(page, "Philosophy")
    await major
      .getByRole("button", { name: /standard major/ })
      .click({ timeout: 60_000 })
    await expect(
      major.getByRole("heading", { name: /^Still needed/ }),
    ).toBeVisible({ timeout: 60_000 })

    // Open everything: nothing may be wider than the screen
    for (const summary of await page.locator("summary").all()) {
      await summary.click()
    }
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    )
    expect(width).toBe(320)
  })

  test("can try again when the download fails", async ({ page, context }) => {
    await context.route("**/auditor/dp.json", (route) => route.abort())
    await page.getByRole("link", { name: "Try the new audit" }).click()
    await expect(page.getByRole("status")).toContainText(
      "The audit couldn’t download",
      { timeout: 60_000 },
    )

    await context.unroute("**/auditor/dp.json")
    await page.getByRole("button", { name: "Try again" }).click()
    await expect(
      area(page, "Computer Science").getByText("Not yet", { exact: true }),
    ).toBeVisible({ timeout: 60_000 })
  })
})
