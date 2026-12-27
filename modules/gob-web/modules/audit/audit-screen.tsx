import {
  type AreaMatch,
  type AuditNode,
  answer,
  type Answer,
  requiredParts,
  studyKey,
} from "@gob/auditor"
import type { Student } from "@gob/object-student"
import { type RouteComponentProps, useNavigate } from "@reach/router"
import * as React from "react"
import { Helmet } from "react-helmet-async"
import styled from "styled-components"
import { Card } from "../../components/card.ts"
import { Action, AuditProgress, Status } from "./parts.tsx"
import { useAudit } from "./provider.tsx"
import { Rule } from "./rule.tsx"
import type { AreaResult, AuditState } from "./state.ts"
import {
  ANSWERS,
  describeOption,
  describeProblem,
  describeResult,
  schoolYear,
} from "./wording.ts"

const Page = styled.div`
  grid-column: 2 / -1;
  min-width: 0;
  max-width: 48em;
  width: 100%;
  padding: var(--page-edge-padding) 0;
  display: grid;
  gap: 1em;
  align-content: start;

  @media (max-width: 899px) {
    grid-column: auto;
    padding-top: 0;
  }
`

const Title = styled.h1`
  margin: 0;
  font-size: 1.5em;
`

const Section = styled(Card).attrs({ as: "section" })`
  padding: 1em;
  display: grid;
  gap: 0.75em;
  min-width: 0;
`

const Heading = styled.h2`
  margin: 0;
  font-size: 1.2em;
  overflow-wrap: anywhere;
`

const GroupHeading = styled.h3`
  margin: 0.5em 0 0;
  font-size: 1em;
  font-weight: 500;
`

const Text = styled.p`
  margin: 0;
`

const Quiet = styled(Text)`
  color: var(--gray-800);
`

const Parts = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;

  & > li {
    border-top: var(--material-divider);
  }

  & > li:first-child {
    border-top: 0;
  }
`

const Options = styled.div`
  display: grid;
  gap: 0.5em;
  justify-items: start;
`

/** What's left comes first, and what's finished comes last. */
const ORDER: readonly Answer[] = [
  "not-met",
  "not-checked",
  "covered",
  "registered",
  "in-progress",
  "done",
]

/** Find which requirement each course counts toward. */
function findUses(root: AuditNode): Map<string, string[]> {
  const uses = new Map<string, string[]>()
  const visit = (node: AuditNode, owner: string | null) => {
    const name = node.kind === "requirement" ? node.name : owner
    if (name !== null && (node.kind === "course" || node.kind === "query")) {
      for (const { clbid } of node.courses) {
        uses.set(clbid, [...new Set([...(uses.get(clbid) ?? []), name])])
      }
    }
    for (const child of node.children) {
      visit(child, name)
    }
  }
  visit(root, null)
  return uses
}

function AreaDetails({
  result,
  courses,
}: Readonly<{ result: AreaResult; courses: AuditState["courses"] }>) {
  const root = result.audit.result
  const context = React.useMemo(
    () => ({ courses, uses: findUses(root) }),
    [courses, root],
  )
  const parts = requiredParts(root)

  return (
    <>
      {ORDER.map((kind) => {
        const group = parts.filter((part) => answer(part) === kind)
        if (group.length === 0) {
          return null
        }
        const title =
          kind === "not-met" && !result.finished
            ? "Not in the best match so far"
            : ANSWERS[kind]
        return (
          <div key={kind}>
            <GroupHeading>
              {title} ({group.length})
            </GroupHeading>
            <Parts>
              {group.map((part) => (
                <li key={part.path.join(" ")}>
                  <Rule node={part} context={context} />
                </li>
              ))}
            </Parts>
          </div>
        )
      })}
    </>
  )
}

/** One of the student's areas: the answer, then what it's based on. */
function Area({
  match,
  emphases,
}: Readonly<{ match: AreaMatch; emphases: readonly string[] }>) {
  const { state, choose } = useAudit()
  const area = match.kind === "match" ? match.area : null
  const result = area ? state.results.get(area.code) : undefined
  const failed = area !== null && state.errors.has(area.code)
  const problem = describeProblem(match)
  const id = React.useId()

  return (
    <Section aria-labelledby={id}>
      <Heading id={id}>{match.study.name}</Heading>
      {area && (
        <Quiet>
          {schoolYear(area.year)} rules
          {emphases.length > 0 &&
            `, with your emphasis in ${emphases.join(", ")}`}
        </Quiet>
      )}
      {problem !== null && <Text>{problem}</Text>}
      {match.kind === "choose" && (
        <Options>
          {match.options.map((option) => (
            <Action
              key={option.code}
              onClick={() => {
                choose(studyKey(match.study), option.code)
              }}
            >
              {describeOption(option)}
            </Action>
          ))}
        </Options>
      )}
      {failed && <Text>Something went wrong while checking this area.</Text>}
      {result && (
        <>
          <Text>
            <strong>
              <Status {...describeResult(result)} />
            </strong>
          </Text>
          {result.stale && (
            <Quiet>Your plan has changed. This is from before.</Quiet>
          )}
          {!result.finished && !result.stale && (
            <Quiet>
              Best match found so far. There are more ways to arrange your
              courses than there was time to try.
            </Quiet>
          )}
          <AreaDetails result={result} courses={state.courses} />
        </>
      )}
      {area && !result && !failed && state.phase === "done" && (
        <Text>This wasn’t checked before you stopped.</Text>
      )}
    </Section>
  )
}

type Props = Readonly<RouteComponentProps> & Readonly<{ student: Student }>

/** The whole audit. Opening it is what turns the new audit on. */
export default function AuditScreen({ student }: Props) {
  const audit = useAudit()
  const navigate = useNavigate()
  const { state, enabled, setEnabled } = audit
  const { matches, missingCourses } = state

  const hasOpened = React.useRef(false)
  React.useEffect(() => {
    if (!hasOpened.current) {
      hasOpened.current = true
      if (!enabled) {
        setEnabled(true)
      }
    }
  }, [enabled, setEnabled])

  const emphases = matches.flatMap((m) => (m.kind === "emphasis" ? [m] : []))

  return (
    <Page>
      <Helmet>
        <title>{`Audit • ${student.name} | Gobbldygook`}</title>
      </Helmet>
      <Title>Audit</Title>

      <Section aria-label="Progress">
        <AuditProgress audit={audit} />
        {missingCourses > 0 && (
          <Text>
            {missingCourses === 1
              ? "One of your courses couldn’t be looked up, so it isn’t counted."
              : `${missingCourses} of your courses couldn’t be looked up, so they aren’t counted.`}
          </Text>
        )}
        {student.studies.size === 0 && (
          <Text>
            There’s nothing to check yet. Go back and add a degree or a major.
          </Text>
        )}
      </Section>

      {matches
        .filter((match) => match.kind !== "emphasis")
        .map((match) => (
          <Area
            key={studyKey(match.study)}
            match={match}
            emphases={emphases.flatMap((e) =>
              match.kind === "match" && e.area === match.area
                ? [e.emphasis.name]
                : [],
            )}
          />
        ))}

      <Section aria-label="About this audit">
        <Quiet>
          This is an estimate, not an official audit. The college has the final
          word, so check with your advisor or the{" "}
          <a href="https://wp.stolaf.edu/registrar/">registrar</a>.
        </Quiet>
        <div>
          <Action
            onClick={() => {
              setEnabled(false)
              void navigate(`/student/${student.id}`)
            }}
          >
            Stop using the new audit
          </Action>
        </div>
      </Section>
    </Page>
  )
}
