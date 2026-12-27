import styled from "styled-components"
import type { List } from "immutable"
import type { Course } from "@gob/types"
import type { WarningType } from "@gob/object-student"
import { buildDeptNum } from "@gob/school-st-olaf-college"
import CourseTitle from "../course/course-title.tsx"
import CourseWarnings from "../course/warnings.tsx"
import { consolidateOfferings } from "../course/offerings.ts"
import { RowButton } from "./ui.ts"

const Title = styled(CourseTitle)`
  & > * {
    white-space: normal;
  }
`

const Details = styled.div`
  color: var(--gray-700);
  font-size: 0.85rem;
`

const InPlan = styled.div`
  color: var(--teal-800);
  font-size: 0.85rem;
  font-weight: 500;
`

type Props = Readonly<{
  course: Course
  /** Marks a search result that the plan already has. */
  inPlan?: boolean
  onSelect: () => void
  warnings?: List<WarningType> | undefined
}>

/** One course in a list. Tapping it calls `onSelect`. */
export function CourseRow({
  course,
  inPlan = false,
  onSelect,
  warnings,
}: Props): React.ReactElement {
  // course data comes from JSON, and some courses leave out gereqs
  let gereqs = course.gereqs as Course["gereqs"] | undefined
  let times = consolidateOfferings(course.offerings ?? [])

  return (
    <RowButton onClick={onSelect}>
      {warnings && <CourseWarnings warnings={warnings} />}
      <Title title={course.title} name={course.name} type={course.type} />
      <Details>
        {[buildDeptNum(course, true), ...(gereqs ?? [])].join(" · ")}
      </Details>
      {times.length > 0 && <Details>{times.join(", ")}</Details>}
      {inPlan && <InPlan>✓ In your plan</InPlan>}
    </RowButton>
  )
}
