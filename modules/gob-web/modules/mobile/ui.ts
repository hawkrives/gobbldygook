import styled, { createGlobalStyle, css } from "styled-components"
import * as theme from "../../theme/index.ts"

/**
 * Rendered only while the phone layout is on screen. On iOS, the
 * -apple-system-body font sets 1rem from the reader's Dynamic Type size.
 */
export const DynamicType = createGlobalStyle`
  @supports (-webkit-touch-callout: none) {
    html {
      font: -apple-system-body;
      font-family: var(--sans-font-stack);
      line-height: 1.4;
    }
  }

  html {
    -webkit-text-size-adjust: 100%;
    scroll-padding-top: 4rem;
    scroll-padding-bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  }
`

const tappable = css`
  min-height: 44px;
  min-width: 44px;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 3px solid var(--blue-500);
    outline-offset: -3px;
  }

  &:disabled {
    cursor: default;
    opacity: 0.4;
  }
`

/** A text button in the tint color, like a navigation bar action. */
export const PlainButton = styled.button.attrs({ type: "button" })`
  ${tappable};
  padding: 0 0.5rem;
  border: 0;
  border-radius: 10px;
  background: none;
  color: var(--teal-800);
  font: inherit;

  &:active {
    opacity: 0.5;
  }
`

export const DestructiveButton = styled(PlainButton)`
  color: var(--red-700);
`

/** The one main action on a sheet. */
export const PrimaryButton = styled.button.attrs({ type: "button" })`
  ${tappable};
  width: 100%;
  min-height: 50px;
  padding: 0.5rem 1rem;
  border: 0;
  border-radius: 14px;
  background: var(--teal-800);
  color: white;
  font: inherit;
  font-weight: 500;

  &:active {
    background: var(--teal-900);
  }
`

/** A full-width row in a card that does something when tapped. */
export const RowButton = styled.button.attrs({ type: "button" })`
  ${tappable};
  display: block;
  width: 100%;
  padding: 0.6rem 1rem;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;

  &:active {
    background: var(--gray-100);
  }
`

export const RowCard = styled.div`
  ${theme.card};
  overflow: hidden;

  & > * + * {
    border-top: 1px solid var(--gray-200);
  }
`

/** The bar at the top of each tab; it sticks as the page scrolls. */
export const TopBar = styled.header`
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.25rem;
  min-height: calc(52px + env(safe-area-inset-top, 0px));
  margin: 0 -1rem 0.5rem;
  padding: calc(0.25rem + env(safe-area-inset-top, 0px)) 0.5rem 0.25rem 1rem;
  background: var(--background);
`

export const ScreenTitle = styled.h1`
  flex: 1;
  margin: 0;
  font-size: 1.6rem;
  font-weight: 600;
  line-height: 1.2;
`

export const Notice = styled.p`
  margin: 2rem 1rem;
  color: var(--gray-700);
  text-align: center;
  text-wrap: balance;
`
