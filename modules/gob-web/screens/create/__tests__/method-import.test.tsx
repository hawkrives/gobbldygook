import { fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { legacy_createStore as createStore } from "redux"
import type { Student } from "@gob/object-student"
import SISImportScreen from "../method-import.tsx"

vi.mock("../../../helpers/db.ts", () => ({
  db: {
    store: () => ({ index: () => ({ get: () => Promise.resolve(undefined) }) }),
  },
}))

// Shows only what the import produced
vi.mock("../../../modules/student/student-summary.tsx", () => ({
  StudentSummary: ({ student }: Readonly<{ student: Student }>) => (
    <p>{student.fabrications.size} fabrications</p>
  ),
}))

const sisData = (clbid: string) =>
  JSON.stringify({
    name: "Test Student",
    advisor: "",
    matriculation: 2016,
    graduation: 2020,
    degrees: [],
    majors: [],
    concentrations: [],
    emphases: [],
    schedules: [
      {
        year: 2017,
        semester: 1,
        courses: [
          { clbid, department: "CSCI", number: "251", name: "From the SIS" },
        ],
      },
    ],
  })

const paste = (text: string) => {
  fireEvent.change(screen.getByPlaceholderText("Paste the gibberish here"), {
    target: { value: text },
  })
}

describe("importing from the SIS", () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
    render(
      <Provider store={createStore(() => ({}))}>
        <SISImportScreen />
      </Provider>,
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("stops when a course can't be loaded, and can be retried", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    paste(sisData("0000003001"))

    expect(
      await screen.findByText(/Could not load course 0000003001/, {
        selector: "summary",
      }),
    ).not.toBeNull()
    expect(screen.queryByText("Import Student")).toBeNull()

    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          clbid: "0000003001",
          department: "CSCI",
          number: 251,
          name: "From the catalog",
        }),
      ),
    )
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }))

    expect(await screen.findByText("0 fabrications")).not.toBeNull()
    expect(
      await screen.findByText("CSCI 251 – From the catalog"),
    ).not.toBeNull()
    expect(screen.queryByText(/Could not load course/)).toBeNull()
    expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull()
  })

  it("fabricates a course that isn't in the catalog", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response("", { status: 404 })),
    )
    paste(sisData("0000003002"))

    expect(await screen.findByText("1 fabrications")).not.toBeNull()
    expect(await screen.findByText("CSCI 251 – From the SIS")).not.toBeNull()
    expect(screen.getByText("Import Student")).not.toBeNull()
  })

  it("doesn't offer to retry text that isn't valid", () => {
    paste("not json")

    expect(screen.getByText("SyntaxError")).not.toBeNull()
    expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull()
  })
})
