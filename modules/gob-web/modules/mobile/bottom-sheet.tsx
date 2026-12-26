import * as React from "react"
import styled from "styled-components"
import { PlainButton } from "./ui.ts"

// How far down someone has to drag before letting go closes the sheet
const DISMISS_DISTANCE = 90

const Dialog = styled.dialog`
  width: 100%;
  max-width: 40rem;
  max-height: 88dvh;
  margin: auto auto 0;
  padding: 0;
  border: 0;
  border-radius: 20px 20px 0 0;
  background: white;
  color: var(--text-color);

  &[open] {
    display: flex;
    flex-direction: column;
  }

  &:modal {
    overscroll-behavior: contain;
  }

  &::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
    background: rgba(0, 0, 0, 0.4);
  }

  @media (prefers-reduced-motion: no-preference) {
    transition: transform 0.2s ease-out;
    animation: sheet-up 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);

    &.dragging {
      transition: none;
    }

    @keyframes sheet-up {
      from {
        transform: translateY(100%);
      }
    }
  }
`

const Header = styled.div`
  position: relative;
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
  padding: 0.5rem 0.5rem 0;
  /* the browser would otherwise scroll instead of letting this drag */
  touch-action: none;

  &::before {
    content: "";
    position: absolute;
    top: 0.5rem;
    left: 50%;
    width: 36px;
    height: 5px;
    margin-left: -18px;
    border-radius: 3px;
    background: var(--gray-400);
  }
`

const Body = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 1.25rem;
`

const Footer = styled.footer`
  flex-shrink: 0;
  padding: 0.75rem 1.25rem;
  padding-bottom: max(0.75rem, env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--gray-200);
`

type Props = Readonly<{
  /** The actions, kept in reach below the scrolling content. */
  actions: React.ReactNode
  children: React.ReactNode
  /** The dialog's accessible name. */
  label: string
  /** Fires on the close button, a tap outside, a drag down, or Esc. */
  onClose: () => void
}>

/** A modal sheet that slides up from the bottom of the screen. */
export function BottomSheet(props: Props): React.ReactElement {
  let { actions, children, label, onClose } = props
  let ref = React.useRef<HTMLDialogElement>(null)
  let [dragStart, setDragStart] = React.useState<number | null>(null)
  let [offset, setOffset] = React.useState(0)

  React.useEffect(() => {
    let dialog = ref.current
    dialog?.showModal()
    return () => {
      // closing before React removes it gives focus back to the page
      dialog?.close()
    }
  }, [])

  let endDrag = () => {
    setDragStart(null)
    setOffset(0)
  }

  return (
    <Dialog
      ref={ref}
      aria-label={label}
      className={dragStart === null ? undefined : "dragging"}
      style={offset > 0 ? { transform: `translateY(${offset}px)` } : undefined}
      onClose={onClose}
      onClick={(ev) => {
        // Safari has no closedby="any", so find taps on the backdrop by hand
        let top = ev.currentTarget.getBoundingClientRect().top
        if (ev.target === ev.currentTarget && ev.clientY < top) {
          onClose()
        }
      }}
    >
      <Header
        onPointerDown={(ev) => {
          if (ev.target === ev.currentTarget) {
            ev.currentTarget.setPointerCapture(ev.pointerId)
            setDragStart(ev.clientY)
          }
        }}
        onPointerMove={(ev) => {
          if (dragStart !== null) {
            setOffset(Math.max(0, ev.clientY - dragStart))
          }
        }}
        onPointerUp={() => {
          if (offset > DISMISS_DISTANCE) {
            onClose()
          }
          endDrag()
        }}
        onPointerCancel={endDrag}
      >
        <PlainButton onClick={onClose}>Close</PlainButton>
      </Header>
      <Body>{children}</Body>
      <Footer>{actions}</Footer>
    </Dialog>
  )
}
