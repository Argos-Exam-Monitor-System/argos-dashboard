import { useEffect } from 'react'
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
  const isDeniedPage = matchPath(deniedPath, pathname)
  const route = dashboardRoutes.find(({ path }) => matchPath(path, pathname))
  const routeAllowed = route && canAccess(claims, route.coordinatorOnly)
  const title =
    status !== 'authenticated'
      ? 'Entrar'
      : isDeniedPage
        ? 'Acesso negado'
        : routeAllowed
          ? route.title
          : undefined

  useEffect(() => {
    document.title = title ? `${title} | ARGOS Dashboard` : 'ARGOS Dashboard'
  }, [title])

  if (status !== 'authenticated') return <SessionFeedback status={status} />
  if (pathname === '/' || matchPath(loginPath, pathname)) {
    return <Navigate to={landingPath(claims)} replace />
  }

  if (!canAccess(claims)) {
    return isDeniedPage ? <AccessDeniedPage /> : <Navigate to={deniedPath} replace />
  }

  if (!isDeniedPage && !routeAllowed) {
    return <Navigate to={deniedPath} replace />
  }
  return <MainLayout key={claims?.sub} subject={claims?.sub} />
}
