import type { Student as StudentType } from "@gob/object-student"
import { Student } from "@gob/object-student"
import { LocationProvider } from "@reach/router"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { HelmetProvider } from "react-helmet-async"
import type { AreaIndexEntry, AuditArea, AuditNode } from "@gob/auditor"
import type {
  AuditEvent,
  AuditRequest,
} from "../../../workers/audit.protocol.ts"
import { AuditPanel } from "../audit-panel.tsx"
import AuditScreen from "../audit-screen.tsx"
import { AuditProvider } from "../provider.tsx"

const { run, handle } = vi.hoisted(() => {
  const handle = { stop: vi.fn(), cancel: vi.fn() }
  type Run = (
    request: AuditRequest,
    onEvent: (event: AuditEvent) => void,
  ) => typeof handle
  return { handle, run: vi.fn<Run>(() => handle) }
})
vi.mock("../../../workers/audit.ts", () => ({ auditor: { run } }))

const student = new Student({
  id: "grace",
  name: "Grace",
  matriculation: 2024,
  studies: [{ type: "major", name: "Computer Science", revision: "2024-25" }],
})

const area: AreaIndexEntry = {
  code: "200",
  name: "Computer Science",
  type: "major",
  degree: null,
  year: 2021,
  source: "",
  file: "",
  emphases: [],
}
const study = { type: "major", name: "Computer Science" }

const rule = {
  path: ["$"],
  status: "not-met",
  missing: [],
  tried: true,
  children: [],
} as const

const result: AuditNode = {
  ...rule,
  kind: "requirement",
  name: "Electives",
  message: [
    {
      type: "text",
      content: ["See ", { text: "the catalog", href: "https://example.com" }],
    },
  ],
}
const audit: AuditArea = {
  name: "Computer Science",
  kind: "major",
  code: "200",
  degree: null,
  status: "not-met",
  missing: [],
  result,
}

const page = (who: StudentType) => (
  <HelmetProvider>
    <LocationProvider>
      <AuditProvider student={who}>
        <AuditPanel studentId={who.id} />
        <AuditScreen student={who} />
      </AuditProvider>
    </LocationProvider>
  </HelmetProvider>
)

/** Let the plan load. */
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)))

const send = (event: AuditEvent) => {
  act(() => run.mock.lastCall?.[1](event))
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe("the audit", () => {
  it("waits to be asked, then remembers", async () => {
    render(
      <LocationProvider>
        <AuditProvider student={student}>
          <AuditPanel studentId="grace" />
        </AuditProvider>
      </LocationProvider>,
    )
    await settle()
    expect(screen.getByText("Try the new audit")).not.toBeNull()
    expect(run).not.toHaveBeenCalled()

    const opened = render(page(student))
    await settle()
    expect(run).toHaveBeenCalledTimes(1)
    opened.unmount()

    render(
      <LocationProvider>
        <AuditProvider student={student}>
          <AuditPanel studentId="grace" />
        </AuditProvider>
      </LocationProvider>,
    )
    await settle()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it("shows what's left, with the way to more information", async () => {
    render(page(student))
    await settle()
    send({ type: "areas", matches: [{ kind: "match", study, area }] })
    send({
      type: "result",
      code: "200",
      round: 1,
      audit,
      finished: false,
      tried: 5,
      elapsedMs: 1000,
    })
    expect(
      screen.getByRole("heading", { name: "Not in the best match so far (1)" }),
    ).not.toBeNull()
    expect(screen.queryByText("Not yet")).toBeNull()
    expect(screen.getByText("the catalog").getAttribute("href")).toBe(
      "https://example.com",
    )
  })

  it("starts again only when the plan changes", async () => {
    const { rerender } = render(page(student))
    await settle()
    rerender(page(student.setName("Admiral")))
    await settle()
    expect(run).toHaveBeenCalledTimes(1)

    rerender(page(student.setMatriculation(2020)))
    await settle()
    expect(run).toHaveBeenCalledTimes(2)
    expect(run.mock.lastCall?.[0].matriculation).toBe(2020)
  })

  it("asks which area the student meant", async () => {
    render(page(student))
    await settle()
    send({
      type: "areas",
      matches: [
        { kind: "choose", study, options: [area, { ...area, code: "201" }] },
      ],
    })
    fireEvent.click(screen.getByRole("button", { name: /code 201/ }))
    await settle()
    expect(run.mock.lastCall?.[0].choices).toEqual({
      "major/computer science": "201",
    })
  })

  it("can try again after a failure", async () => {
    render(page(student))
    await settle()
    send({ type: "error", reason: "download", message: "offline" })
    const [retry] = screen.getAllByRole("button", { name: "Try again" })
    fireEvent.click(retry!)
    await settle()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it("stops when asked, and when the student leaves", async () => {
    const { unmount } = render(page(student))
    await settle()
    fireEvent.click(screen.getAllByRole("button", { name: "Stop" })[0]!)
    expect(handle.stop).toHaveBeenCalled()
    unmount()
    expect(handle.cancel).toHaveBeenCalled()
  })

  it("can be turned off", async () => {
    render(page(student))
    await settle()
    fireEvent.click(
      screen.getByRole("button", { name: "Stop using the new audit" }),
    )
    await settle()
    expect(handle.cancel).toHaveBeenCalled()
    expect(screen.getByText("Try the new audit")).not.toBeNull()
  })
})
