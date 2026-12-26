import * as React from "react"

// Below 900px the three desktop columns stack into one. The second clause
// keeps a phone on this layout when it's turned sideways.
const QUERY = "(max-width: 899.98px), (pointer: coarse) and (max-height: 500px)"

/** Whether to show the phone layout; updates as the window changes. */
export function useIsMobile(): boolean {
  let [matches, setMatches] = React.useState(
    () => window.matchMedia(QUERY).matches,
  )

  React.useEffect(() => {
    let list = window.matchMedia(QUERY)
    let update = () => {
      setMatches(list.matches)
    }
    update()
    list.addEventListener("change", update)
    return () => {
      list.removeEventListener("change", update)
    }
  }, [])

  return matches
}
