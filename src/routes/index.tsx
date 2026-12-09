import { Navigate, type RouteObject } from 'react-router-dom'
import { PageHeading } from '@/components/molecules/PageHeading'
import { loginPath } from '@/features/auth/session'
import { env } from '@/config/env'
import { demoSessionId } from '@/features/live/model'
import { LiveSessionPage } from '@/pages/LiveSessionPage'
import { HistorySessionPage } from '@/pages/HistorySessionPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { CoordinationPage } from '@/pages/CoordinationPage'
import { AuditPage } from '@/pages/AuditPage'
import { LoginPage } from '@/pages/LoginPage'
import { PresetsPage } from '@/pages/PresetsPage'
import { SessionsPage } from '@/pages/SessionsPage'
import { WaitingRoomPage } from '@/pages/WaitingRoomPage'
import {
  dashboardRoutes,
  auditTrailPath,
  coordinationPath,
  deniedPath,
  livePreviewPath,
  liveSessionPath,
  liveSessionRoute,
  historySessionRoute,
  reportsPath,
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
        if (path === liveSessionRoute) return { path, element: <LiveSessionPage /> }
        if (path === historySessionRoute) return { path, element: <HistorySessionPage /> }
        if (path === reportsPath) return { path, element: <ReportsPage /> }
        if (path === coordinationPath) return { path, element: <CoordinationPage /> }
        if (path === auditTrailPath) return { path, element: <AuditPage /> }
        if (path === livePreviewPath)
          return {
            path,
            element: (
              <Navigate
                to={env.mockResources ? liveSessionPath(demoSessionId) : sessionPath}
                replace
              />
            ),
          }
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
