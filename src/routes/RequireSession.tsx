import { matchPath, Navigate, useLocation } from 'react-router-dom'
import { loginPath, useSessionClaims, useSessionStatus } from '@/features/auth/session'
import { MainLayout } from '@/layouts/MainLayout'
import { AccessDeniedPage } from '@/pages/AccessDeniedPage'
import { canAccess, dashboardRoutes, deniedPath, landingPath } from '@/routes/dashboard'
import { SessionFeedback } from '@/routes/SessionFeedback'

export function RequireSession() {
  const status = useSessionStatus()
  const claims = useSessionClaims()
  const { pathname } = useLocation()
  if (status !== 'authenticated') return <SessionFeedback status={status} />
  if (pathname === '/' || matchPath(loginPath, pathname)) {
    return <Navigate to={landingPath(claims)} replace />
  }

  const isDeniedPage = matchPath(deniedPath, pathname)
  if (!canAccess(claims)) {
    return isDeniedPage ? <AccessDeniedPage /> : <Navigate to={deniedPath} replace />
  }

  const route = dashboardRoutes.find(({ path }) => matchPath(path, pathname))
  if (!isDeniedPage && (!route || !canAccess(claims, route.coordinatorOnly))) {
    return <Navigate to={deniedPath} replace />
  }
  return <MainLayout key={claims?.sub} subject={claims?.sub} />
}
