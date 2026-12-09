import type { KeycloakTokenParsed } from 'keycloak-js'
import { matchPath } from 'react-router-dom'

export const sessionPath = '/sessoes'
export const deniedPath = '/acesso-negado'
export const waitingRoomRoute = '/sessoes/:id/espera'
export const waitingRoomPreviewPath = '/sessoes/espera'
export const liveSessionRoute = '/sessoes/:id/ao-vivo'
export const livePreviewPath = '/sessoes/ao-vivo'
export const historySessionRoute = '/sessoes/:id/historico'
export const reportsPath = '/relatorios'
export const coordinationPath = '/coordenacao'
export const auditTrailPath = '/coordenacao/auditoria'

export function historySessionPath(id: string) {
  return `/sessoes/${encodeURIComponent(id)}/historico`
}

export function reportSessionPath(id: string) {
  return `${reportsPath}?${new URLSearchParams({ sessao: id })}`
}

export function waitingRoomPath(id: string) {
  return `/sessoes/${encodeURIComponent(id)}/espera`
}

export function liveSessionPath(id: string) {
  return `/sessoes/${encodeURIComponent(id)}/ao-vivo`
}

export function isLiveSessionPath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    /^\/sessoes\/[^/?#\\]+\/ao-vivo$/.test(path) &&
    Boolean(matchPath(liveSessionRoute, path))
  )
}

export const dashboardRoutes = [
  { path: sessionPath, label: 'Sessões', title: 'Minhas sessões' },
  { path: '/presets', label: 'Presets', title: 'Presets' },
  { path: reportsPath, label: 'Relatórios', title: 'Relatórios' },
  {
    path: coordinationPath,
    label: 'Coordenação',
    title: 'Histórico institucional',
    coordinatorOnly: true,
  },
  { path: auditTrailPath, title: 'Trilha de auditoria', coordinatorOnly: true },
  { path: waitingRoomPreviewPath, title: 'Sala de espera' },
  { path: waitingRoomRoute, title: 'Sala de espera' },
  { path: livePreviewPath, title: 'Sessão ao vivo' },
  { path: liveSessionRoute, title: 'Sessão ao vivo' },
  { path: historySessionRoute, title: 'Histórico da sessão' },
  { path: '/sessoes/previa', title: 'Prévia' },
]

export function canAccess(claims: KeycloakTokenParsed | undefined, coordinatorOnly = false) {
  const roles = claims?.realm_access?.roles ?? []
  return roles.includes('coordenador') || (!coordinatorOnly && roles.includes('professor'))
}

export function landingPath(claims: KeycloakTokenParsed | undefined) {
  return canAccess(claims) ? sessionPath : deniedPath
}
