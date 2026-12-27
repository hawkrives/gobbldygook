import {
  answer,
  type AuditNode,
  type CourseNode,
  type CourseRef,
  type Inline,
  type Message,
  type RequirementNode,
} from "@gob/auditor"
import * as React from "react"
import styled from "styled-components"
import { Icon } from "../../components/icon.ts"
import { chevronDown } from "../../icons/ionicons.tsx"
import type { AuditState } from "./state.ts"
import { Status } from "./parts.tsx"
import {
  describeCheck,
  describeCount,
  describeNode,
  MISSING,
  tally,
  type Need,
  needWithin,
} from "./wording.ts"

/** What the rules need to know about the rest of the audit. */
export type Context = {
  readonly courses: AuditState["courses"]
  /** Which requirement each course counts toward, by clbid. */
  readonly uses: ReadonlyMap<string, readonly string[]>
}

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.5em;
`

const Nested = styled(List)`
  padding-left: 0.75em;
  border-left: 2px solid var(--gray-300);
`

const Text = styled.p`
  margin: 0;
`

const Quiet = styled(Text)`
  color: var(--gray-800);
`

const Body = styled.div`
  display: grid;
  gap: 0.5em;
  padding: 0 0 0.75em;
  overflow-wrap: anywhere;
`

const Summary = styled.summary`
  display: flex;
  align-items: center;
  gap: 0.75em;
  min-height: 44px;
  padding: 0.5em 0;
  cursor: pointer;
  list-style: none;

  &::-webkit-details-marker {
    display: none;
  }

  &:focus-visible {
    outline: 2px solid var(--blue-800);
    outline-offset: 2px;
  }

  & > svg {
    flex: none;
    margin: 0;
    color: var(--gray-700);
  }

  details[open] > & > svg {
    transform: rotate(180deg);
  }
`

const SummaryText = styled.span`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-flow: row wrap;
  justify-content: space-between;
  gap: 0 1em;
  overflow-wrap: anywhere;
`

/** An area's message, which has been read into plain text and links. */
function MessageText({ message }: Readonly<{ message: Message }>) {
  const inline = (content: readonly Inline[]) =>
    content.map((part, i) =>
      typeof part === "string" ? (
        // The parts never move, so their place identifies them
        <React.Fragment key={i}>{part}</React.Fragment>
      ) : (
        <a key={i} href={part.href}>
          {part.text}
        </a>
      ),
    )

  return (
    <>
      {message.map((block, i) => {
        if (block.type === "text") {
          return <Text key={i}>{inline(block.content)}</Text>
        }
        const ListTag = block.ordered ? "ol" : "ul"
        return (
          <ListTag key={i} style={{ margin: 0, paddingLeft: "1.5em" }}>
            {block.items.map((content, j) => (
              <li key={j}>{inline(content)}</li>
            ))}
          </ListTag>
        )
      })}
    </>
  )
}

function CourseNames({
  refs,
  context,
}: Readonly<{ refs: readonly CourseRef[]; context: Context }>) {
  if (refs.length === 0) {
    return null
  }
  return (
    <List>
      {refs.map(({ clbid }) => {
        const course = context.courses.get(clbid)
        return (
          <li key={clbid}>
            {course
              ? `${course.department} ${course.number}: ${course.name}`
              : `Course ${clbid}`}
          </li>
        )
      })}
    </List>
  )
}

const inWords = (names: readonly string[]) =>
  new Intl.ListFormat("en-US").format(names)

/** Explain why a named course is in the plan, but doesn't count here. */
function whyUnused(
  node: CourseNode,
  { courses, uses }: Context,
): string | null {
  const planned = [...courses.values()].find(
    (c) =>
      `${c.department} ${c.number}` === node.course ||
      (node.crsid !== null && c.crsid === node.crsid),
  )
  if (!planned || node.courses.length > 0) {
    return null
  }
  const used = uses.get(planned.clbid) ?? []
  return used.length > 0
    ? `It’s in your plan, but it counts toward ${inWords(used)}.`
    : "It’s in your plan, but it wasn’t counted here."
}

/** Why a rule wasn't checked. The reason sits on the rule it comes from. */
function Reasons({ node }: Readonly<{ node: AuditNode }>) {
  if (answer(node) !== "not-checked" || node.children.length > 0) {
    return null
  }
  return (
    <>
      {node.missing.map((reason) => (
        <Quiet key={reason}>{MISSING[reason]}</Quiet>
      ))}
    </>
  )
}

function Children({
  nodes,
  context,
  need,
}: Readonly<{
  nodes: readonly AuditNode[]
  context: Context
  need: Need
}>) {
  return (
    <Nested>
      {nodes.map((node) => (
        <li key={node.path.join(" ")}>
          <Rule node={node} context={context} need={need} />
        </li>
      ))}
    </Nested>
  )
}

type RuleProps = Readonly<{
  node: AuditNode
  context: Context
  need?: Need
}>

/** One rule, and any rules inside it. */
export function Rule({ node, context, need = "needed" }: RuleProps) {
  switch (node.kind) {
    case "requirement":
      return <Requirement node={node} context={context} need={need} />

    case "count": {
      const intro = describeCount(node.needed, node.children.length)
      return (
        <Body>
          {intro !== null && <Text>{intro}</Text>}
          {node.children.length > 0 && (
            <Children
              nodes={node.children}
              context={context}
              need={needWithin(node, need)}
            />
          )}
          {node.checks.map((check) => (
            <Text key={`${check.what} ${check.comparison} ${check.needed}`}>
              {describeCheck(check)}
            </Text>
          ))}
        </Body>
      )
    }

    case "course": {
      const label = [
        node.course ?? node.ap ?? node.name ?? "A course",
        node.institution !== null && `at ${node.institution}`,
        node.optional && "(optional)",
      ]
      const unused = whyUnused(node, context)
      return (
        <Body>
          <SummaryText>
            <span>{label.filter(Boolean).join(" ")}</span>
            <Status {...describeNode(node, need)} />
          </SummaryText>
          {unused !== null && <Quiet>{unused}</Quiet>}
          <Reasons node={node} />
        </Body>
      )
    }

    case "query":
      return (
        <Body>
          {node.checks.map((check) => (
            <Text key={`${check.what} ${check.comparison} ${check.needed}`}>
              {describeCheck(check)}
            </Text>
          ))}
          <CourseNames refs={node.courses} context={context} />
          {node.usedElsewhere.map(({ clbid, crsid, usedBy }) => (
            <div key={clbid}>
              <CourseNames refs={[{ clbid, crsid }]} context={context} />
              <Quiet>
                {usedBy.length > 0
                  ? `Fits here too, but it counts toward ${inWords(usedBy)}.`
                  : "Fits here too, but it counts toward something else."}
              </Quiet>
            </div>
          ))}
          <Reasons node={node} />
        </Body>
      )

    case "proficiency":
      return (
        <Body>
          <SummaryText>
            <span>{node.name}</span>
            <Status {...describeNode(node, need)} />
          </SummaryText>
          <Reasons node={node} />
          {node.children.length > 0 && (
            <Children
              nodes={node.children}
              context={context}
              need={needWithin(node, need)}
            />
          )}
        </Body>
      )

    case "not-required":
      return <Quiet>This doesn’t apply to you.</Quiet>

    default:
      node satisfies never
      return null
  }
}

function Requirement({
  node,
  context,
  need,
}: Readonly<{ node: RequirementNode; context: Context; need: Need }>) {
  const { text, tone } = describeNode(node, need)
  const progress = tone === "missing" ? tally(node) : null
  return (
    <details>
      <Summary>
        <SummaryText>
          <span>{node.name}</span>
          <Status
            tone={tone}
            text={progress === null ? text : `${text}: ${progress}`}
          />
        </SummaryText>
        <Icon aria-hidden="true">{chevronDown}</Icon>
      </Summary>
      <Body>
        <MessageText message={node.message} />
        {node.children.map((child) => (
          <Rule
            key={child.path.join(" ")}
            node={child}
            context={context}
            need={need}
          />
        ))}
        <Reasons node={node} />
      </Body>
    </details>
  )
}
