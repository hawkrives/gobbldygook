// Pieces that the sidebar panel and the audit page share

import styled from "styled-components"
import { FlatButton } from "../../components/button.ts"
import { Icon } from "../../components/icon.ts"
import { alertCircled, checkmark, close } from "../../icons/ionicons.tsx"
import type { Audit } from "./provider.tsx"
import { isRunning } from "./state.ts"
import { describeEnd, describeProgress, type Tone } from "./wording.ts"

/** A button that is big enough to tap. */
export const Action = styled(FlatButton)`
  min-height: 44px;
  padding: 0.5em 1em;
  white-space: normal;
  border-color: var(--gray-400);

  &:focus-visible {
    outline: 2px solid var(--blue-800);
    outline-offset: 2px;
  }
`

const COLORS: Readonly<Record<Tone, string>> = {
  good: "var(--green-900)",
  missing: "var(--red-900)",
  unsure: "var(--gray-800)",
  quiet: "var(--gray-800)",
}

const ICONS = {
  good: checkmark,
  missing: close,
  unsure: alertCircled,
  quiet: null,
}

const Labelled = styled.span<{ $tone: Tone }>`
  display: inline-flex;
  align-items: baseline;
  gap: 0.35em;
  color: ${({ $tone }) => COLORS[$tone]};

  svg {
    flex: none;
    margin: 0;
    transform: translateY(0.1em);
  }
`

/** A status in words, with a color and icon to match. */
export function Status({ tone, text }: Readonly<{ tone: Tone; text: string }>) {
  return (
    <Labelled $tone={tone}>
      {ICONS[tone] && <Icon aria-hidden="true">{ICONS[tone]}</Icon>}
      <span>{text}</span>
    </Labelled>
  )
}

const Bar = styled.progress`
  display: block;
  width: 100%;
  accent-color: var(--blue-800);
`

const Row = styled.div`
  display: grid;
  gap: 0.5em;
`

/** How the audit is going, with a way to stop it or try again. */
export function AuditProgress({ audit }: Readonly<{ audit: Audit }>) {
  const { state, stop, retry } = audit
  const running = isRunning(state)
  const { text, value } = describeProgress(state)
  const end = describeEnd(state)

  return (
    <div>
      {/* Only the ending is announced, not every step on the way */}
      <div role="status">{end}</div>
      {running && (
        <Row>
          <span>{text}</span>
          <Bar aria-label={text} {...(value !== null && { value })} />
          <div>
            <Action onClick={stop}>Stop</Action>
          </div>
        </Row>
      )}
      {state.phase === "failed" && <Action onClick={retry}>Try again</Action>}
    </div>
  )
}
