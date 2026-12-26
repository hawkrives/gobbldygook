import type * as React from "react"
import { Link } from "@reach/router"
import * as theme from "../../theme/index.ts"
import {
  androidSearch,
  funnel,
  androidApps,
  androidMenu,
  androidAdd,
} from "../../icons/ionicons.tsx"
import { Toolbar } from "../../components/toolbar.ts"
import { FlatButton, RaisedButton } from "../../components/button.ts"
import { Icon } from "../../components/icon.ts"
import StudentList from "./student-list.tsx"
import styled from "styled-components"
import type { State as StudentState } from "../../redux/students/reducers/index.ts"
import type { SORT_BY_ENUM } from "./types.ts"

const StudentListToolbar = styled(Toolbar)`
  width: 100%;
  justify-content: center;
`

const StudentListButton = styled(FlatButton)`
  padding-left: 0.5em !important;
  padding-right: 0.5em !important;
  margin: 0 0.125em;
  flex-direction: column;
  flex: 0 1 auto !important;

  ${Icon} {
    font-size: 1.5em;
    margin-bottom: 0.25em;
  }
`

const Overview = styled.div`
  display: flex;
  flex-direction: column;
  box-sizing: content-box;
  max-width: 45em;
  margin: 0 auto;
  padding: 0 var(--page-edge-padding);
`

const StudentListToolbarWrapper = styled.div`
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  justify-content: space-around;
  margin-bottom: 1em;
  text-align: center;
`

const AppTitle = styled.header`
  margin-top: 3em;
  text-align: center;

  & h1,
  & h2 {
    margin: 0;
    font-variant-caps: small-caps;
  }

  & h1 {
    font-weight: 300;
  }

  & h2 {
    margin-bottom: 1em;
    font-weight: 400;
    font-size: 1em;
  }
`

const MakeStudentButton = styled(RaisedButton)`
  max-width: 10em;
  margin: 0 auto;
`

const FilterBox = styled.input`
  ${theme.card};
  border: 0;
  flex: 3 0 auto;
  align-self: center;
  padding: 0.25em 0.5em;
  margin-right: 1em;
  margin-left: 1em; /* only for the search button */

  &:focus {
    color: var(--blue-900);
    border-color: var(--blue-500);
    background-color: var(--blue-50);
    outline: none;
  }
`

let sortByExpanded: Readonly<Record<SORT_BY_ENUM, string>> = {
  dateLastModified: "date last modified",
  name: "name",
}

type PropTypes = Readonly<{
  destroyStudent: (id: string) => unknown
  filterText: string
  groupBy: string
  isEditing: boolean
  onFilterChange: (ev: React.ChangeEvent<HTMLInputElement>) => unknown
  onGroupChange: () => unknown
  onSortChange: () => unknown
  onToggleEditing: () => unknown
  sortBy: SORT_BY_ENUM
  students: StudentState
}>

export default function StudentPicker(props: PropTypes) {
  const {
    destroyStudent,
    filterText,
    groupBy,
    isEditing,
    onFilterChange,
    onGroupChange,
    onSortChange,
    onToggleEditing,
    sortBy,
    students,
  } = props

  return (
    <Overview>
      <AppTitle>
        <h1>GobbldygooK</h1>
        <h2>A Course Scheduling Helper</h2>
        <small>
          <code>{process.env.TRAVIS_COMMIT}</code>
        </small>
      </AppTitle>

      <StudentListToolbarWrapper>
        <StudentListToolbar>
          <StudentListButton as={Link} to="/search">
            <Icon block>{androidSearch}</Icon>
            Courses
          </StudentListButton>

          <FilterBox
            type="search"
            placeholder="Filter students"
            value={filterText}
            onChange={onFilterChange}
          />

          <StudentListButton onClick={onSortChange}>
            <Icon block>{funnel}</Icon>
            Sort
          </StudentListButton>

          <StudentListButton disabled onClick={onGroupChange}>
            <Icon block>{androidApps}</Icon>
            Group
          </StudentListButton>

          <StudentListButton onClick={onToggleEditing}>
            <Icon block>{androidMenu}</Icon>
            Edit
          </StudentListButton>

          <StudentListButton as={Link} to="/create">
            <Icon block>{androidAdd}</Icon>
            New
          </StudentListButton>
        </StudentListToolbar>

        <div>
          <span>
            Sorting by <b>{sortByExpanded[sortBy]}</b> (a-z);
          </span>{" "}
          <span>
            grouping by <b>{groupBy}</b>.
          </span>
        </div>
      </StudentListToolbarWrapper>

      {Object.keys(students).length > 0 ? (
        <StudentList
          destroyStudent={destroyStudent}
          filter={filterText}
          isEditing={isEditing}
          sortBy={sortBy}
          groupBy={groupBy}
          students={students}
        />
      ) : (
        <MakeStudentButton as={Link} to="create/">
          Add a Student
        </MakeStudentButton>
      )}
    </Overview>
  )
}
