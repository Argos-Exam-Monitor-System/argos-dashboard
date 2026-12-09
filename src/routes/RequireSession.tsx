import { matchPath, Navigate, useLocation } from 'react-router-dom'
import { loginPath, useSessionClaims, useSessionStatus } from '@/features/auth/session'
import { MainLayout } from '@/layouts/MainLayout'
import { AccessDeniedPage } from '@/pages/AccessDeniedPage'
import { LoginPage } from '@/pages/LoginPage'
import {
  canAccess,
  dashboardRoutes,
  deniedPath,
  isLiveSessionPath,
  landingPath,
} from '@/routes/dashboard'

export function RequireSession() {
  const status = useSessionStatus()
  const claims = useSessionClaims()
  const { pathname } = useLocation()
  if (status === 'signing-out') return <LoginPage />
  if (status !== 'authenticated') {
    return (
      <Navigate
        to={loginPath}
        replace
        state={isLiveSessionPath(pathname) ? { liveReturnPath: pathname } : undefined}
      />
    )
  }
  if (pathname === '/') return <Navigate to={landingPath(claims)} replace />

  const isDeniedPage = matchPath(deniedPath, pathname)
  if (!canAccess(claims)) {
    return isDeniedPage ? <AccessDeniedPage /> : <Navigate to={deniedPath} replace />
  }

  const route = dashboardRoutes.find(({ path }) => matchPath(path, pathname))
  if (!isDeniedPage && (!route || !canAccess(claims, route.coordinatorOnly))) {
    return <Navigate to={deniedPath} replace />
  }
  return <MainLayout key={claims?.sub} />
}
