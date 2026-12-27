import { Link } from "@reach/router"
import styled from "styled-components"
import { Card } from "../../components/card.ts"
import { AuditProgress, Status } from "./parts.tsx"
import { useAudit } from "./provider.tsx"
import { describeResult } from "./wording.ts"

const Panel = styled(Card).attrs({ as: "section" })`
  flex-shrink: 0;
  margin-top: 1em;
  padding: 0.75em;
  display: grid;
  gap: 0.75em;
  font-size: 0.9em;
`

const Title = styled.h1`
  margin: 0;
  font-size: 1em;
  font-weight: 500;
`

const Text = styled.p`
  margin: 0;
`

const Results = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.5em;
`

const Result = styled.li`
  display: grid;
  overflow-wrap: anywhere;
`

const BigLink = styled(Link)`
  display: flex;
  align-items: center;
  min-height: 44px;
  color: var(--blue-900);
`

/** The sidebar's summary of the new audit, or an invitation to try it. */
export function AuditPanel({ studentId }: Readonly<{ studentId: string }>) {
  const audit = useAudit()
  const { state, enabled } = audit
  const page = `/student/${studentId}/audit`

  if (!enabled) {
    return (
      <Panel aria-labelledby="audit-panel">
        <Title id="audit-panel">New audit</Title>
        <Text>
          Check your plan against St. Olaf’s newer rules. The first time takes
          longer, while it downloads.
        </Text>
        <BigLink to={page}>Try the new audit</BigLink>
      </Panel>
    )
  }

  return (
    <Panel aria-labelledby="audit-panel">
      <Title id="audit-panel">New audit</Title>
      <AuditProgress audit={audit} />
      <Results>
        {state.matches.map(({ study, ...match }) => {
          if (match.kind === "emphasis") {
            return null
          }
          const code = match.kind === "match" ? match.area.code : null
          const result = code === null ? undefined : state.results.get(code)
          const failed = code !== null && state.errors.has(code)
          const canCheck = match.kind === "match" && !failed
          return (
            <Result key={`${study.type} ${study.name}`}>
              <strong>{study.name}</strong>
              {result && !result.stale && (
                <Status {...describeResult(result)} />
              )}
              {result?.stale === true && <span>Checking your changes</span>}
              {!canCheck && (
                <Status
                  tone="unsure"
                  text={
                    match.kind === "choose"
                      ? "Tell us which one is yours"
                      : "We can’t check this"
                  }
                />
              )}
            </Result>
          )
        })}
      </Results>
      <BigLink to={page}>See the details</BigLink>
    </Panel>
  )
}
