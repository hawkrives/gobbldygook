import Loadable from "react-loadable"
import { LoadingComponent } from "../../components/loading-comp.tsx"
import styled from "styled-components"
import { Card } from "../../components/card.ts"
import { Router, type RouteComponentProps } from "@reach/router"

let NotFound = (_props: RouteComponentProps) => <h1>404 Not Found</h1>

const WelcomePage = Loadable<RouteComponentProps>({
  loader: () => import("./welcome.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

const ImportPage = Loadable<RouteComponentProps>({
  loader: () => import("./method-import.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

const ManualPage = Loadable<RouteComponentProps>({
  loader: () => import("./method-manual.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

const DrivePage = Loadable<RouteComponentProps>({
  loader: () => import("./method-drive.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

const UploadPage = Loadable<RouteComponentProps>({
  loader: () => import("./method-upload.tsx").then((m) => m.default),
  loading: LoadingComponent,
})

const NewStudentPage = styled(Card)`
  margin: 40px auto;

  max-width: 40em;
  width: calc(100% - 2 * var(--page-edge-padding));

  padding: 20px;
`

export default function CreateStudentScreen(_props: RouteComponentProps) {
  return (
    <NewStudentPage>
      <Router>
        <NotFound default />
        <WelcomePage path="/" />

        <ImportPage path="sis" />
        <ManualPage path="manual" />
        <DrivePage path="drive" />
        <UploadPage path="upload" />
      </Router>
    </NewStudentPage>
  )
}

void WelcomePage.preload()
