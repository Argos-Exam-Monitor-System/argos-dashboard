import { Navigate, type RouteObject } from 'react-router-dom'
import { PageHeading } from '@/components/molecules/PageHeading'
import { loginPath } from '@/features/auth/session'
import { LoginPage } from '@/pages/LoginPage'
import { PresetsPage } from '@/pages/PresetsPage'
import { SessionsPage } from '@/pages/SessionsPage'
import { WaitingRoomPage } from '@/pages/WaitingRoomPage'
import {
  dashboardRoutes,
  deniedPath,
  sessionPath,
  waitingRoomPreviewPath,
  waitingRoomRoute,
} from '@/routes/dashboard'
import { RequireSession } from '@/routes/RequireSession'

export const routes: RouteObject[] = [
  {
    element: <RequireSession />,
    children: [
      ...dashboardRoutes.map(({ path, title }) => {
        if (path === sessionPath) return { path, element: <SessionsPage /> }
        if (path === '/presets') return { path, element: <PresetsPage /> }
        if (path === waitingRoomRoute || path === waitingRoomPreviewPath)
          return { path, element: <WaitingRoomPage /> }
        if (path === '/sessoes/previa')
          return { path, element: <Navigate to="/sessoes/ao-vivo" replace /> }
        return {
          path,
          element: (
            <>
              <PageHeading title={title} />
              <p className="container">Esta área está em preparação.</p>
            </>
          ),
        }
      }),
      { path: deniedPath, element: <PageHeading title="Acesso negado" /> },
      { path: '*', element: <Navigate to={deniedPath} replace /> },
    ],
  },
  { path: loginPath, element: <LoginPage /> },
]
