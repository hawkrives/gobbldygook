import * as React from "react"
import styled from "styled-components"
import type { Course } from "@gob/types"
import type { Student } from "@gob/object-student"
import { Querent } from "../course-searcher/querent.tsx"
import { formatTerm, termLabel } from "./add-to-term.ts"
import type { Term } from "./add-to-term.ts"
import { CourseRow } from "./course-row.tsx"
import {
  Notice,
  PlainButton,
  RowButton,
  RowCard,
  ScreenTitle,
  TopBar,
} from "./ui.ts"

const PAGE_SIZE = 40

const SearchBox = styled.input`
  flex: 1 1 100%;
  min-width: 0;
  min-height: 44px;
  margin: 0.25rem 0.5rem 0.25rem 0;
  padding: 0 0.75rem;
  border: 1px solid var(--gray-400);
  border-radius: 12px;
  background: white;
  color: inherit;
  font: inherit;
  /* Safari zooms the page when a focused input is smaller than 16px */
  font-size: max(1rem, 16px);
`

const GroupTitle = styled.h2`
  margin: 0;
  padding: 0.4rem 1rem;
  background: var(--gray-100);
  font-size: 0.85rem;
  font-weight: 500;
`

const MoreRow = styled(RowButton)`
  color: var(--teal-800);
  text-align: center;
`

type ResultsProps = Readonly<{
  onSelectCourse: (course: Course) => void
  results: ReadonlyArray<string | Course>
  student: Student
}>

function Results({ onSelectCourse, results, student }: ResultsProps) {
  let [limit, setLimit] = React.useState(PAGE_SIZE)

  let planned = new Set(
    [...student.schedules.values()]
      .filter((s) => s.active)
      .flatMap((s) => [...s.clbids]),
  )

  return (
    <RowCard>
      {results.slice(0, limit).map((item) =>
        typeof item === "string" ? (
          <GroupTitle key={`group-${item}`}>{item}</GroupTitle>
        ) : (
          <CourseRow
            key={item.clbid}
            course={item}
            inPlan={planned.has(item.clbid)}
            onSelect={() => {
              onSelectCourse(item)
            }}
          />
        ),
      )}
      {results.length > limit && (
        <MoreRow
          onClick={() => {
            setLimit(limit + PAGE_SIZE)
          }}
        >
          Show more
        </MoreRow>
      )}
    </RowCard>
  )
}

type Props = Readonly<{
  /** Fires when someone asks to search every term again. */
  onClearTerm: () => void
  onSelectCourse: (course: Course) => void
  student: Student
  /** Limits the search to one term; null searches them all. */
  term: Term | null
}>

/** Course search, for the whole catalog or for one term. */
export function SearchTab(props: Props): React.ReactElement {
  let { onClearTerm, onSelectCourse, student, term } = props
  let [text, setText] = React.useState("")
  let [query, setQuery] = React.useState("")

  // each query scans the course database, so wait for a pause in typing
  React.useEffect(() => {
    let timer = setTimeout(() => {
      setQuery(text.trim())
    }, 250)
    return () => {
      clearTimeout(timer)
    }
  }, [text])

  let termNumber = term ? Number(formatTerm(term)) : null

  return (
    <>
      <TopBar>
        <ScreenTitle>
          {term ? `Add to ${termLabel(term)}` : "Search"}
        </ScreenTitle>
        {term && <PlainButton onClick={onClearTerm}>All terms</PlainButton>}
        <SearchBox
          type="search"
          aria-label="Search for a course or phrase"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          placeholder="Title, “CSCI 121”, or “ge: aqr”"
          value={text}
          onChange={(ev) => {
            setText(ev.currentTarget.value)
          }}
          onKeyDown={(ev) => {
            // the search key puts the keyboard away to show the results
            if (ev.key === "Enter") {
              ev.currentTarget.blur()
            }
          }}
        />
      </TopBar>

      {/* a Querent only runs the query it mounted with, hence the key */}
      <Querent
        key={`${query}-${String(termNumber)}`}
        query={query}
        term={termNumber}
        groupBy={term ? "department" : "term"}
        sortBy="title"
        filterBy=""
        limitTo=""
      >
        {({ didSearch, error, inProgress, results }) => {
          if (error != null && error !== "") {
            return <Notice role="alert">Search didn’t work: {error}</Notice>
          }
          if (inProgress) {
            return <Notice>Searching…</Notice>
          }
          if (!didSearch) {
            return <Notice>Search by title, department, or requirement.</Notice>
          }
          if (results.size === 0) {
            return <Notice>No courses found.</Notice>
          }
          return (
            <Results
              onSelectCourse={onSelectCourse}
              results={results.toArray()}
              student={student}
            />
          )
        }}
      </Querent>
    </>
  )
}
