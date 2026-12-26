import { Link, type RouteComponentProps } from "@reach/router"
import { RaisedButton } from "../../components/button.ts"
import { CourseSearcher } from "../../modules/course-searcher/index.ts"
import styled from "styled-components"

let Container = styled.div`
  max-width: 40em;
  width: calc(100% - 2 * var(--page-edge-padding));
  margin: 3rem auto;

  .course-search--results_sizer {
    min-height: 350px;
  }
`

export default function CourseSearcherScreen(_props: RouteComponentProps) {
  return (
    <>
      <RaisedButton as={Link} to="/" style={{ margin: "1rem" }}>
        Home
      </RaisedButton>
      <Container>
        <CourseSearcher />
      </Container>
    </>
  )
}
