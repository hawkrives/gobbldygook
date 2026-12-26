import * as React from "react"
import { Link } from "@reach/router"
import { useDispatch } from "react-redux"
import styled from "styled-components"
import type { List } from "immutable"
import type { Student, WarningType } from "@gob/object-student"
import type { Course } from "@gob/types"
import type { Undoable } from "../../types.ts"
import { Icon } from "../../components/icon.ts"
import {
  checkmark,
  iosCalendarOutline,
  iosPeopleOutline,
  iosSearch,
} from "../../icons/ionicons.tsx"
import { changeStudent } from "../../redux/students/actions/change.ts"
import { redo, undo } from "../../redux/students/actions/undo.ts"
import { AreaOfStudySidebar } from "../student/area-of-study-sidebar.tsx"
import { StudentSummary } from "../student/student-summary.tsx"
import { formatTerm, parseTerm } from "./add-to-term.ts"
import { CourseSheet } from "./course-sheet.tsx"
import { PlanTab } from "./plan-tab.tsx"
import { SearchTab } from "./search-tab.tsx"
import { DynamicType, PlainButton, ScreenTitle, TopBar } from "./ui.ts"

const TABS = [
  { id: "plan", label: "Plan", icon: iosCalendarOutline },
  { id: "requirements", label: "Requirements", icon: checkmark },
  { id: "search", label: "Search", icon: iosSearch },
  { id: "student", label: "Student", icon: iosPeopleOutline },
] as const

type TabId = (typeof TABS)[number]["id"]

const Screen = styled.div`
  /* a phone on its side can be wide enough for the desktop grid */
  grid-column: 1 / -1;
  padding: 0 1rem calc(6rem + env(safe-area-inset-bottom, 0px));
  overflow-wrap: break-word;
`

const TabBar = styled.nav`
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 3;
  display: flex;
  padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px)
    env(safe-area-inset-left, 0px);
  border-top: 1px solid var(--gray-300);
  background: white;
`

const Tab = styled.button.attrs({ type: "button" })`
  flex: 1 1 0;
  min-width: 0;
  min-height: 52px;
  padding: 0.35rem 0;
  border: 0;
  background: none;
  color: var(--gray-700);
  font: inherit;
  /* tab labels grow with the text size, but only until four still fit */
  font-size: min(0.7rem, 15px);
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;

  &[aria-current="page"] {
    color: var(--teal-800);
    font-weight: 500;
  }

  &:focus-visible {
    outline: 3px solid var(--blue-500);
    outline-offset: -3px;
  }

  svg {
    display: block;
    width: 24px;
    height: 24px;
    margin: 0 auto 2px;
  }
`

const Toast = styled.div`
  position: fixed;
  right: 1rem;
  bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));
  left: 1rem;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 30rem;
  margin: 0 auto;
  padding: 0.25rem 0.5rem 0.25rem 1rem;
  border-radius: 14px;
  background: var(--gray-900);
  color: white;

  ${PlainButton} {
    color: var(--teal-200);
  }
`

const BarLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 0.5rem;
  color: var(--teal-800);
  text-decoration: none;
`

/** Gives the panels shared with the desktop layout finger-sized controls. */
const SharedPanel = styled.div`
  & input,
  & select {
    min-height: 44px;
    font-size: max(1rem, 16px);
  }

  & .react-select input {
    min-height: 0;
  }

  & button {
    min-width: 44px;
    min-height: 44px;
  }

  & .area--summary,
  & .requirement > .heading {
    min-height: 44px;
  }

  & .area,
  & .student-summary {
    font-size: 1rem;
  }
`

type OpenCourse = Readonly<{
  course: Course
  conflicts?: List<WarningType> | undefined
  scheduleId?: string | undefined
}>

type Props = Readonly<{
  navigate: (to: string, options?: Readonly<{ replace: boolean }>) => unknown
  /** The URL's query string, which holds the open tab and search term. */
  queryString: string
  student: Undoable<Student>
}>

/**
 * The phone layout for a student: a prototype with a tab bar in place of the
 * three desktop columns, and tapping in place of drag and drop.
 *
 * Every tab stays mounted, so each keeps its state while another is open.
 * The page itself scrolls, rather than the tabs, so that Safari can still
 * shrink its toolbar; we save and restore each tab's position to match.
 */
export function MobileStudent(props: Props): React.ReactElement {
  let { navigate, queryString, student: history } = props
  let student = history.present
  let dispatch = useDispatch()

  let params = new URLSearchParams(queryString)
  let tab: TabId = TABS.find((t) => t.id === params.get("tab"))?.id ?? "plan"
  let term = parseTerm(params.get("term"))

  let [open, setOpen] = React.useState<OpenCourse | null>(null)
  let [toast, setToast] = React.useState<Readonly<{
    message: string
    student: Student
  }> | null>(null)

  let scrollPositions = React.useRef<Partial<Record<TabId, number>>>({})
  React.useLayoutEffect(() => {
    window.scrollTo(0, scrollPositions.current[tab] ?? 0)
  }, [tab])

  React.useEffect(() => {
    if (!toast) {
      return
    }
    let timer = setTimeout(() => {
      setToast(null)
    }, 6000)
    return () => {
      clearTimeout(timer)
    }
  }, [toast])

  let url = (changes: Readonly<Record<string, string | null>>) => {
    let next = new URLSearchParams(queryString)
    for (let [key, value] of Object.entries(changes)) {
      if (value === null) {
        next.delete(key)
      } else {
        next.set(key, value)
      }
    }
    return `/student/${student.id}?${next.toString()}`
  }

  let goTo = (
    nextTab: TabId,
    changes: Readonly<Record<string, string | null>> = {},
  ) => {
    if (nextTab === tab && Object.keys(changes).length === 0) {
      // like iOS, tapping the open tab goes back to its top
      window.scrollTo({ top: 0, behavior: "smooth" })
      return
    }
    scrollPositions.current[tab] = window.scrollY
    navigate(url({ tab: nextTab, ...changes }), { replace: true })
  }

  let change = (next: Student, message: string) => {
    dispatch(changeStudent(next))
    setToast({ message, student: next })
    setOpen(null)
  }

  let undoChange = () => {
    dispatch(undo(student.id))
  }

  return (
    <>
      <DynamicType />

      <Screen>
        <div hidden={tab !== "plan"}>
          <PlanTab
            canRedo={history.future.length > 0}
            canUndo={history.past.length > 0}
            onAddCourse={(forTerm) => {
              scrollPositions.current.search = 0
              goTo("search", { term: formatTerm(forTerm) })
            }}
            onChange={change}
            onRedo={() => {
              dispatch(redo(student.id))
            }}
            onSelectCourse={(course, from) => {
              setOpen({ course, ...from })
            }}
            onUndo={undoChange}
            student={student}
          />
        </div>

        <div hidden={tab !== "requirements"}>
          <TopBar>
            <ScreenTitle>Requirements</ScreenTitle>
          </TopBar>
          <SharedPanel>
            <AreaOfStudySidebar student={student} />
          </SharedPanel>
        </div>

        <div hidden={tab !== "search"}>
          <SearchTab
            onClearTerm={() => {
              goTo("search", { term: null })
            }}
            onSelectCourse={(course) => {
              setOpen({ course })
            }}
            student={student}
            term={term}
          />
        </div>

        <div hidden={tab !== "student"}>
          <TopBar>
            <ScreenTitle>Student</ScreenTitle>
            <BarLink to={url({ share: "" })}>Share</BarLink>
            <BarLink to="/">All students</BarLink>
          </TopBar>
          <SharedPanel>
            <StudentSummary student={student} />
          </SharedPanel>
        </div>
      </Screen>

      <div role="status">
        {/* once the student changes again, Undo would undo something else */}
        {toast?.student === student && (
          <Toast>
            {toast.message}
            <PlainButton onClick={undoChange}>Undo</PlainButton>
          </Toast>
        )}
      </div>

      <TabBar aria-label="Student">
        {TABS.map(({ id, label, icon }) => (
          <Tab
            key={id}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              goTo(id)
            }}
          >
            <Icon aria-hidden="true">{icon}</Icon>
            {label}
          </Tab>
        ))}
      </TabBar>

      {open && (
        <CourseSheet
          {...open}
          onChange={change}
          onClose={() => {
            setOpen(null)
          }}
          student={student}
          term={term}
        />
      )}
    </>
  )
}
