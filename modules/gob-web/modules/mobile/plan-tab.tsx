import * as React from "react"
import styled from "styled-components"
import type { List } from "immutable"
import { Schedule } from "@gob/object-student"
import type { Student, WarningType } from "@gob/object-student"
import type { Course } from "@gob/types"
import { expandYear, semesterName } from "@gob/school-st-olaf-college"
import { Icon } from "../../components/icon.ts"
import { iosRedo, iosUndo } from "../../icons/ionicons.tsx"
import { findFirstAvailableSemester } from "../../helpers/find-first-available-semester.ts"
import { findFirstAvailableYear } from "../../helpers/find-first-available-year.ts"
import { termLabel } from "./add-to-term.ts"
import type { Term } from "./add-to-term.ts"
import { CourseRow } from "./course-row.tsx"
import {
  DestructiveButton,
  PlainButton,
  RowButton,
  RowCard,
  ScreenTitle,
  TopBar,
} from "./ui.ts"
import { useScheduleCourses } from "./use-schedule-courses.ts"

const YearHeader = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin-top: 0.75rem;

  h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 600;
  }
`

const Semester = styled(RowCard)`
  margin-bottom: 0.75rem;
`

const SemesterHeader = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 0.25rem 0.5rem 0.25rem 1rem;

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 500;
  }
`

const Credits = styled.span`
  padding-right: 0.5rem;
  color: var(--gray-700);
  font-size: 0.85rem;
`

const AddRow = styled(RowButton)`
  color: var(--teal-800);
`

const MissingCourse = styled.p`
  margin: 0;
  padding: 0.6rem 1rem;
  color: var(--red-700);
`

export type SelectCourse = (
  course: Course,
  from?: Readonly<{
    scheduleId: string
    conflicts: List<WarningType> | undefined
  }>,
) => void

type SemesterProps = Readonly<{
  editing: boolean
  onAddCourse: (term: Term) => void
  onRemove: () => void
  onSelectCourse: SelectCourse
  schedule: Schedule
  student: Student
}>

function SemesterCard(props: SemesterProps) {
  let { editing, onAddCourse, onRemove, onSelectCourse, schedule, student } =
    props
  let { courses, credits, loading, warnings } = useScheduleCourses(
    schedule,
    student,
  )
  let { year, semester } = schedule
  let label = termLabel({ year, semester })

  return (
    <Semester as="section" aria-label={label}>
      <SemesterHeader>
        <h3>{semesterName(semester)}</h3>
        {editing ? (
          <DestructiveButton aria-label={`Remove ${label}`} onClick={onRemove}>
            Remove
          </DestructiveButton>
        ) : (
          <Credits>
            {loading
              ? "Loading…"
              : `${credits} of ${schedule.recommendedCredits} credits`}
          </Credits>
        )}
      </SemesterHeader>

      {courses.toArray().map((result, i) => {
        if (result.error) {
          return (
            <MissingCourse key={i}>
              Couldn’t load a course: {result.result.message}
            </MissingCourse>
          )
        }
        let course = result.result
        let conflicts = warnings.get(course.clbid)
        return (
          <CourseRow
            key={course.clbid}
            course={course}
            warnings={conflicts}
            onSelect={() => {
              onSelectCourse(course, { scheduleId: schedule.id, conflicts })
            }}
          />
        )
      })}

      <AddRow
        aria-label={`Add a course to ${label}`}
        onClick={() => {
          onAddCourse({ year, semester })
        }}
      >
        + Add course
      </AddRow>
    </Semester>
  )
}

type Props = Readonly<{
  canRedo: boolean
  canUndo: boolean
  /** Fires when someone wants to search for a course for one term. */
  onAddCourse: (term: Term) => void
  /** Fires with the edited student, and a message saying what changed. */
  onChange: (student: Student, message: string) => void
  onRedo: () => void
  onSelectCourse: SelectCourse
  onUndo: () => void
  student: Student
}>

/** The four-year plan, as a list of years and semester cards. */
export function PlanTab(props: Props): React.ReactElement {
  let { canRedo, canUndo, onAddCourse, onChange, onSelectCourse, student } =
    props
  let [editing, setEditing] = React.useState(false)

  let schedules = student.schedules.toList()
  let years = schedules
    .filter((s) => s.active)
    .sortBy((s) => s.getTerm())
    .groupBy((s) => s.year)
  let nextYear = findFirstAvailableYear([...schedules], student.matriculation)

  let addSemester = (term: Term) => {
    onChange(
      student.addSchedule(new Schedule({ ...term, index: 1, active: true })),
      `Added ${termLabel(term)}`,
    )
  }

  return (
    <>
      <TopBar>
        <ScreenTitle>Plan</ScreenTitle>
        <PlainButton
          aria-label="Undo"
          disabled={!canUndo}
          onClick={props.onUndo}
        >
          <Icon aria-hidden="true" large={true}>
            {iosUndo}
          </Icon>
        </PlainButton>
        <PlainButton
          aria-label="Redo"
          disabled={!canRedo}
          onClick={props.onRedo}
        >
          <Icon aria-hidden="true" large={true}>
            {iosRedo}
          </Icon>
        </PlainButton>
        <PlainButton
          onClick={() => {
            setEditing(!editing)
          }}
        >
          {editing ? "Done" : "Edit"}
        </PlainButton>
      </TopBar>

      {[...years].map(([year, inYear]) => {
        let semester = findFirstAvailableSemester([...inYear], year)
        let yearLabel = expandYear(year, false, "–")
        return (
          <section key={year}>
            <YearHeader>
              <h2>{yearLabel}</h2>
              {editing && (
                <DestructiveButton
                  onClick={() => {
                    onChange(
                      student.destroySchedulesForYear(year),
                      `Removed ${yearLabel}`,
                    )
                  }}
                >
                  Remove year
                </DestructiveButton>
              )}
            </YearHeader>

            {inYear.toArray().map((schedule) => (
              <SemesterCard
                key={schedule.id}
                editing={editing}
                onAddCourse={onAddCourse}
                onRemove={() => {
                  onChange(
                    student.destroySchedulesForTerm({
                      year,
                      semester: schedule.semester,
                    }),
                    `Removed ${termLabel(schedule)}`,
                  )
                }}
                onSelectCourse={onSelectCourse}
                schedule={schedule}
                student={student}
              />
            ))}

            {editing && semester <= 5 && (
              <PlainButton
                onClick={() => {
                  addSemester({ year, semester })
                }}
              >
                + Add {semesterName(semester)}
              </PlainButton>
            )}
          </section>
        )
      })}

      <PlainButton
        onClick={() => {
          addSemester({ year: nextYear, semester: 1 })
        }}
      >
        + Add {expandYear(nextYear, false, "–")}
      </PlainButton>
    </>
  )
}
