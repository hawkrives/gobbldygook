import styled from "styled-components"
import type { List } from "immutable"
import type { Course } from "@gob/types"
import type { Student, WarningType } from "@gob/object-student"
import ExpandedCourse from "../course/expanded.tsx"
import {
  addCourseToTerm,
  findActiveSchedule,
  termLabel,
} from "./add-to-term.ts"
import type { Term } from "./add-to-term.ts"
import { BottomSheet } from "./bottom-sheet.tsx"
import { DestructiveButton, PrimaryButton } from "./ui.ts"

const Details = styled(ExpandedCourse)`
  h1,
  h2 {
    white-space: normal;
  }

  p,
  ul {
    margin-top: 0;
    margin-bottom: 0;
  }

  ul {
    padding-left: 1.25em;
  }
`

const PlannedActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;

  label {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
  }

  select {
    flex: 1;
    min-width: 9rem;
    min-height: 44px;
    font: inherit;
    font-size: max(1rem, 16px);
  }
`

type Props = Readonly<{
  conflicts?: List<WarningType> | undefined
  course: Course
  /** Fires with the edited student, and a message saying what changed. */
  onChange: (student: Student, message: string) => void
  onClose: () => void
  /** The schedule the course was opened from; leave out in search. */
  scheduleId?: string | undefined
  student: Student
  /** The term being searched for, when search is limited to one. */
  term: Term | null
}>

/** A course's details, with the buttons to add, move, or remove it. */
export function CourseSheet(props: Props): React.ReactElement {
  let { conflicts, course, onChange, onClose, scheduleId, student } = props
  let { clbid } = course

  let actions: React.ReactNode
  if (scheduleId !== undefined) {
    let semesters = student.schedules
      .toList()
      .filter((s) => s.active)
      .sortBy((s) => s.getTerm())

    actions = (
      <PlannedActions>
        <label>
          Semester
          <select
            value={scheduleId}
            onChange={(ev) => {
              let to = student.schedules.get(ev.currentTarget.value)
              if (to) {
                onChange(
                  student.moveCourseToSchedule({
                    from: scheduleId,
                    to: to.id,
                    clbid,
                  }),
                  `Moved to ${termLabel(to)}`,
                )
              }
            }}
          >
            {semesters.toArray().map((s) => (
              <option key={s.id} value={s.id}>
                {termLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <DestructiveButton
          onClick={() => {
            onChange(
              student.removeCourseFromSchedule(scheduleId, clbid),
              "Removed from your plan",
            )
          }}
        >
          Remove
        </DestructiveButton>
      </PlannedActions>
    )
  } else {
    // outside a limited search, a course goes in the term it's offered
    let term = props.term ?? { year: course.year, semester: course.semester }
    let label = termLabel(term)
    let added = findActiveSchedule(student, term)?.clbids.includes(clbid)

    actions = (
      <PrimaryButton
        disabled={added}
        onClick={() => {
          onChange(addCourseToTerm(student, term, clbid), `Added to ${label}`)
        }}
      >
        {added === true ? `Already in ${label}` : `Add to ${label}`}
      </PrimaryButton>
    )
  }

  return (
    <BottomSheet actions={actions} label="Course" onClose={onClose}>
      <Details conflicts={conflicts} course={course} />
    </BottomSheet>
  )
}
