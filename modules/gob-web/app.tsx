import * as React from "react"
import { Router, type RouteComponentProps } from "@reach/router"
import { Helmet, HelmetProvider } from "react-helmet-async"
import HTML5Backend from "react-dnd-html5-backend"
import { DragDropContext } from "react-dnd"
import styled, { createGlobalStyle } from "styled-components"
import Loadable from "react-loadable"
import { LoadingComponent } from "./components/loading-comp.tsx"
import { Card } from "./components/card.ts"

let GlobalStyle = createGlobalStyle`
    *, *::before, *::after {
        box-sizing: inherit;
    }

    html {
        font-family: var(--sans-font-stack);
        color: var(--text-color);

        box-sizing: border-box;

        min-height: 100vh;

        line-height: 1.4;

        font-variant-ligatures: common-ligatures;
        hyphens: auto;
    }

    body {
        background: var(--background);
        height: 100%;
        padding-left: env(safe-area-inset-left, 0px);
        padding-right: env(safe-area-inset-right, 0px);
    }

    menu {
        padding: 0;
        margin: 0;
    }
`

const NotFoundCard = styled(Card)`
  margin: 40px auto;

  max-width: 40em;
  width: 100%;

  padding: 20px;

  text-align: center;
`

let NotFound = (_props: RouteComponentProps) => (
  <NotFoundCard>
    <h1>404 Not Found</h1>
    <p>It looks like nothing was found at this location.</p>
  </NotFoundCard>
)

let AreaEditor = Loadable<RouteComponentProps>({
  loader: () =>
    import("./screens/area-editor/index.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

let StudentPicker = Loadable<RouteComponentProps>({
  loader: () => import("./screens/picker/index.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

let Degubber = Loadable<RouteComponentProps>({
  loader: () => import("./screens/degub.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

let CreateStudent = Loadable<RouteComponentProps>({
  loader: () => import("./screens/create/index.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

let Student = Loadable<RouteComponentProps<{ studentId: string }>>({
  loader: () => import("./screens/student/index.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

let CourseSearcher = Loadable<RouteComponentProps>({
  loader: () => import("./screens/search/index.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

// needs to be a stateful component: otherwise DragDropContext can't assign a ref, which it needs
class App extends React.Component<{}> {
  override render() {
    return (
      <HelmetProvider>
        <div>
          <GlobalStyle />
          <Helmet>
            <title>Gobbldygook</title>
          </Helmet>
          <Router>
            <NotFound default />

            <Degubber path="/degub" />
            <AreaEditor path="/areas" />
            <Student path="/student/:studentId/*" />
            <CreateStudent path="/create/*" />
            <CourseSearcher path="/search/*" />
            <StudentPicker path="/" />
          </Router>
        </div>
      </HelmetProvider>
    )
  }
}

export default DragDropContext(HTML5Backend)(App)
